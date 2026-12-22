// Run with `npm test`. Same resolve hook as schedule-slots.test.ts: the app
// imports without file extensions, which plain Node cannot resolve.
import * as nodeModule from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";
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


type Big = typeof import("./big-week");
type Recap = typeof import("./week-recap");
void Promise.all([import("./big-week.ts" as string) as Promise<Big>, import("./week-recap.ts" as string) as Promise<Recap>]).then(
  ([{ bigWeek, lightenable, planLighten }, { recapLine, weekRecap, weekStartOf }]) => {
    let n = 0;
    const task = (title: string, date: string, extra: Partial<Task> = {}): Task =>
      ({ id: `t${++n}`, title, date, time: "16:00", completed: false, kind: "personal", commitment: "flexible", ...extra }) as Task;
    const canvas = (title: string, date: string) => task(title, date, { source: "canvas", kind: "school", time: "23:59", commitment: undefined });
    const MON = "2026-12-14";
    const FRI = "2026-12-18";
    const ctx = { now: { date: MON, minutes: 15 * 60 }, cap: { weekday: 120, weekend: 180 } } as Parameters<typeof planLighten>[1];
    const midterms = () => [canvas("Chem midterm", "2026-12-16"), canvas("Calc midterm", FRI), canvas("Lit essay", "2026-12-17")];

    test("exams stacking up make a big week; ordinary homework doesn't", () => {
      assert.equal(bigWeek([canvas("Chem midterm", FRI)], MON), null);
      assert.equal(bigWeek([canvas("Lab 1", FRI), canvas("Lab 2", FRI)], MON), null);
      const week = bigWeek(midterms(), MON);
      assert.equal(week?.exams, 2);
      assert.equal(week?.until, FRI);
      assert.deepEqual(week?.anchors.map((t) => t.title), ["Chem midterm", "Lit essay", "Calc midterm"]);
      const homework = (k: number) => Array.from({ length: k }, (_, i) => canvas(`Homework ${i}`, FRI));
      assert.equal(bigWeek([canvas("Chem quiz", FRI), ...homework(5)], MON), null, "a quiz and homework is a normal week");
      assert.equal(bigWeek([canvas("Chem test", FRI), ...homework(3)], MON), null);
      assert.ok(bigWeek([canvas("Chem test", FRI), ...homework(4)], MON));
      assert.ok(bigWeek(homework(8), MON));
    });

    test("done work and work a week out don't count", () => {
      assert.equal(bigWeek(midterms().map((t) => ({ ...t, completed: true })), MON), null);
      assert.equal(bigWeek([canvas("Chem midterm", "2026-12-21"), canvas("Calc midterm", "2026-12-22")], MON), null);
    });

    test("only work that isn't for the exams can move", () => {
      const poster = task("Buy poster board", "2026-12-15");
      const tasks = [
        ...midterms(),
        poster,
        task("Study for history", "2026-12-15"), // study is never in the way
        task("Chemistry formula sheet", "2026-12-15"), // same subject as an exam
        task("Dentist", "2026-12-15", { kind: "commitment", commitment: "fixed" }),
        task("Mow the lawn", "2026-12-20"), // already after it
      ];
      const week = bigWeek(tasks, MON)!;
      assert.deepEqual(lightenable(tasks, week, MON).map((t) => t.id), [poster.id]);
    });

    test("clearing the week moves those steps past the last exam, and nothing else", () => {
      const poster = task("Buy poster board", "2026-12-15");
      const cad = task("Sketch the intake arm", "2026-12-16", { planId: "robot" });
      const tasks = [...midterms(), poster, cad, task("Study for calc", "2026-12-16")];
      const plan = planLighten(tasks, ctx)!;
      assert.deepEqual(plan.moves.map((m) => m.taskId).sort(), [poster.id, cad.id].sort());
      for (const m of plan.moves) assert.ok(m.date > FRI, `${m.date} is after ${FRI}`);
    });

    test("a project due during the crunch keeps its steps", () => {
      const step = task("Sketch the intake arm", "2026-12-15", { planId: "robot" });
      const due = task("Robot check-in", "2026-12-17", { planId: "robot", kind: "commitment", commitment: "fixed" });
      assert.deepEqual(planLighten([...midterms(), step, due], ctx)?.moves, []);
    });

    test("an ordinary week has nothing to clear", () => {
      assert.equal(planLighten([task("Buy poster board", "2026-12-15")], ctx), null);
    });

    const dayOf = (iso: string) => iso.slice(0, 10);
    test("the week starts where the student set it", () => {
      assert.equal(weekStartOf("2026-12-16", 0), "2026-12-13");
      assert.equal(weekStartOf("2026-12-16", 1), "2026-12-14");
      assert.equal(weekStartOf("2026-12-13", 1), "2026-12-07");
    });

    test("the recap counts this week's work and the moves that stuck", () => {
      const tasks = [task("a", "2026-12-14", { completed: true }), task("b", "2026-12-15"), task("c", "2026-12-07", { completed: true }), task("School", "2026-12-14", { kind: "school" })];
      const actions = [
        { createdAt: "2026-12-14T20:00:00Z", undone: false, moved: 2 },
        { createdAt: "2026-12-14T21:00:00Z", undone: true, moved: 5 },
        { createdAt: "2026-12-10T21:00:00Z", undone: false, moved: 3 },
      ];
      const recap = weekRecap(tasks, actions, "2026-12-15", { dayOf })!;
      assert.deepEqual(recap, { done: 1, total: 2, percent: 50, moved: 2 });
      assert.equal(recapLine(recap), "2 steps got a new time instead of getting dropped.");
      assert.equal(recapLine({ done: 1, total: 3, percent: 33, moved: 0 }), "2 to go.");
      assert.equal(weekRecap([task("b", "2026-12-15")], [], "2026-12-15", { dayOf }), null);
    });
  }
);
