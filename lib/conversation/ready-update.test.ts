// Round 8 slip 4: an updated Ready shows only what changed, and the lines it
// leaves unsaid are still promised.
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

void Promise.all([import("./state") as Promise<typeof import("./state")>, import("./compose") as Promise<typeof import("./compose")>]).then(
  ([{ formatGoal, parseGoal, isReadyMessage, readySummary, studentWords, countAsked, READY_REST, READY_SAME }, { composeMessage, keptLines }]) => {
    const LINES = ["Three short runs on free evenings", "One longer run on Saturday"];
    const first = composeMessage("ready", { lead: "Nice.", firstTurn: false, questions: [], summary: LINES });

    test("slip 4: the first Ready shows every line once", () => {
      assert.ok(isReadyMessage(first));
      assert.deepEqual(readySummary(first), LINES);
      assert.deepEqual(readySummary(composeMessage("ready", { lead: "", firstTurn: false, questions: [], summary: [LINES[0], LINES[0], LINES[1]] })), LINES);
    });

    test("slip 4: an update shows only the changed lines", () => {
      const now = [LINES[0], "One longer run on Sunday, since Saturdays are out"];
      const up = composeMessage("ready", { lead: "Saturdays are out.", firstTurn: false, questions: [], summary: now, updated: true, said: [first] });
      assert.ok(isReadyMessage(up));
      assert.deepEqual(readySummary(up), [now[1]]);
      assert.ok(up.includes(READY_REST));
      assert.ok(!up.includes(LINES[0]));
      assert.deepEqual(keptLines(now, LINES), [LINES[0]]);
    });

    test("slip 4: an update that changes no line doesn't list them again", () => {
      const up = composeMessage("ready", { lead: "Good to know.", firstTurn: false, questions: [], summary: LINES, updated: true, said: [first] });
      assert.ok(isReadyMessage(up));
      assert.ok(up.includes(READY_SAME));
      assert.deepEqual(readySummary(up), []);
    });

    test("slip 4: a lead already said is dropped", () => {
      const again = composeMessage("ready", { lead: "Saturdays are out.", firstTurn: false, questions: [], summary: LINES, said: ["Saturdays are out. What else?"] });
      assert.ok(!again.includes("Saturdays are out."));
    });

    test("slip 4: kept promises ride in planGoal, and are never the student's words", () => {
      const state = { goal: "Run a 5k", answers: [{ q: "How many days?", a: "three" }], kept: [LINES[0]] };
      const text = formatGoal(state);
      assert.deepEqual(parseGoal(text), state);
      assert.deepEqual(parseGoal(formatGoal({ goal: "Run a 5k", answers: [], kept: [LINES[0]] })), { goal: "Run a 5k", answers: [], kept: [LINES[0]] });
      assert.ok(!studentWords(text).includes(LINES[0]));
      assert.equal(countAsked(parseGoal(text).answers), 1);
      assert.deepEqual(parseGoal(formatGoal({ ...state, kept: undefined })).kept, undefined);
    });
  }
);
