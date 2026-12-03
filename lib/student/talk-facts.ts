// Round 7b FIX 3: which stored facts a talk reply may use. Root cause: the talk
// prompt got the ten best-ranked facts whatever they were about, so an art
// account was told it suits "someone who wants to get better at public
// speaking". Now a fact is in only when it's about what they're talking about,
// or about how they work (time, energy, comfort). Pure.

import type { FactCategory } from "./facts";

export type TalkFact = { text: string; factCategory?: FactCategory };

const GENERIC = new Set(
  "a about account after again all also an and any are around as at back be because been before being best better big but by can class classes come could day days did do does doing done each even every far feel find first for from get getting give go goal goals going good got had has have help her here him his how i if in into is it its just keep kind know last learn like little long look lot made make many me more most much my need never new next no not now of off on one only or other our out over own part people plan project put really right said school see set she should show so some something start started starting still such take than that the their them then there these they thing things think this those time to too try trying under up us use very want wants was way we week weeks well were what when where which while who why will with work working would year you your".split(" ")
);

function stems(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.toLowerCase().replace(/['’]\w+/g, "").match(/[a-z0-9]+/g) ?? []) {
    if (w.length < 3 || GENERIC.has(w)) continue;
    out.add(w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  }
  return Array.from(out);
}

/** The two texts share a real word ("calc" counts for "calculus"). */
export function sharesTopic(a: string, b: string): boolean {
  const y = stems(b);
  return stems(a).some((w) => y.some((v) => v === w || (Math.min(v.length, w.length) >= 4 && (v.startsWith(w) || w.startsWith(v)))));
}

/** A question about the student's own work as a whole: everything they've said is on topic. */
export function aboutThemselves(query: string): boolean {
  return /\b(?:my (?:goals?|projects?|week|schedule|plans?|day|priorities|work)|what (?:should|do) i (?:do|work on|focus on|start|have)|how am i doing|am i on (?:track|pace)|about me|(?:know|remember) about me|you remember|what'?s next)\b/i.test(query);
}

const GOAL = /\b(?:want(?:s)? to|goal|working toward|aiming (?:for|to)|trying to|hop(?:e|ing) to|dream|someday|get better at|improve at)\b/i;
const HOW =
  /\b(?:mon|tues?|wednes|wed|thu(?:rs)?|fri|satur|sat|sun)(?:day)?s?\b|\b(?:morning|afternoon|evening|night|weeknight|weekday|weekend|dinner|after school|before school|bedtime|minutes?|mins?|hours?|hrs?|focus\w*|distract\w*|tired|sleepy|energy|energi[sz]ed|procrastinat\w*|put(?:s|ting)? (?:it|things) off|last[- ]minute|breaks?|burn(?:ed|t)? out|overwhelm\w*|stress\w*|short sessions?|long sessions?|music|playlist|alone|quiet|camera|shy|introvert\w*|extrovert\w*|awkward|nervous|talking to (?:people|strangers)|phone calls?|perfectionist|overthink\w*|remind\w*|push(?:ed)?|nudge\w*|budget|no money)\b/i;
const COLLEGE = /\b(?:college|university|universities|application|common app|admission|scholarship|essay)\w*/i;

/** Whether a talk reply about `query` may see this fact. */
export function factForTalk(fact: TalkFact, query: string): boolean {
  const { text, factCategory } = fact;
  if (!query.trim() || aboutThemselves(query)) return true;
  if (sharesTopic(text, query)) return true;
  if (factCategory === "future" && COLLEGE.test(query)) return true;
  // A goal, or time set aside for something else, is about that thing only.
  if (factCategory === "goals" || factCategory === "future" || GOAL.test(text)) return false;
  if (/^you can give .+? to \S/i.test(text) || /\b(?:for|of) [A-Z]/.test(text)) return false;
  if (factCategory === "push_style") return true;
  return HOW.test(text);
}

/** The old-conversation summary, only the sentences that fit. */
export function summaryForTalk(summary: string, query: string): string {
  return summary
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && factForTalk({ text: s }, query))
    .join(" ");
}
