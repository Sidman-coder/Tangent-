// Run with `npm test`. Bug bash K10: all-day events never read as 9:00 AM.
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

void (import("./dates") as Promise<typeof import("./dates")>).then(({ isAllDayTask }) => {

test("K10: the all_day column decides once it's there; the note decides before the migration", () => {
  // After migration 20261128010000: the column.
  assert.equal(isAllDayTask({ allDay: true, time: "09:00", notes: "From my.ics" }), true);
  assert.equal(isAllDayTask({ allDay: false, time: "09:00", notes: "All day · From my.ics" }), false);
  // Before it: the import's "All day" note.
  assert.equal(isAllDayTask({ time: "09:00", notes: "All day · From my.ics" }), true);
  assert.equal(isAllDayTask({ time: "09:00", notes: "From my.ics" }), false);
  // Given a real time by the student, it's at that time either way.
  assert.equal(isAllDayTask({ allDay: true, time: "16:00" }), false);
  assert.equal(isAllDayTask({ time: "16:00", notes: "All day · From my.ics" }), false);
});
});
