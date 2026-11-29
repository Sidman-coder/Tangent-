// Run with `npm test`. Bug bash Phase 2: server-side length limits on every text field.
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

void (import("./text-limits") as Promise<typeof import("./text-limits")>).then(({ tooLongField, limitFor, SHORT_TEXT, DEFAULT_TEXT, LONG_TEXT }) => {
  test("each kind of field has its limit", () => {
    assert.equal(limitFor("/api/tasks", "title"), SHORT_TEXT);
    assert.equal(limitFor("/api/plans", "planId"), SHORT_TEXT);
    assert.equal(limitFor("/api/sessions", "content"), LONG_TEXT);
    assert.equal(limitFor("/api/tasks", "notes"), LONG_TEXT);
    assert.equal(limitFor("/api/settings", "whatever"), DEFAULT_TEXT);
    assert.equal(limitFor("/api/context", "text"), 80_000);
    assert.equal(limitFor("/api/chat", "text"), LONG_TEXT);
  });

  test("5,000 characters in a title is refused; the same in notes is fine", () => {
    const long = "x".repeat(5000);
    assert.deepEqual(tooLongField("/api/tasks", { action: "add_task", title: long }), { field: "title", limit: SHORT_TEXT, length: 5000 });
    assert.equal(tooLongField("/api/tasks", { action: "add_task", title: "Essay", notes: long }), null);
  });

  test("nested fields and arrays are checked; emoji, RTL and markup are just text", () => {
    assert.equal(tooLongField("/api/chat", { messages: [{ role: "user", content: "مرحبا 👋 <script>alert(1)</script>" }] }), null);
    const hit = tooLongField("/api/chat", { messages: [{ role: "user", content: "ok" }, { role: "user", content: "y".repeat(LONG_TEXT + 1) }] });
    assert.equal(hit?.field, "messages[1].content");
    assert.equal(tooLongField("/api/changesets/x", { ops: [{ op: "add_task", title: "z".repeat(SHORT_TEXT + 1) }] })?.field, "ops[0].title");
    assert.equal(tooLongField("/api/x", "w".repeat(DEFAULT_TEXT + 1))?.field, "(body)");
    assert.equal(tooLongField("/api/x", { n: 5, ok: true, nothing: null }), null);
  });
});
