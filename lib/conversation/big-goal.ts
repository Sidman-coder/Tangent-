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

/** True when a question asks for the goal's date (not when they're free). */
export function isDateQuestion(q: string): boolean {
  if (/\b(?:free|busy|taken|each week|a week|a day|per week|hours?|minutes?|can you (?:train|study|practice|work))\b/i.test(q)) return /\bby when\b/i.test(q);
  return /\bby when\b|\bdeadline\b|\bwhat(?:'s|\s+is)\s+the\s+date\b|\bwhich\s+(?:\w+\s+)?(?:date|weekend|month)\b|\bwhen(?:'s|\s+is|\s+are|\s+does|\s+do)\b|\b(?:first|second|third|fourth|last)\s+(?:or|and)\s+(?:first|second|third|fourth|last)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(q);
}

const NO_DATE = /^\(skipped|\b(?:not sure|no idea|don['’]?t know|dont know|idk|unsure)\b/i;

/** Round 8: the date is asked once, and once more when they skipped it or didn't know. After that it's whatever they gave. */
export function dateAsked(answers: readonly { q: string; a: string }[]): boolean {
  const dated = answers.filter((x) => x.q.split(" / ").some(isDateQuestion));
  return dated.length >= 2 || dated.some((x) => !NO_DATE.test(x.a.trim()));
}

/** The must-haves still missing. An assumption only covers one on a small or medium goal. */
export function mustLeft(size: GoalSize, defs: readonly SlotDef[], slots: SlotState): string[] {
  return defs
    .filter((d) => d.must)
    .filter((d) => {
      const s = slots.get(d.key);
      // Round 8: how they feel about it (the camera, a hard talk) is never guessed on a medium goal either.
      return size === "big" || (size === "medium" && d.stage === "fit") ? !settled(s) : (s?.status ?? "open") === "open";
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

const MONEY = /\bbudget\b|\bhow much\b.{0,30}\b(?:spend|put toward|cost|set aside)\b/i;

/** Loop 3: a question about the time they have (not how long they've done it). */
export function isTimeQuestion(q: string): boolean {
  return /\bhow (?:much time|many (?:minutes|hours))\b/i.test(q) || /\bhow long\b.{0,24}\b(?:can|could) you\b/i.test(q);
}

/** Loop 3: with every must-have in and the minimum asked, the model's doubt alone
 *  doesn't add more questions (a first robot was asked 9). */
export function enoughFor(x: { size: GoalSize; mustOpen: number; confidence: number; minConfidence: number; asked: number; min: number }): boolean {
  if (x.mustOpen > 0) return false;
  return x.confidence >= x.minConfidence || (x.asked > 0 && x.asked >= x.min + (x.size === "big" ? 0 : 1));
}

/** Loop 2: the same thing in new words: the budget once they've said about it, or
 *  a choice between things their own answer already named ("X or Y, not sure"). */
export function alreadyAnswered(q: { text: string; choices: readonly string[] }, answers: readonly { q: string; a: string }[]): boolean {
  const low = (s: string) => s.toLowerCase();
  if (MONEY.test(q.text) && answers.some((x) => MONEY.test(x.q) && /\$|\d|\bbudget\b|\bmoney\b/i.test(x.a))) return true;
  return q.choices.length >= 2 && answers.some((x) => q.choices.every((c) => low(x.a).includes(low(c))));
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
  // Round 8: a must-have about how they feel is asked before Ready, up to the size's max.
  // Loop 2: two open must-haves go in one message, not one message each.
  const openMusts = size === "medium" && (input.skips ?? 0) < 2 && questions.length > 0 ? mustLeft("small", defs, slots) : [];
  const fitLeft = size === "medium" && asked > 0 && (input.skips ?? 0) < 2 ? defs.filter((d) => d.must && d.stage === "fit" && !settled(slots.get(d.key))) : [];
  if (size !== "big" && !((medium || fitLeft.length > 0) && questions.length === 0) && openMusts.length === 0) return questions;
  const out = [...questions];
  const musts = new Set(openMusts.length ? openMusts : medium || size === "big" ? mustLeft("big", defs, slots) : fitLeft.map((d) => d.key));
  const wanted = [...defs.filter((d) => musts.has(d.key)), ...defs.filter((d) => !d.must && !settled(slots.get(d.key)))];
  for (const d of wanted) {
    if (out.length >= allowed) break;
    if (size === "medium" && !musts.has(d.key)) break;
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
