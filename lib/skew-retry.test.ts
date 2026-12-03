// Run with `npm test`.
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

void (import("./supabase/skew-retry") as Promise<typeof import("./supabase/skew-retry")>).then(({ withJwtSkewRetry }) => {
  const future = () => new Response(JSON.stringify({ code: "PGRST303", message: "JWT issued at future" }), { status: 401 });
  const ok = () => new Response("[]", { status: 200 });
  const noWait = async () => {};

  test("B1: a JWT-from-the-future refusal is retried and the query answers", async () => {
    const answers = [future(), ok()];
    let calls = 0;
    const f = withJwtSkewRetry(async () => answers[calls++], [1, 1], noWait);
    const res = await f("https://x.supabase.co/rest/v1/tasks", { method: "GET" });
    assert.equal(res.status, 200);
    assert.equal(calls, 2);
  });

  test("B1: other 401s and errors are not retried", async () => {
    let calls = 0;
    const f = withJwtSkewRetry(async () => { calls++; return new Response(JSON.stringify({ code: "PGRST301", message: "JWT expired" }), { status: 401 }); }, [1, 1], noWait);
    assert.equal((await f("u")).status, 401);
    assert.equal(calls, 1);
    calls = 0;
    const g = withJwtSkewRetry(async () => { calls++; return new Response("{}", { status: 500 }); }, [1, 1], noWait);
    assert.equal((await g("u")).status, 500);
    assert.equal(calls, 1);
  });

  test("B1: gives up after the last wait and returns the refusal", async () => {
    let calls = 0;
    const f = withJwtSkewRetry(async () => { calls++; return future(); }, [1, 1], noWait);
    const res = await f("u");
    assert.equal(res.status, 401);
    assert.equal(calls, 3);
    assert.match(await res.text(), /PGRST303/);
  });
});
