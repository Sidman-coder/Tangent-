// Layer 5 of the context engine (docs/tangent/CONTEXT-ENGINE.md): choosing
// what the AI sees about the student. Pure, so it is tested without a
// database; lib/ai/student-context.ts reads the data and calls these.
//
// Facts are ranked by relevance to what the call is for (0.5), how sure
// Tangent is (0.3) and how recent (0.2). The top 10–15 go in. The pack is
// then fitted to a token budget, dropping the least important sections first,
// so a student with a long history never crowds out today's calendar.

import type { FactCategory, FactSource } from "./facts";

export const CONTEXT_PURPOSES = ["plan", "extend", "chat", "path", "grill", "brief", "voice"] as const;
export type ContextPurpose = (typeof CONTEXT_PURPOSES)[number];

export type RankableFact = {
  id: string;
  text: string;
  factCategory?: FactCategory;
  factSource?: FactSource;
  confidence?: number;
  /** ISO; the newer of when it was said and last confirmed. */
  timestamp: string;
  lastConfirmedAt?: string | null;
  projectId?: string | null;
  unconfirmed?: boolean;
};

export type RankedFact = RankableFact & { score: number };

export const MIN_FACTS = 10;
export const MAX_FACTS = 15;

/** Which kinds of fact matter most for each kind of call (0–1). */
const CATEGORY_WEIGHT: Record<ContextPurpose, Partial<Record<FactCategory, number>>> = {
  plan: { goals: 1, schedule: 1, how_you_work: 1, whats_hard: 0.9, push_style: 0.7, classes_activities: 0.8, future: 0.5, identity: 0.4 },
  extend: { how_you_work: 1, whats_hard: 1, schedule: 0.9, goals: 0.8, push_style: 0.7, classes_activities: 0.6, future: 0.4, identity: 0.3 },
  chat: { goals: 0.8, push_style: 1, whats_hard: 0.9, how_you_work: 0.8, identity: 0.7, schedule: 0.6, classes_activities: 0.6, future: 0.6 },
  path: { future: 1, goals: 1, classes_activities: 0.9, identity: 0.7, whats_hard: 0.6, how_you_work: 0.5, schedule: 0.4, push_style: 0.4 },
  grill: { goals: 1, schedule: 0.9, how_you_work: 0.9, classes_activities: 0.8, whats_hard: 0.7, future: 0.6, push_style: 0.5, identity: 0.5 },
  brief: { schedule: 1, push_style: 1, how_you_work: 0.9, goals: 0.8, whats_hard: 0.8, classes_activities: 0.6, future: 0.4, identity: 0.4 },
  voice: { schedule: 1, how_you_work: 0.9, goals: 0.8, push_style: 0.8, whats_hard: 0.7, classes_activities: 0.7, future: 0.4, identity: 0.4 },
};

const STOP = new Set(
  "a an and are as at be but by can do for from get had has have i if in into is it its my of on or so that the their them they this to up was we what when with you your".split(" "),
);

export function words(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (w.length < 3 || STOP.has(w)) continue;
    out.add(w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
  }
  return out;
}

/** 0–1: how much this fact matters for this call. */
export function relevance(fact: RankableFact, purpose: ContextPurpose, query: Set<string>, projectId: string | null): number {
  // Facts about this project always matter (another project's are filtered
  // out in rankFacts, Round 6).
  if (fact.projectId && projectId && fact.projectId === projectId) return 1;
  const category = fact.factCategory ? CATEGORY_WEIGHT[purpose][fact.factCategory] ?? 0.5 : 0.5;
  let overlap = 0;
  if (query.size) {
    const fw = words(fact.text);
    let hits = 0;
    fw.forEach((w) => {
      if (query.has(w)) hits++;
    });
    overlap = Math.min(1, hits / 2);
  }
  const base = query.size ? 0.55 * category + 0.45 * overlap : category;
  return fact.projectId && fact.projectId !== projectId ? base * 0.5 : base;
}

/** 0–1, halving about every two months. */
export function recency(fact: RankableFact, now: Date): number {
  const t = Math.max(Date.parse(fact.timestamp) || 0, fact.lastConfirmedAt ? Date.parse(fact.lastConfirmedAt) || 0 : 0);
  if (!t) return 0.3;
  const days = Math.max(0, (now.getTime() - t) / 86_400_000);
  return Math.pow(0.5, days / 60);
}

/** Words that tie a fact to a moment: "a final next week", "the tournament
 *  on Saturday", "due this week". */
const TIME_BOUND = /\b(?:next|this|coming)\s+(?:week|weekend|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(?:tomorrow|tonight|today|upcoming|soon|on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;

/** Days a time-bound fact stays usable: "next week" is past after about two. */
export const TIME_BOUND_DAYS = 10;

/** Review 2026-11-28: "Taking Super Chem class with a final next week" (said
 *  in October) still drove a plan in late November ("before next week's Super
 *  Chem final"). A fact tied to a moment expires once that moment has passed;
 *  lasting facts ("starts early rather than waiting") never do. */
export function isExpiredFact(fact: Pick<RankableFact, "text" | "timestamp" | "lastConfirmedAt">, now: Date): boolean {
  const t = Math.max(Date.parse(fact.timestamp) || 0, fact.lastConfirmedAt ? Date.parse(fact.lastConfirmedAt) || 0 : 0);
  if (!t) return false;
  // Bug bash K11: "SAT is on November 21" stayed in every plan after the 21st.
  const dates = factDates(fact.text, new Date(t));
  if (dates.length) return dates.every((d) => d < now.toISOString().slice(0, 10));
  if (!TIME_BOUND.test(fact.text)) return false;
  return (now.getTime() - t) / 86_400_000 > TIME_BOUND_DAYS;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_DAY = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi;
const SLASH_DATE = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])(?!\s*(?:hours?|hrs?|cups?|of)\b)/g;

/** The calendar dates a fact names (YYYY-MM-DD), each in the first year that
 *  puts it no more than two months before the day it was said. */
export function factDates(text: string, said: Date): string[] {
  const out: string[] = [];
  const add = (m: number, d: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return;
    let y = said.getUTCFullYear();
    if (Date.UTC(y, m - 1, d) < said.getTime() - 60 * 86_400_000) y += 1;
    out.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  };
  for (const x of Array.from(text.matchAll(MONTH_DAY))) add(MONTHS.indexOf(x[1].slice(0, 3).toLowerCase()) + 1, Number(x[2]));
  for (const x of Array.from(text.matchAll(SLASH_DATE))) add(Number(x[1]), Number(x[2]));
  return out;
}

function confidenceOf(f: RankableFact): number {
  if (typeof f.confidence === "number" && Number.isFinite(f.confidence)) return Math.max(0, Math.min(1, f.confidence));
  if (f.unconfirmed || f.factSource === "guessed") return 0.4;
  return f.factSource === "seen" ? 0.7 : 0.8;
}

/**
 * The facts to show the AI, best first: at most MAX_FACTS, and at least
 * MIN_FACTS when the student has that many. A fact that scores very low is
 * left out once the minimum is met.
 */
export function rankFacts(
  facts: RankableFact[],
  opts: { purpose: ContextPurpose; query?: string; projectId?: string | null; now?: Date; limit?: number },
): RankedFact[] {
  const now = opts.now ?? new Date();
  const query = words(opts.query ?? "");
  const projectId = opts.projectId ?? null;
  const limit = Math.max(1, Math.min(MAX_FACTS, opts.limit ?? MAX_FACTS));
  const scored = dedupeNear(
    facts
      .filter((f) => f.text.trim())
      .filter((f) => !isExpiredFact(f, now))
      // Round 6: a fact tied to a project is for that project only. The chess
      // plan never hears the Python round's "More practice".
      .filter((f) => !f.projectId || f.projectId === projectId),
  )
    .map((f) => ({ ...f, score: 0.5 * relevance(f, opts.purpose, query, projectId) + 0.3 * confidenceOf(f) + 0.2 * recency(f, now) }))
    .sort((a, b) => b.score - a.score || b.timestamp.localeCompare(a.timestamp));
  const out: RankedFact[] = [];
  for (const f of scored) {
    if (out.length >= limit) break;
    if (out.length >= MIN_FACTS && f.score < 0.35) break;
    out.push(f);
  }
  return out;
}

/** Words that don't change what a fact says ("You can focus for about…"). */
const FILLER = new Set(Array.from(STOP).concat(["about", "around", "usually", "really", "just", "only", "pretty"]));

function factTokens(text: string): { words: Set<string>; numbers: string } {
  const all = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const nums = all.filter((w) => /^\d+$/.test(w)).sort().join(",");
  const out = new Set<string>();
  for (const w of all) {
    if (FILLER.has(w)) continue;
    out.add(w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
  }
  return { words: out, numbers: nums };
}

/** Round 6: two facts that say the same thing in different words ("You can
 *  focus for about 45 minutes" / "You focus for about 45 minutes at a time").
 *  Most of the shorter one's words are in the other, and the numbers match. */
export function nearDuplicate(a: string, b: string): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const x = factTokens(a);
  const y = factTokens(b);
  if (x.numbers !== y.numbers) return false;
  const [small, big] = x.words.size <= y.words.size ? [x.words, y.words] : [y.words, x.words];
  if (small.size < 3) return false;
  let shared = 0;
  small.forEach((w) => {
    if (big.has(w)) shared++;
  });
  return shared / small.size >= 0.75;
}

function newest(f: RankableFact): number {
  return Math.max(Date.parse(f.timestamp) || 0, f.lastConfirmedAt ? Date.parse(f.lastConfirmedAt) || 0 : 0);
}

/** One of each near-duplicate group, the newer one kept. Only the pack is
 *  deduped; the stored rows are untouched. */
export function dedupeNear<T extends RankableFact>(facts: T[]): T[] {
  const kept: T[] = [];
  for (const f of facts) {
    const i = kept.findIndex((k) => nearDuplicate(k.text, f.text));
    if (i < 0) kept.push(f);
    else if (newest(f) > newest(kept[i])) kept[i] = f;
  }
  return kept;
}

/** One prompt line per fact; guesses are never stated as true. */
export function factLine(f: RankableFact): string {
  const guess = f.unconfirmed || f.factSource === "guessed";
  // Review 2026-11-28: the day it was said, so "next week" or "on Saturday"
  // is read from then, not from today.
  const said = (f.lastConfirmedAt && f.lastConfirmedAt > f.timestamp ? f.lastConfirmedAt : f.timestamp).slice(0, 10);
  const when = /^\d{4}-\d{2}-\d{2}$/.test(said) ? ` (said ${said})` : "";
  return `- ${f.text.trim()}${when}${guess ? " (Tangent's guess, not confirmed: don't rely on it)" : ""}`;
}

/** Longest task title the pack carries. A title can be a whole pasted
 *  paragraph; the model needs the gist, not the paragraph (data minimization). */
export const MAX_TITLE_CHARS = 90;

/** One line, cut at a word break with an ellipsis when it is too long. */
export function clipTitle(title: string, max: number = MAX_TITLE_CHARS): string {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** The school deadlines worth listing on their own: everything in `due` that the
 *  "open this week" list does not already show, so one assignment is never
 *  stated twice in the same prompt. */
export function dueNotInWeek<T extends { id: string }>(due: readonly T[], week: readonly { id: string }[]): T[] {
  const shown = new Set(week.map((t) => t.id));
  return due.filter((t) => !shown.has(t.id));
}

/** Rough tokens: about four characters each. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export type PackSection = {
  key: string;
  text: string;
  /** Higher stays longer. Sections at or above KEEP are never dropped. */
  priority: number;
};

export const KEEP = 100;

/** Default budget for the student picture, in tokens. */
export const DEFAULT_BUDGET = 2500;

/** Round 6: "[perf] pack plan: 1840 tok, kept [today, facts, …], dropped [summary]".
 *  Section keys only, so no student text reaches the log. */
export function packLogLine(purpose: ContextPurpose, tokens: number, keys: readonly string[], dropped: readonly string[]): string {
  const kept = keys.filter((k) => !dropped.includes(k));
  return `[perf] pack ${purpose}: ${tokens} tok, kept [${kept.join(", ")}], dropped [${dropped.join(", ")}]`;
}

/**
 * Keeps sections in their order and drops the lowest-priority ones until the
 * whole fits the budget. Sections marked KEEP are cut short instead of dropped.
 */
export function fitBudget(sections: PackSection[], budget: number = DEFAULT_BUDGET): { text: string; tokens: number; dropped: string[] } {
  const live = sections.filter((s) => s.text.trim());
  const join = (list: PackSection[]) => list.map((s) => s.text.trim()).join("\n\n");
  const dropped: string[] = [];
  let kept = live.slice();
  const byPriority = live.filter((s) => s.priority < KEEP).sort((a, b) => a.priority - b.priority);
  for (const s of byPriority) {
    if (estimateTokens(join(kept)) <= budget) break;
    kept = kept.filter((k) => k !== s);
    dropped.push(s.key);
  }
  let text = join(kept);
  if (estimateTokens(text) > budget) {
    const chars = budget * 4;
    text = `${text.slice(0, Math.max(0, chars - 2)).replace(/\s+\S*$/, "")}\n…`;
  }
  return { text, tokens: estimateTokens(text), dropped };
}
