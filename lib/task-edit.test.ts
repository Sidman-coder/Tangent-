// Run with `npm test`. Same resolve hook as task-when.test.ts.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Task } from "./types";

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

type Mod = typeof import("./task-edit");
void (import("./task-edit.ts" as string) as Promise<Mod>).then(({ clockLength, editFields, priorGroups, shiftedEnd }) => {
  const base: Task = { id: "a", title: "Robotics", date: "2026-12-21", time: "08:00", completed: false };
  const practice: Task = {
    ...base,
    id: "p",
    notes: "Until 5:30 PM",
    time: "15:30",
    kind: "commitment",
    recurring: { enabled: true, frequency: "weekly", daysOfWeek: [1], endDate: "2027-04-01", parentId: "cmt_a_0_0_practice_w1" },
  };
  const ok = (r: ReturnType<typeof editFields>) => {
    assert.ok("fields" in r, JSON.stringify(r));
    return r.fields;
  };

  test("a wrong 8 AM becomes 4:30 to 6:30 in one edit", () => {
    assert.deepEqual(ok(editFields(base, { time: "16:30", endTime: "18:30" })), { time: "16:30", durationMin: 120 });
  });
  test("nothing changed writes nothing", () => {
    assert.deepEqual(ok(editFields({ ...base, durationMin: 60 }, { title: "Robotics", date: base.date, time: "08:00", endTime: "09:00" })), {});
  });
  test("a commitment keeps its end in the Until note", () => {
    assert.deepEqual(ok(editFields(practice, { time: "16:30", endTime: "18:30" }, "all")), { time: "16:30", notes: "Until 6:30 PM" });
  });
  test("moving a commitment's start past its end is refused, not saved", () => {
    assert.ok("error" in editFields(practice, { time: "18:00" }));
  });
  test("a whole series keeps its own days", () => {
    assert.deepEqual(ok(editFields(practice, { date: "2026-12-22", title: "Practice" }, "all")), { title: "Practice" });
  });
  test("end before start, an empty name and Canvas dates say why", () => {
    assert.ok("error" in editFields(base, { time: "16:30", endTime: "15:00" }));
    assert.ok("error" in editFields(base, { title: "  " }));
    assert.ok("error" in editFields({ ...base, source: "canvas" }, { date: "2026-12-25" }));
  });
  test("an all-day task given a time stops being all day", () => {
    assert.deepEqual(ok(editFields({ ...base, time: "09:00", allDay: true }, { time: "09:00" })), { time: "09:00", allDay: false });
  });
  test("clearing the end clears the length", () => {
    assert.deepEqual(ok(editFields({ ...base, durationMin: 60 }, { endTime: null })), { durationMin: null });
  });
  test("moving the start keeps the length", () => {
    assert.equal(shiftedEnd("15:30", "17:30", "16:30"), "18:30");
    assert.equal(shiftedEnd("15:30", null, "16:30"), null);
  });
  test("a late start can end after midnight; an afternoon one can't", () => {
    assert.equal(shiftedEnd("22:00", "23:30", "23:00"), "00:30");
    assert.equal(shiftedEnd("15:00", "17:00", "16:00"), "18:00");
    assert.equal(clockLength("23:00", "01:00"), 120);
    assert.ok((clockLength("16:00", "15:00") ?? 0) <= 0);
  });
  test("undo restores a one-off exception inside the series", () => {
    const odd = { ...practice, id: "odd", time: "14:00" };
    const groups = priorGroups([practice, { ...practice, id: "p2" }, odd], { time: "16:30" });
    assert.deepEqual(groups, [
      { ids: ["p", "p2"], fields: { time: "15:30" } },
      { ids: ["odd"], fields: { time: "14:00" } },
    ]);
  });
});
