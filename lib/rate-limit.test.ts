// Run with `npm test`. Bug bash Phase 2: per-student and per-IP request limits.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

void (import("./rate-limit") as Promise<typeof import("./rate-limit")>).then(({ RateLimiter, limitKind, limitKeys, RATE_LIMITS }) => {
  test("which requests count, and against what", () => {
    assert.equal(limitKind("GET", "/api/state"), null);
    assert.equal(limitKind("POST", "/api/chat"), "ai");
    assert.equal(limitKind("POST", "/api/voice-browser"), "ai");
    assert.equal(limitKind("POST", "/api/tasks"), "write");
    // B16: the bell's page-load check makes at most one model call per 4 hours,
    // so it mustn't use up the per-minute AI allowance that chat and voice share.
    assert.equal(limitKind("POST", "/api/proactive"), "write");
    assert.equal(limitKind("DELETE", "/api/ai-activity"), "write");
    assert.equal(limitKind("POST", "/auth/password"), "auth");
    assert.equal(limitKind("POST", "/auth/verify/"), "auth");
    assert.equal(limitKind("GET", "/auth/callback"), null);
    assert.equal(limitKind("GET", "/api/cron/daily-brief"), null);
    assert.equal(limitKind("POST", "/today"), null);
  });

  test("a student over the limit is refused with a wait; others are not", () => {
    const rl = new RateLimiter();
    const { perKey, windowMs } = RATE_LIMITS.ai;
    const t0 = 1_000_000;
    for (let i = 0; i < perKey; i++) assert.deepEqual(rl.hit(limitKeys("ai", "u1", "1.1.1.1"), windowMs, t0 + i), { ok: true });
    const refused = rl.hit(limitKeys("ai", "u1", "1.1.1.1"), windowMs, t0 + perKey);
    assert.equal(refused.ok, false);
    assert.ok(!refused.ok && refused.retryAfterSec >= 1 && refused.retryAfterSec <= 60);
    // Same school IP, another student: fine.
    assert.deepEqual(rl.hit(limitKeys("ai", "u2", "1.1.1.1"), windowMs, t0 + perKey), { ok: true });
    // A minute later the window has slid.
    assert.deepEqual(rl.hit(limitKeys("ai", "u1", "1.1.1.1"), windowMs, t0 + windowMs + 1), { ok: true });
  });

  test("one IP is limited across students; refused requests don't count", () => {
    const rl = new RateLimiter();
    const { perIp, windowMs } = RATE_LIMITS.auth;
    for (let i = 0; i < perIp; i++) assert.ok(rl.hit(limitKeys("auth", `s${i}@x.org`, "9.9.9.9"), windowMs, i).ok);
    assert.equal(rl.hit(limitKeys("auth", "new@x.org", "9.9.9.9"), windowMs, perIp).ok, false);
    // The refused email wasn't counted: from another IP it still has its full allowance.
    for (let i = 0; i < RATE_LIMITS.auth.perKey; i++) assert.ok(rl.hit(limitKeys("auth", "new@x.org", "8.8.8.8"), windowMs, perIp + i).ok);
    assert.equal(rl.hit(limitKeys("auth", "new@x.org", "8.8.8.8"), windowMs, perIp + 50).ok, false);
  });
});
