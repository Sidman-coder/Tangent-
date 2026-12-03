// Round 7b FIX 3: one fact, saved once. Root cause: the save path only matched
// the exact same wording (facts.ts factKey), so "40 minutes on weeknights after
// dinner" was kept again when the model reworded it. This compares what the
// two facts say: small words don't count, but a number, a day, a part of day
// or a "don't" that differs makes them two facts. Pure.

import { normalizeFactText } from "./facts";

// Words that don't change what a fact says.
const SOFT = new Set(
  "a an and are as at be been being but by can could do does for from get had has have having how i if in into is it its just me my of off on only or so some such than that the their them they this to up usually was we were when which while who will with would you your yours about around roughly approximately pretty really quite also able available best better work working works study studying session sessions time times give spend put have need needs want wants like likes prefer prefers tend usually each every per one go let make most more mostly plan free open".split(" ")
);
const SAME: Record<string, string> = {
  min: "minute", mins: "minute", minutes: "minute", hr: "hrs", hour: "hrs", hours: "hrs",
  weeknights: "weeknight", weekdays: "weekday", weekends: "weekend", mornings: "morning", evenings: "evening", afternoons: "afternoon", nights: "night",
  mon: "monday", mondays: "monday", tue: "tuesday", tues: "tuesday", tuesdays: "tuesday", wed: "wednesday", wednesdays: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", thursdays: "thursday", fri: "friday", fridays: "friday", sat: "saturday", saturdays: "saturday", sun: "sunday", sundays: "sunday",
};
const NEGATIVE = /\b(?:not|never|no|none|cannot|hates?|hated|dislikes?|avoids?|rather not|without)\b|n['’]t\b/i;
/** Facts that say "before" and "after" the same thing differ. */
const ORDER = ["before", "after"];
const WHEN = new Set("monday tuesday wednesday thursday friday saturday sunday weeknight weekday weekend morning afternoon evening night before after dinner school lunch".split(" "));

function stem(w: string): string {
  if (SAME[w]) return SAME[w];
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  return w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w;
}

/** The words that carry a fact's meaning. */
export function meaningWords(text: string): Set<string> {
  const t = normalizeFactText(text.replace(/['’](?:re|ve|ll|d|s|t|m)\b/gi, ""))
    .replace(/\b(?:school|work|week) nights?\b/g, "weeknight")
    .replace(/(\d+)\s*(?:am|pm)\b/g, "$1");
  return new Set(
    t
      .split(" ")
      .filter((w) => w && !SOFT.has(w))
      .map(stem)
  );
}

const inter = (a: Set<string>, b: Set<string>) => Array.from(a).filter((w) => b.has(w));
const numbers = (s: Set<string>) => Array.from(s).filter((w) => /^\d/.test(w)).sort().join(",");

/** Two facts say the same thing: one's meaning is inside the other's, and
 *  nothing that matters (numbers, days, "not") disagrees. */
export function sameFact(a: string, b: string): boolean {
  if (normalizeFactText(a) === normalizeFactText(b)) return true;
  if (NEGATIVE.test(a) !== NEGATIVE.test(b)) return false;
  const x = meaningWords(a);
  const y = meaningWords(b);
  if (numbers(x) !== numbers(y)) return false;
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  if (small.size < 2) return false;
  const shared = inter(small, big).length;
  if (shared < small.size) return false;
  if (ORDER.some((w) => small.has(w) !== big.has(w) && ORDER.some((o) => o !== w && small.has(o)))) return false;
  return small.size / big.size >= 0.6;
}

/** Whether the newer wording says at least as much, so it should replace the older one. */
export function saysMore(newer: string, older: string): boolean {
  const n = meaningWords(newer);
  const o = meaningWords(older);
  const lostWhen = Array.from(o).some((w) => WHEN.has(w) && !n.has(w));
  return !lostWhen && n.size > o.size;
}
