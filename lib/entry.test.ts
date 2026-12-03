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

void (import("./entry") as Promise<typeof import("./entry")>).then(({ entryRedirect }) => {
  test("B10: opening the app goes to the capture home before rendering", () => {
    const q = (s: string) => new URLSearchParams(s);
    assert.equal(entryRedirect("/", q(""), false), "/capture");
    assert.equal(entryRedirect("/", q(""), true), null);
    assert.equal(entryRedirect("/", q("capture=1"), true), "/capture?capture=1");
    assert.equal(entryRedirect("/", q("capture=1"), false), "/capture?capture=1");
    // Links with a query keep their meaning.
    assert.equal(entryRedirect("/", q("ask=1"), false), null);
    // Only the home address.
    assert.equal(entryRedirect("/capture", q(""), false), null);
    assert.equal(entryRedirect("/tasks", q(""), false), null);
    // Old addresses, after the gate.
    assert.equal(entryRedirect("/today", q(""), true), "/");
    assert.equal(entryRedirect("/ai", q(""), false), "/");
    assert.equal(entryRedirect("/path", q(""), true), "/tangents");
    assert.equal(entryRedirect("/today", q("ask=1"), true), "/?ask=1");
  });
});
