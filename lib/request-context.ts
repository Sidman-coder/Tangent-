import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/api-error";
import { MAX_BODY_BYTES, TOO_LONG_MESSAGE, tooLongField } from "@/lib/text-limits";
import { isOwnerEmail } from "@/lib/auth/access";
import { UNDER_13_API_ERROR, WAITLIST_API_ERROR, accessOf } from "@/lib/auth/gate";

// Request-scoped "who is this for" context. lib/store.ts reads it on every call
// so store functions keep their signatures without taking a user id.
//
// There is deliberately NO fallback: code that touches student data outside
// withUser() or runAsUser() throws instead of silently using the service role
// or some default student.

export type RequestContext = {
  userId: string;
  email: string;
  /** Session client (RLS-enforced) for requests; service-role client for cron. */
  db: SupabaseClient;
  /** Per-request read cache (see requestMemo). Dies with the request. */
  memo?: Map<string, Promise<unknown>>;
  /** How lib/ai/router.ts routed this request; every Claude call records it in ai_usage.route. */
  aiRoute?: string;
  /** Background writes (lib/pipeline/events.ts) to finish before the response. */
  pending?: Set<Promise<void>>;
  /** Facts the context pack put in front of the AI this request (id → text),
   *  so the change set or decision it produced can say "Used: …". */
  factsUsed?: Map<string, string>;
};

const storage = new AsyncLocalStorage<RequestContext>();

export function getRequestContext(): RequestContext {
  const ctx = storage.getStore();
  if (!ctx) {
    throw new Error(
      "No user context: student data was accessed outside withUser()/runAsUser(). Refusing to guess which student this is for."
    );
  }
  return ctx;
}

/** Runs `load` once per request for `key` and shares the result, e.g. the
 *  student's calendars, which one voice command used to read five times.
 *  Scoped to the current student's context, so it can never leak across
 *  students. A failed load is not cached. Writers call forgetMemo(key). */
export function requestMemo<T>(key: string, load: () => Promise<T>): Promise<T> {
  const ctx = getRequestContext();
  ctx.memo ??= new Map();
  const hit = ctx.memo.get(key);
  if (hit) return hit as Promise<T>;
  const p = load();
  ctx.memo.set(key, p);
  p.catch(() => ctx.memo?.delete(key));
  return p;
}

/** Records facts the AI was shown in this request. No-op outside one. */
export function noteFactsUsed(facts: { id: string; text: string }[]): void {
  const ctx = storage.getStore();
  if (!ctx || !facts.length) return;
  ctx.factsUsed ??= new Map();
  for (const f of facts) if (ctx.factsUsed.size < 30) ctx.factsUsed.set(f.id, f.text);
}

/** The facts the AI was shown so far in this request. */
export function factsUsedThisRequest(): { id: string; text: string }[] {
  const ctx = storage.getStore();
  if (!ctx?.factsUsed) return [];
  return Array.from(ctx.factsUsed.entries()).map(([id, text]) => ({ id, text }));
}

/** Longest a response waits for background writes (see trackPending). */
const PENDING_WAIT_MS = 1500;

/** Registers a background write that must never reject. withUser() and
 *  runAsUser() wait for it (up to PENDING_WAIT_MS) before returning, so it
 *  finishes on serverless hosts that freeze the function after the response. */
export function trackPending(p: Promise<void>): void {
  const ctx = getRequestContext();
  const pending = (ctx.pending ??= new Set());
  pending.add(p);
  void p.finally(() => pending.delete(p));
}

async function settlePending(ctx: RequestContext): Promise<void> {
  if (!ctx.pending?.size) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PENDING_WAIT_MS);
  });
  await Promise.race([Promise.allSettled(Array.from(ctx.pending)), timeout]);
  clearTimeout(timer);
}

/** Runs fn in ctx, then waits for its background writes. */
async function runIn<T>(ctx: RequestContext, fn: () => Promise<T> | T): Promise<T> {
  return storage.run(ctx, async () => {
    try {
      return await fn();
    } finally {
      await settlePending(ctx);
    }
  });
}

/** Labels the rest of this request's Claude calls (ai_usage.route). */
export function setAiRoute(route: string): void {
  getRequestContext().aiRoute = route;
}

/** Drops a cached read after a write that changes it. */
export function forgetMemo(key: string): void {
  getRequestContext().memo?.delete(key);
}

/** Whether the current student may use the owner's Google (Gmail / Calendar)
 *  credentials. Everyone else gets a "coming soon" response from those tools. */
export function currentUserIsOwner(): boolean {
  return isOwnerEmail(getRequestContext().email);
}

/** Wraps a Route Handler so it runs as the signed-in, allowlisted student.
 *  Responds 401/403 itself otherwise. The middleware already enforces this;
 *  checking again here keeps each route safe on its own. */
/** Bug bash Phase 2: every JSON body is checked against lib/text-limits.ts
 *  before the route runs. Over a limit: 413 with a plain sentence. The body is
 *  read once here and handed on as a fresh Request. */
async function withinTextLimits(req: Request): Promise<Request | Response> {
  if (req.method === "GET" || req.method === "HEAD" || !(req.headers.get("content-type") ?? "").includes("application/json")) return req;
  const text = await req.text();
  const tooLong = () => NextResponse.json({ ok: false, code: "too_long", error: TOO_LONG_MESSAGE }, { status: 413 });
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return tooLong();
  let parsed: unknown = undefined;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    /* not JSON after all: the route answers its own 400 */
  }
  const hit = parsed === undefined ? null : tooLongField(new URL(req.url).pathname, parsed);
  if (hit) {
    console.warn(`[limits] ${new URL(req.url).pathname} ${hit.field}: ${hit.length} > ${hit.limit}`);
    return tooLong();
  }
  return new Request(req.url, { method: req.method, headers: req.headers, body: text });
}

export function withUser(
  handler: (req: Request) => Promise<Response> | Response
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    const db = createClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Not signed in" }, { status: 401 });
    }
    // Same rules as middleware.ts (lib/auth/gate.ts): waitlist and under-13
    // accounts keep their session but reach no API.
    const access = accessOf(user);
    if (access !== "allowed") {
      return NextResponse.json(
        { ok: false, error: access === "under13" ? UNDER_13_API_ERROR : WAITLIST_API_ERROR },
        { status: 403 }
      );
    }
    const checked = await withinTextLimits(req);
    if (checked instanceof Response) return checked;
    req = checked;
    return runIn({ userId: user.id, email: user.email ?? "", db }, async () => {
      // Bug bash B1/B3: a route that throws answered an empty 500 (the app
      // read "Unexpected end of JSON input"). Now a plain sentence; the
      // reason goes to the server log, never to the client.
      try {
        return await handler(req);
      } catch (e) {
        const { status, body } = apiError(new URL(req.url).pathname.slice(1), e);
        return NextResponse.json(body, { status });
      }
    });
  };
}

/** Runs fn as a given student using the service-role client. For trusted
 *  server jobs only (cron), which have no session. */
export async function runAsUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const db = createAdminClient();
  const { data, error } = await db.from("profiles").select("email").eq("user_id", userId).single();
  if (error || !data) throw new Error(`runAsUser: no profile for user ${userId}`);
  return runIn({ userId, email: data.email ?? "", db }, fn);
}
