// Bug bash K19: "move it to Thursday" in a re-plan was ignored. Plan dates are
// set in code (spacing, then the placement check), never by the model, so a
// step the student asks to move has to be moved here. Pure, so the planner
// (lib/voice-handler.ts) and a change to a saved plan (understand.ts) share it.

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_ALT = "sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?";
const MOVE = new RegExp(
  String.raw`\b(?:move|put|switch|shift|push|bump|reschedule|change|do)\s+(.{1,60}?)\s+(?:to|on|for|until|till)\s+(?:(this|next|on)\s+)?(${DAY_ALT})\b`,
  "gi"
);

export type DayMove = { what: string; weekday: number };

/** Each "move <step> to <weekday>" in the text, in order. */
export function parseDayMoves(text: string): DayMove[] {
  const out: DayMove[] = [];
  for (const m of Array.from(text.matchAll(MOVE))) {
    const weekday = DAY_NAMES.findIndex((d) => d.startsWith(m[3].toLowerCase().slice(0, 3)));
    if (weekday >= 0) out.push({ what: m[1].trim(), weekday });
  }
  return out;
}

/** The next date on that weekday from today on (today counts). */
export function dayMoveDate(weekday: number, today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const now = new Date(Date.UTC(y, m - 1, d));
  now.setUTCDate(now.getUTCDate() + ((weekday - now.getUTCDay() + 7) % 7));
  return now.toISOString().slice(0, 10);
}

const STOP = new Set(["the", "a", "an", "my", "your", "it", "that", "this", "one", "step", "session", "task", "to", "of", "for", "and", "on", "in", "all", "please", "can", "you", "me", "i", "plan"]);
const stem = (w: string) => w.replace(/(?:ing|ed|es|s)$/, "");
function words(s: string): Set<string> {
  return new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem));
}

/** The one step a phrase names, by shared words; null when none or a tie. */
function bestByWords<T extends { title: string }>(phrase: string, steps: readonly T[]): T | null {
  const want = words(phrase);
  if (want.size === 0) return null;
  const scored = steps.map((s) => ({ s, n: Array.from(words(s.title)).filter((w) => want.has(w)).length }));
  const top = Math.max(0, ...scored.map((x) => x.n));
  const hits = scored.filter((x) => x.n === top && top > 0);
  return hits.length === 1 ? hits[0].s : null;
}

/** The step a move means. Its own words first; "it"/"that" is the step the
 *  latest earlier message names; a plan with one step is that step. Null when
 *  it can't be told, so nothing is moved on a guess. */
export function pickStep<T extends { title: string }>(what: string, steps: readonly T[], history: readonly string[] = []): T | null {
  const named = bestByWords(what, steps);
  if (named) return named;
  if (words(what).size > 0) return null;
  for (const msg of Array.from(history).reverse()) {
    const hit = bestByWords(msg, steps);
    if (hit) return hit;
  }
  return steps.length === 1 ? steps[0] : null;
}

export type ResolvedMove<T> = { step: T; date: string };

/** The moves a request asks for, resolved to steps and dates. `unresolved`
 *  counts the ones that name no single step, so the reply can say so. */
export function resolveDayMoves<T extends { title: string }>(
  text: string,
  steps: readonly T[],
  today: string,
  history: readonly string[] = []
): { moves: ResolvedMove<T>[]; unresolved: DayMove[] } {
  const moves: ResolvedMove<T>[] = [];
  const unresolved: DayMove[] = [];
  for (const m of parseDayMoves(text)) {
    const step = pickStep(m.what, steps, history);
    if (step) moves.push({ step, date: dayMoveDate(m.weekday, today) });
    else unresolved.push(m);
  }
  return { moves, unresolved };
}

export function dayName(weekday: number): string {
  return DAY_NAMES[weekday][0].toUpperCase() + DAY_NAMES[weekday].slice(1);
}
