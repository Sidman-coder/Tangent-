// Bug bash Phase 2 (security): per-student and per-IP request limits on the
// AI, sign-in and write routes, applied in middleware.ts. In memory, no
// schema: each server instance counts on its own, which still stops one
// runaway tab, script or guesser. Behind it: the daily AI budget
// (lib/ai/call.ts), the failed-password limiter (lib/auth/password.ts) and
// Supabase's own limits. Reads (GET) aren't limited. Pure; Edge-safe.

export type LimitKind = "ai" | "auth" | "write";

/** Generous on purpose: a whole class behind one school IP stays well under. */
export const RATE_LIMITS: Record<LimitKind, { perKey: number; perIp: number; windowMs: number }> = {
  ai: { perKey: 30, perIp: 300, windowMs: 60_000 },
  write: { perKey: 150, perIp: 1500, windowMs: 60_000 },
  auth: { perKey: 10, perIp: 60, windowMs: 10 * 60_000 },
};

export const RATE_LIMITED_MESSAGE = "That's a lot at once. Wait a minute, then try again.";

/** Routes whose main job is a model call (others' AI use is covered by the budget). */
const AI_ROUTES = new Set([
  "/api/chat", "/api/voice", "/api/voice-browser", "/api/voice-token", "/api/grill", "/api/path-intake",
  "/api/daily-brief", "/api/short-titles", "/api/brief-sources/find", "/api/rounds/review",
]);
// /api/proactive is a write: the bell sends it on every page load, and it makes at
// most one model call per 4 hours per student (lib/proactive.ts), so it mustn't
// use up the AI allowance chat and voice share (B16).
/** Sign-in routes that send an email, check a code or check a password. */
const AUTH_ROUTES = new Set(["/auth/password", "/auth/password/set", "/auth/signup", "/auth/recover", "/auth/magic-link", "/auth/verify"]);

/** Which limit a request counts against, or null for none. */
export function limitKind(method: string, pathname: string): LimitKind | null {
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return null;
  const path = pathname.replace(/\/+$/, "") || "/";
  if (AUTH_ROUTES.has(path)) return "auth";
  if (path.startsWith("/api/cron/")) return null;
  if (AI_ROUTES.has(path)) return "ai";
  if (path === "/api" || path.startsWith("/api/")) return "write";
  return null;
}

const MAX_KEYS = 20_000;

/** Sliding-window request counts per key. A refused request doesn't count. */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  private recent(key: string, windowMs: number, now: number): number[] {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length) this.hits.set(key, list);
    else this.hits.delete(key);
    return list;
  }

  /** Counts one request against every key, unless any key is already at its
   *  limit; then nothing is counted and the wait (seconds) is returned. */
  hit(keys: { key: string; limit: number }[], windowMs: number, now = Date.now()): { ok: true } | { ok: false; retryAfterSec: number } {
    if (this.hits.size > MAX_KEYS) Array.from(this.hits.keys()).forEach((k) => this.recent(k, windowMs, now));
    let wait = 0;
    for (const { key, limit } of keys) {
      const list = this.recent(key, windowMs, now);
      if (list.length >= limit) wait = Math.max(wait, list[list.length - limit] + windowMs - now);
    }
    if (wait > 0) return { ok: false, retryAfterSec: Math.max(1, Math.ceil(wait / 1000)) };
    for (const { key } of keys) this.hits.set(key, [...(this.hits.get(key) ?? []), now]);
    return { ok: true };
  }
}

/** The keys a request counts against: the student (or, for sign-in, the
 *  email) and the IP. Either may be missing. */
export function limitKeys(kind: LimitKind, who: string | null, ip: string | null): { key: string; limit: number }[] {
  const l = RATE_LIMITS[kind];
  const keys: { key: string; limit: number }[] = [];
  if (who) keys.push({ key: `${kind}:who:${who}`, limit: l.perKey });
  if (ip) keys.push({ key: `${kind}:ip:${ip}`, limit: l.perIp });
  return keys;
}
