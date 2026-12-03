// Round 8 slip 6: for a big goal, Tangent's questions come before "Plan this
// into my calendar". Pure (first-ask.test.ts).

import { QUESTION_START } from "../ask-route";
import type { GoalSize } from "./domains";

/**
 * What a message Home would answer with a Plan button does when the goal is big:
 * "ask" starts the questions, "talk" answers it with no button yet. Null: not a
 * big goal (or Capture, which hands it to Home), so it's as before.
 */
export function bigGoalTurn(input: { text: string; schedulable: boolean; size: GoalSize | null; continued: boolean; capture: boolean }): "ask" | "talk" | null {
  if (!input.schedulable || input.size !== "big" || input.capture) return null;
  const t = input.text.trim();
  return input.continued || /\?\s*$/.test(t) || QUESTION_START.test(t) ? "talk" : "ask";
}
