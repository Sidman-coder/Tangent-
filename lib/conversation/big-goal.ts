// Round 7b FIX 2: big goals (a wedding, a business, college apps) ask enough.
// Two things let one go Ready after 2 questions: the model could mark a
// must-have "assume", and when it returned no more questions the turn went
// Ready whatever was still open. For a big goal a must-have now needs a real
// answer or a skip, and code asks the config's own question when the model
// has none left, up to the size's minimum. Small and medium goals are as before.
//
// Pure (big-goal.test.ts).

import type { DiscoveryQuestion } from "./compose";
import type { GoalSize, SlotDef } from "./domains";
import { sameQuestion } from "./state";

export type SlotState = ReadonlyMap<string, { status: string; value: string }>;

/** True when a slot needs no question: known (with a value), answered or skipped. */
function settled(s: { status: string; value: string } | undefined): boolean {
  if (!s) return false;
  if (s.status === "known") return s.value.trim().length > 0;
  return s.status === "answered" || s.status === "skipped";
}

/** The must-haves still missing. An assumption only covers one on a small or medium goal. */
export function mustLeft(size: GoalSize, defs: readonly SlotDef[], slots: SlotState): string[] {
  return defs
    .filter((d) => d.must)
    .filter((d) => {
      const s = slots.get(d.key);
      return size === "big" ? !settled(s) : (s?.status ?? "open") === "open";
    })
    .map((d) => d.key);
}

/** The slots no question may be about. On a big goal under its minimum an assumed slot may still be asked. */
export function closedSlots(size: GoalSize, slots: SlotState, underMin: boolean): Set<string> {
  const out = new Set<string>();
  slots.forEach((s, key) => {
    const askable = s.status === "open" || (size === "big" && s.status !== "answered" && s.status !== "skipped" && (underMin ? !settled(s) : s.status === "assume"));
    if (!askable) out.add(key);
  });
  return out;
}

/** The model's questions, topped up from the config for a big goal: the missing
 *  must-haves first, then, under the minimum, the nice-to-haves. */
export function fillQuestions(input: {
  size: GoalSize;
  defs: readonly SlotDef[];
  slots: SlotState;
  askedTexts: readonly string[];
  questions: DiscoveryQuestion[];
  allowed: number;
  asked: number;
  min: number;
  /** How many questions they've skipped so far. */
  skips?: number;
}): DiscoveryQuestion[] {
  const { size, defs, slots, askedTexts, questions, allowed, asked, min } = input;
  // Round 7b FIX 5: one skip ended a medium conversation after one question. Until its
  // minimum it asks the must-haves the model only assumed; two skips is a real "stop asking".
  const medium = size === "medium" && asked > 0 && asked < min && (input.skips ?? 0) < 2;
  if (size !== "big" && !(medium && questions.length === 0)) return questions;
  const out = [...questions];
  const musts = new Set(mustLeft("big", defs, slots));
  const wanted = [...defs.filter((d) => musts.has(d.key)), ...defs.filter((d) => !d.must && !settled(slots.get(d.key)))];
  for (const d of wanted) {
    if (out.length >= allowed) break;
    if (medium && !musts.has(d.key)) break;
    if (!musts.has(d.key) && asked + out.length >= min) break;
    if (!d.q || out.some((o) => o.slot === d.key)) continue;
    const text = d.q;
    if ([...askedTexts, ...out.map((o) => o.text)].some((a) => sameQuestion(a, text))) continue;
    out.push({ slot: d.key, text, kind: "open", choices: [] });
  }
  return out;
}

/** A lead that says it's done can't sit above more questions ("I have what I need."). */
export function leadForQuestions(lead: string): string {
  return /\b(?:have|got) (?:what|everything|all|enough)\b|\ball set\b|\bready to (?:plan|build)\b|\bthat'?s (?:enough|everything|all i need)\b/i.test(lead) ? "" : lead;
}
