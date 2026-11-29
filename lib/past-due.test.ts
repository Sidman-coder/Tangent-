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

void (import("./past-due") as Promise<typeof import("./past-due")>).then(({ sayPastDue }) => {
  test("K24: model text says past due, never overdue", () => {
    assert.equal(sayPastDue("Overdue: 2 tasks"), "Past due: 2 tasks");
    assert.equal(sayPastDue("You have 3 overdue items and one over-due essay."), "You have 3 past due items and one past due essay.");
    assert.equal(sayPastDue("OVERDUE (2)"), "PAST DUE (2)");
    assert.equal(sayPastDue("Nothing is late."), "Nothing is late.");
    assert.equal(sayPastDue("moverdue"), "moverdue");
  });
});
