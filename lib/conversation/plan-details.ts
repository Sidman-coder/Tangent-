// Round 7b FIX 2: the plan brief keeps what was said. The brief call lists the
// concrete details of the student's own words (dates, their role, what they're
// responsible for); code drops any they didn't say and adds, in plain words,
// each one the goal line, the approach and the steps all leave out. The dates
// are also read here, so one is kept even when the model listed nothing.
//
// Pure (plan-details.test.ts).

import { saidByStudent, topicWords } from "../ai/plan-guard";

export type Detail = { detail: string; kind: "date" | "role" | "responsibility" };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "(?:(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?,?\\s+)?";
const DATE = new RegExp(`\\b${DAY}${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?![a-z])|\\b(?:1[0-2]|0?[1-9])/(?:3[01]|[12]\\d|0?[1-9])\\b`, "gi");

/** Exact dates in a text ("Sat June 13", "5/30"), as written, each day once. */
export function statedDates(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of Array.from(text.matchAll(DATE))) {
    const key = dateKey(m[0]);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(m[0].trim());
  }
  return out;
}

/** "Sat June 13th", "13 June", "6/13" → "6-13". */
function dateKey(s: string): string | null {
  const slash = /(\d{1,2})\/(\d{1,2})/.exec(s);
  if (slash) return `${Number(slash[1])}-${Number(slash[2])}`;
  const month = new RegExp(MONTH, "i").exec(s.replace(/^(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?,?\s+/i, ""));
  const day = /\d{1,2}/.exec(s);
  if (!month || !day) return null;
  return `${MONTHS.indexOf(month[0].slice(0, 3).toLowerCase()) + 1}-${Number(day[0])}`;
}

const stem = (w: string) => (w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 4 && w.endsWith("ed") ? w.slice(0, -2) : w);

function mentioned(detail: string, text: string): boolean {
  const want = topicWords(detail).map(stem);
  const have = new Set(topicWords(text).map(stem));
  return want.length > 0 && want.every((w) => have.has(w));
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

const NOT_A_JOB = /\b(?:not|no|without|don'?t|never|stuff|things?|everything|scratch)\b/i;

/** Their own role ("I'm the maid of honor"), not somebody else's ("Ms. Park, the physics teacher"). */
function theirRole(role: string, own: string): boolean {
  const r = role.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return own
    .toLowerCase()
    .split(/[.!?;\n]+/)
    .some((line) => {
      const t = line.replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      const at = t.indexOf(r);
      if (!r || at < 0) return false;
      const before = t.slice(0, at).trim().split(" ").slice(-6).join(" ");
      // A reply that is just the role ("maid of honor") answers "what's your part in it?".
      return before === "" || /\b(?:im|i am|ill be|i will be|ive been|me as|as|being|my (?:role|part|job)(?: is)?|i was)\b/.test(before);
    });
}

/** The approach, with every concrete detail the plan left out added in plain words. */
export function keepDetails(input: { goal_line: string; approach: string; steps: readonly string[]; own: string; items: readonly Detail[] }): { approach: string } {
  const plan = [input.goal_line, input.approach, ...input.steps].join("\n");
  const planDates = new Set(statedDates(plan).map(dateKey));
  const dates = statedDates(input.own).filter((d) => !planDates.has(dateKey(d)));
  const said = input.items.filter((i) => i.detail.trim() && i.kind !== "date" && saidByStudent(i.detail, input.own) && (i.kind !== "role" || theirRole(i.detail, input.own)));
  const missing = said.filter((i, n) => !mentioned(i.detail, plan) && said.findIndex((x) => x.detail.toLowerCase() === i.detail.toLowerCase()) === n);
  const kept = [...dates, ...missing.filter((i) => i.kind === "role").map((i) => i.detail.trim())];
  // Round 7b FIX 5: only someone with a role is in charge of things; "ordering stuff"
  // or "not the budget" isn't something to hand over to a later round.
  const hasRole = said.some((i) => i.kind === "role");
  const later = hasRole ? missing.filter((i) => i.kind === "responsibility" && !NOT_A_JOB.test(i.detail)).map((i) => i.detail.trim()) : [];
  const lines = [
    kept.length ? `Kept from what you said: ${list(kept)}.` : "",
    later.length ? `Coming in later rounds: ${list(later)}.` : "",
  ].filter(Boolean);
  return { approach: [input.approach.trim(), ...lines].filter(Boolean).join(" ") };
}
