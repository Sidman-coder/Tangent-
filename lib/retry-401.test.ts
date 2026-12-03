// Round 8 Step 4: one 401 that goes away by itself is asked again once.
import { test } from "node:test";
import assert from "node:assert/strict";

void (import("./retry-401.ts" as string) as Promise<typeof import("./retry-401")>).then(({ fetchRetry401 }) => {
  const server = (...statuses: number[]) => {
    const calls: unknown[] = [];
    return { calls, fetch: async (...a: unknown[]) => (calls.push(a), new Response("{}", { status: statuses[calls.length - 1] ?? 500 })) };
  };

  test("a 401 that clears is retried once and works", async () => {
    const s = server(401, 200);
    assert.equal((await fetchRetry401("/api/tasks", { cache: "no-store" }, { fetch: s.fetch as typeof fetch, waitMs: 1 })).status, 200);
    assert.equal(s.calls.length, 2);
    assert.deepEqual(s.calls[0], s.calls[1]);
  });
  test("really signed out: the second 401 stands", async () => {
    const s = server(401, 401, 200);
    assert.equal((await fetchRetry401("/api/tasks", undefined, { fetch: s.fetch as typeof fetch, waitMs: 1 })).status, 401);
    assert.equal(s.calls.length, 2);
  });
  test("other answers are never retried", async () => {
    for (const st of [200, 403, 429, 500]) {
      const s = server(st, 200);
      assert.equal((await fetchRetry401("/api/tasks", undefined, { fetch: s.fetch as typeof fetch, waitMs: 1 })).status, st);
      assert.equal(s.calls.length, 1);
    }
  });
});
