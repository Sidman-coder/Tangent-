// Run with `npm test`. Bug bash K7: work for something due on a day goes before that day.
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

type Mod = typeof import("./time");
void (import("./time") as Promise<Mod>).then(({ beforeDeadline }) => {
  test("K7: study for a test tomorrow with no room left today still lands today, not on the test day", () => {
    assert.deepEqual(beforeDeadline("2026-11-28", "2026-11-29"), { latest: "2026-11-28", fallback: "2026-11-28" });
  });
  test("K7: a deadline later in the week: work any day before it; the fallback is tomorrow", () => {
    assert.deepEqual(beforeDeadline("2026-11-28", "2026-12-03"), { latest: "2026-12-02", fallback: "2026-11-29" });
  });
  test("K7: due today: today is the last day; no deadline: no limit", () => {
    assert.deepEqual(beforeDeadline("2026-11-28", "2026-11-28"), { latest: "2026-11-28", fallback: "2026-11-28" });
    assert.deepEqual(beforeDeadline("2026-11-28", null), { latest: undefined, fallback: "2026-11-29" });
  });
});
