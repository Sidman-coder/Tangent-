// Run with `npm test`. Same resolve hook as the other lib tests.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Task } from "@/lib/types";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(`../../${specifier.slice(2)}`, import.meta.url).href;
    if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

type Mod = typeof import("./busy-lines");
void (import("./busy-lines") as Promise<Mod>).then(({ busyLines, busyText, timeForModel }) => {
  test("K4: one busy paragraph for every AI prompt; empty when there's nothing", () => {
    const soccerK = { id: "s", title: "Soccer practice", date: "2026-12-02", time: "17:00", completed: false, kind: "commitment", notes: "Until 7:00 PM", recurring: { enabled: true, parentId: "cmt_x_1_0_practice_w1", frequency: "weekly", daysOfWeek: [3] }, commitment: "fixed" };
    assert.equal(busyText([soccerK] as unknown as Task[], "2026-11-28", "2026-12-04"), ["ALREADY BUSY (commitments, not work; never plan over these):", "- 2026-12-02 (Wed) 5:00 PM–7:00 PM: Soccer practice"].join("\n"));
    assert.equal(busyText([] as Task[], "2026-11-28", "2026-12-04"), "");
  });

  const soccer = { id: "s", title: "Soccer practice", date: "2026-12-02", time: "17:00", completed: false, kind: "commitment", notes: "Until 7:00 PM", recurring: { enabled: true, parentId: "cmt_x_1_0_practice_w1", frequency: "weekly", daysOfWeek: [3] }, commitment: "fixed" };
  const school = { id: "k", title: "School", date: "2026-12-02", time: "08:00", completed: false, kind: "school", notes: "Until 5:00 PM", recurring: { enabled: true, parentId: "cmt_x_0", frequency: "weekly" } };
  const essay = { id: "e", title: "English essay", date: "2026-12-02", time: "19:00", completed: false };

  test("soccer practice reaches the model's week with its end time; School and work don't (review 2026-11-28)", () => {
    const lines = busyLines([soccer, school, essay] as unknown as Task[], "2026-11-28", "2026-12-04");
    assert.deepEqual(lines, ["- 2026-12-02 (Wed) 5:00 PM–7:00 PM: Soccer practice"]);
  });

  test("outside the window or done: left out", () => {
    assert.deepEqual(busyLines([{ ...soccer, date: "2026-12-09" }, { ...soccer, completed: true }] as unknown as Task[], "2026-11-28", "2026-12-04"), []);
  });

  test("an imported all-day event reads 'all day', not 09:00", () => {
    assert.equal(timeForModel({ time: "09:00", notes: "All day · From my.ics" }), " (all day)");
    assert.equal(timeForModel({ time: "23:59" }), "");
    assert.equal(timeForModel({ time: "16:15" }), " 16:15");
    // An imported all-day event the student later put at 4 PM is at 4 PM (live 2026-11-28).
    assert.equal(timeForModel({ time: "16:00", notes: "All day · From my.ics" }), " 16:00");
  });
});
