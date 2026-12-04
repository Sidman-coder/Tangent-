// Round 8 slip 6: a big goal's questions come before the Plan button.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try { return next(`${specifier}.ts`, context); } catch { /* fall through */ }
    }
    return next(specifier, context);
  },
});

void (import("./first-ask") as Promise<typeof import("./first-ask")>).then(({ bigGoalTurn }) => {
  const base = { schedulable: true, size: "big" as const, continued: false, capture: false };

  test("slip 6: a big goal said on Home gets questions, not the button", () => {
    assert.equal(bigGoalTurn({ ...base, text: "help me plan my cousin's wedding" }), "ask");
    assert.equal(bigGoalTurn({ ...base, text: "I want to start a business" }), "ask");
  });
  test("slip 6: a question about a big goal is answered, with no button yet", () => {
    assert.equal(bigGoalTurn({ ...base, text: "how long does SAT prep usually take?" }), "talk");
    assert.equal(bigGoalTurn({ ...base, text: "ok cool", continued: true }), "talk");
  });
  test("slip 6: a smaller goal, or no goal, is as before", () => {
    assert.equal(bigGoalTurn({ ...base, text: "I have a Calc BC test", size: null }), null);
    assert.equal(bigGoalTurn({ ...base, text: "learn guitar", size: "medium" }), null);
    assert.equal(bigGoalTurn({ ...base, text: "what's a wedding planner?", schedulable: false }), null);
    // Capture has no room for a talk: its button hands the goal to Home, where the questions are.
    assert.equal(bigGoalTurn({ ...base, text: "help me plan my cousin's wedding", capture: true }), null);
  });
});
