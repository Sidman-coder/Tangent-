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
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? routeFiles(p) : name === "route.ts" ? [p] : [];
  });
}

void (import("./api-error") as Promise<typeof import("./api-error")>).then(({ apiError, SERVER_ERROR_MESSAGE, NOT_FOUND_MESSAGE }) => {
  const quiet = () => { const orig = console.error; console.error = () => {}; return () => { console.error = orig; }; };

  test("B2: a foreign-key error (someone else's id) is a plain 404, no SQL", () => {
    const restore = quiet();
    const e = Object.assign(new Error('[store] createChatSession: insert or update on table "chat_sessions" violates foreign key constraint "chat_sessions_task_fk"'), { code: "23503" });
    const r = apiError("api/sessions", e);
    restore();
    assert.equal(r.status, 404);
    assert.equal(r.body.error, NOT_FOUND_MESSAGE);
    assert.doesNotMatch(JSON.stringify(r.body), /store|violates|constraint|chat_sessions/);
  });

  test("B3: any other thrown error is a plain 500, no store text", () => {
    const restore = quiet();
    const r = apiError("api/plans", Object.assign(new Error("[store] getAppState: JWT issued at future"), { code: "PGRST303" }));
    const s = apiError("api/x", "boom");
    restore();
    assert.equal(r.status, 500);
    assert.equal(r.body.error, SERVER_ERROR_MESSAGE);
    assert.equal(s.status, 500);
  });

  test("B3: no API route sends a caught error's message to the client", () => {
    const offenders = routeFiles("app/api").filter((f) =>
      /error:\s*(?:message|msg|e\.message|err\.message|String\(e\)|\(e as Error\)\.message)\s*[},]/.test(readFileSync(f, "utf8"))
    );
    assert.deepEqual(offenders, []);
  });
});
