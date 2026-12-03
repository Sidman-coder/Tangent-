// Run with `npm test`. Bug bash K19: "move it to Thursday" moves the step.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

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
void Promise.all([
  import("./step-move") as Promise<typeof import("./step-move")>,
  import("../ai/plan-guard") as Promise<typeof import("../ai/plan-guard")>,
]).then(([{ parseDayMoves, resolveDayMoves, dayMoveDate }, guard]) => {
  // Saturday, Nov 28, 2026.
  const today = "2026-11-28";
  const steps = [
    { title: "Outline lab report", date: "2026-11-30" },
    { title: "Draft lab report results", date: "2026-12-01" },
    { title: "Review chem flashcards", date: "2026-12-02" },
  ];
  test("K19: a named step moves to the day asked", () => {
    assert.deepEqual(parseDayMoves("move the flashcards to Thursday"), [{ what: "the flashcards", weekday: 4 }]);
    const r = resolveDayMoves("can you move the flashcards to thursday", steps, today);
    assert.equal(r.moves[0].step.title, "Review chem flashcards");
    assert.equal(r.moves[0].date, "2026-12-03");
    assert.equal(dayMoveDate(6, today), today, "Saturday said on a Saturday is today");
  });
  test("K19: \"it\" is the step the conversation was about", () => {
    const r = resolveDayMoves("move it to Thursday", steps, today, ["The outline step is on Monday, that's too soon"]);
    assert.equal(r.moves[0]?.step.title, "Outline lab report");
    assert.equal(r.moves[0]?.date, "2026-12-03");
    const one = resolveDayMoves("move it to fri", [steps[2]], today);
    assert.equal(one.moves[0]?.date, "2026-12-04");
  });
  test("K19: an unclear step is never moved on a guess", () => {
    const r = resolveDayMoves("move it to Thursday", steps, today);
    assert.equal(r.moves.length, 0);
    assert.equal(r.unresolved.length, 1);
    assert.deepEqual(parseDayMoves("my test is on Thursday"), []);
  });
  test("K19: a reason that says it moved to a day it isn't on is false", () => {
    const wed = { date: "2026-12-02", time: "16:00", blocks: [] };
    assert.ok(guard.claimCheck("Moved to Thursday as you asked.", wed));
    assert.ok(guard.claimCheck("I moved it to Thursday so Wednesday stays free.", wed));
    assert.equal(guard.claimCheck("Moved to Wednesday as you asked.", wed), null);
  });
});
