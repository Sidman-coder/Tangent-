// Decides how a voice/chat command is handled before any model is called.
//
//   No AI    — commands whose meaning is fixed by their wording:
//              "mark X done", "reopen X", "delete X on friday",
//              "move X to monday at 4pm", "what's due this week",
//              "dentist tomorrow at 3pm". Parsed here, run against the store
//              by lib/voice-handler.ts.
//   FAST     — everything else that fits one structured reply: fuzzy dates,
//              extraction, short commands (voiceCommand).
//   SMART    — plans, the multi-step Gmail/Canvas agent, and FAST replies
//              that came back unusable ("smart-escalation").
//
// The parsers are deliberately strict: anything they aren't sure of returns
// null and goes to the model. A parse that matches but can't be carried out
// (no task by that name, two tasks match) falls back to the model with route
// "fast-path-miss" rather than guessing.

import { addDaysYMD, getUserToday, resolveRelativeDate, singleRelativeDay, weekRange, currentInstant } from "@/lib/time";
import { isPlanningRequest } from "@/lib/pipeline/planning-intent";
import { isDatedExam } from "@/lib/exam-title";
import { clockMinutes, statedClocks } from "@/lib/clock";

export type FastRoute =
  | { op: "complete"; title: string }
  | { op: "uncomplete"; title: string }
  | { op: "delete"; title: string; date: string; time?: string }
  | { op: "reschedule"; title: string; fromDate?: string; date?: string; time?: string }
  | { op: "due"; range: "today" | "tomorrow" | "week"; start: string; end: string }
  | { op: "add"; title: string; date: string; time: string };

/** ai_usage.route values. Fast paths record `fast:<op>` with model "none". */
export const ROUTES = {
  fastMiss: "fast-path-miss",
  fast: "fast",
  smart: "smart",
  escalation: "smart-escalation",
} as const;

// ─── Dates and times ────────────────────────────────────────────────────────

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const TIME_RE = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?=\s|$|[.,!?])|\b([01]?\d|2[0-3]):([0-5]\d)\b|\b(noon|midnight)\b/i;
const ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const SLASH_RE = /\b(\d{1,2})\/(\d{1,2})\b/;
const MONTH_DAY_RE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i;
const RELATIVE_RE = /\b(day after tomorrow|tomorrow|tmrw|tmr|today|tonight|this (?:morning|afternoon|evening)|in \d{1,3} days?|(?:next|this|on|coming)\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi;

/** "3pm", "3:30 pm", "15:30", "4:30" (afternoon, lib/clock.ts), "noon" → "HH:MM".
 *  A bare "at 3" is ambiguous → null. */
export function parseTime(text: string): string | null {
  const m = text.match(TIME_RE);
  if (!m) return null;
  if (m[6]) return m[6].toLowerCase() === "noon" ? "12:00" : "00:00";
  if (m[4]) return statedClocks(text).find((c) => !c.end)?.start ?? `${m[4].padStart(2, "0")}:${m[5]}`;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 1 || h > 12 || min > 59) return null;
  const pm = m[3].toLowerCase().startsWith("p");
  if (pm && h !== 12) h += 12;
  if (!pm && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function validYMD(y: number, mo: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, mo, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** A month/day with no year means the next one on or after today. */
function upcoming(today: string, mo: number, d: number): string | null {
  const year = Number(today.slice(0, 4));
  const thisYear = validYMD(year, mo, d);
  if (!thisYear) return null;
  return thisYear >= today ? thisYear : validYMD(year + 1, mo, d);
}

/** The one day a phrase names: an ISO date, "10/3", "Oct 3rd", or one
 *  relative day ("tomorrow", "friday"). Null when it names none or several. */
export function parseDay(text: string, tz: string, at: Date = currentInstant()): string | null {
  const today = getUserToday(tz, at);
  const explicit = [ISO_RE, SLASH_RE, MONTH_DAY_RE].filter((re) => re.test(text)).length;
  const relative = (text.match(RELATIVE_RE) ?? []).length;
  if (explicit + relative !== 1) return null;
  const iso = text.match(ISO_RE);
  if (iso) return validYMD(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const slash = text.match(SLASH_RE);
  if (slash) return upcoming(today, Number(slash[1]) - 1, Number(slash[2]));
  const md = text.match(MONTH_DAY_RE);
  if (md) return upcoming(today, MONTHS.indexOf(md[1].toLowerCase().slice(0, 3)), Number(md[2]));
  return singleRelativeDay(text, tz, at) ?? resolveRelativeDate(text, tz, at);
}

/** Removes date and time words, then dangling connectors, from a phrase. */
function stripWhen(text: string): string {
  let s = text
    .replace(new RegExp(TIME_RE.source, "gi"), " ")
    .replace(new RegExp(ISO_RE.source, "g"), " ")
    .replace(new RegExp(SLASH_RE.source, "g"), " ")
    .replace(new RegExp(MONTH_DAY_RE.source, "gi"), " ")
    .replace(RELATIVE_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  const CONNECTOR = /^(?:at|on|for|by|this|next|the|from|to|,)(?:\s+|$)|\s+(?:at|on|for|by|this|next|the|from|to|,)$/i;
  while (CONNECTOR.test(s)) s = s.replace(CONNECTOR, "").trim();
  return s;
}

/** A tail that is only a day and/or a time ("friday at 4pm", "4pm", "10/3"). */
function parseWhen(tail: string, tz: string, at: Date): { date?: string; time?: string } | null {
  if (/\b(calendar|every|each|daily|weekly)\b/i.test(tail)) return null;
  const time = parseTime(tail) ?? undefined;
  const date = parseDay(tail, tz, at) ?? undefined;
  if (!time && !date) return null;
  if (stripWhen(tail).length > 0) return null; // something besides a day/time
  return { date, time };
}

// ─── Titles ─────────────────────────────────────────────────────────────────

const PRONOUN = /^(it|that|this|them|those|these|everything|all|all (?:my )?tasks|the last one|last one|my tasks|tasks)$/i;

function cleanTitle(raw: string): string | null {
  const t = raw
    .replace(/^(?:my|the|a|an)\s+/i, "")
    .replace(/\s+(?:task|todo|to-do)$/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  if (t.length < 2 || t.length > 80 || PRONOUN.test(t)) return null;
  return t;
}

// ─── The router ─────────────────────────────────────────────────────────────

const COMPLETE_PATTERNS = [
  /^(?:please\s+)?(?:mark|set)\s+(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished)$/i,
  /^(?:please\s+)?(?:check|tick)\s+off\s+(.+)$/i,
  /^(?:i\s+|i'm\s+|im\s+)?(?:just\s+)?(?:finished|completed|done with)\s+(.+?)(?:\s+(?:today|just now|now))?$/i,
  /^(.+?)\s+is\s+(?:done|finished|complete)$/i,
];
const UNCOMPLETE_PATTERNS = [
  /^(?:please\s+)?(?:mark|set)\s+(.+?)\s+(?:as\s+)?(?:not done|undone|incomplete|not finished|not complete)$/i,
  /^(?:please\s+)?(?:uncheck|unmark|reopen)\s+(.+)$/i,
];
const DUE_RE = /^(?:what(?:'s|’s| is)|whats|what do i have|what have i got|anything)\s+due\s+(today|tonight|tomorrow|this week)$/i;
const DELETE_RE = /^(?:please\s+)?(?:delete|remove|cancel)\s+(.+?)\s+(?:on|at|for|from)\s+(.+)$/i;
const RESCHEDULE_RE = /^(?:please\s+)?(?:move|reschedule|push|shift)\s+(.+?)\s+to\s+(.+)$/i;
const ADD_VERB = /^(?:please\s+)?(?:add|schedule|put|create|book|remind me to)\s+/i;

/** Words that make a task worth the model's notes, start action and resources
 *  (or that signal something other than one simple task). */
const NEEDS_AI = /\b(plan|study|studying|homework|exam|test|quiz|essay|project|practice|review|learn|prepare|prep|research|read|chapter|assignment|every|each|daily|weekly|monthly|recurring|calendar|and then)\b/i;

/** How to handle `text`: a no-AI fast route, or null for the model. */
export function routeCommand(text: string, tz: string, at: Date = currentInstant()): FastRoute | null {
  const s = text.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "");
  if (!s || s.length > 120 || /\n/.test(text)) return null;

  const due = s.replace(/\?+$/, "").match(DUE_RE);
  if (due) {
    const today = getUserToday(tz, at);
    const word = due[1].toLowerCase();
    if (word === "tomorrow") {
      const d = addDaysYMD(today, 1);
      return { op: "due", range: "tomorrow", start: d, end: d };
    }
    if (word === "this week") {
      // Overnight 2: weeks run Mon–Sun, so on a Sunday "this week" was just
      // today. Asked on a weekend, it means the week ahead.
      const end = weekRange(today).end;
      return { op: "due", range: "week", start: today, end: end < addDaysYMD(today, 2) ? addDaysYMD(today, 6) : end };
    }
    return { op: "due", range: "today", start: today, end: today };
  }
  if (s.includes("?")) return null;

  for (const re of UNCOMPLETE_PATTERNS) {
    const m = s.match(re);
    if (m) {
      const title = cleanTitle(m[1]);
      return title ? { op: "uncomplete", title } : null;
    }
  }
  for (const re of COMPLETE_PATTERNS) {
    const m = s.match(re);
    if (m) {
      const title = cleanTitle(m[1]);
      return title ? { op: "complete", title } : null;
    }
  }

  const del = s.match(DELETE_RE);
  if (del) {
    if (/^all\b/i.test(del[1])) return null;
    const when = parseWhen(del[2], tz, at);
    const title = cleanTitle(del[1]);
    if (!when?.date || !title) return null;
    return { op: "delete", title, date: when.date, time: when.time };
  }

  const move = s.match(RESCHEDULE_RE);
  if (move) {
    // "to thursday at 5": a bare 1–6 is after school, as in plan-text's
    // parseTimeLabel; 7–12 could be morning, so those go to the model.
    const when = parseWhen(move[2].replace(/\bat ([1-6])$/i, "at $1pm"), tz, at);
    if (!when) return null;
    // "move dentist from friday to monday"
    const from = move[1].match(/^(.+?)\s+from\s+(.+)$/i);
    const fromDate = from ? parseDay(from[2], tz, at) : null;
    if (from && (!fromDate || stripWhen(from[2]).length > 0)) return null;
    const title = cleanTitle(from ? from[1] : move[1]);
    if (!title) return null;
    return { op: "reschedule", title, fromDate: fromDate ?? undefined, date: when.date, time: when.time };
  }

  // One simple task with a clear time: "dentist tomorrow at 3pm", "add call mom at 7pm".
  if (NEEDS_AI.test(s) || /,|;|\band\b/i.test(s)) return null;
  if ((s.match(new RegExp(TIME_RE.source, "gi")) ?? []).length !== 1) return null;
  const time = parseTime(s);
  if (!time) return null;
  const hasDayWords = (s.match(RELATIVE_RE) ?? []).length > 0 || ISO_RE.test(s) || SLASH_RE.test(s) || MONTH_DAY_RE.test(s);
  const date = hasDayWords ? parseDay(s, tz, at) : getUserToday(tz, at);
  if (!date) return null;
  const title = cleanTitle(stripWhen(s.replace(ADD_VERB, "")));
  if (!title || title.split(" ").length > 8) return null;
  if (/^(?:delete|remove|cancel|move|reschedule|push|shift|mark|what|show|list|clear)\b/i.test(title)) return null;
  return { op: "add", title: title.charAt(0).toUpperCase() + title.slice(1), date, time };
}

// ─── Matching a spoken title to a task ──────────────────────────────────────

type Matchable = { id: string; title: string; date: string; time: string; completed: boolean };

function norm(s: string): string {
  return s.toLowerCase().replace(/\s*\(\d{1,2}:\d{2}\)$/, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

/** The one task a spoken title refers to, or null when none or several do.
 *  Exact titles beat partial ones; `prefer` narrows ties (e.g. to incomplete
 *  tasks for "done"); a tie across recurring copies resolves to today's. */
export function matchTask<T extends Matchable>(
  tasks: T[],
  spoken: string,
  opts: { prefer?: (t: T) => boolean; date?: string; time?: string; today?: string } = {}
): T | null {
  const n = norm(spoken);
  if (n.length < 2) return null;
  let pool = tasks;
  if (opts.date) pool = pool.filter((t) => t.date === opts.date);
  if (opts.time) pool = pool.filter((t) => t.time === opts.time);
  const exact = pool.filter((t) => norm(t.title) === n);
  const partial = pool.filter((t) => {
    const title = norm(t.title);
    return title.length >= 3 && (title.includes(n) || (n.length >= 3 && n.includes(title)));
  });
  for (const set of [exact, partial]) {
    if (set.length === 0) continue;
    const preferred = opts.prefer ? set.filter(opts.prefer) : set;
    const pick = preferred.length > 0 ? preferred : set;
    if (pick.length === 1) return pick[0];
    const todays = opts.today ? pick.filter((t) => t.date === opts.today) : [];
    if (todays.length === 1) return todays[0];
    return null; // ambiguous
  }
  return null;
}

// ─── Quick capture ──────────────────────────────────────────────────────────
// The capture mic and Cmd-K save a plain to-do without waiting on a model:
// the words become the task, the spacing brain (lib/spacing.ts) picks the
// when, and the AI polishes it a moment later (/api/questions). Anything
// that might be a command, a question, a plan or several things at once
// returns null and goes through the full pipeline instead.

export type QuickCapture = { title: string; date?: string; time?: string; /** Set when they gave a range ("4:30 to 6:30"). */ durationMin?: number; deadline?: string };

const NOT_A_TODO =
  /^(?:what|when|where|why|how|who|which|is|are|do|does|did|can|could|should|show|list|find|tell|summari[sz]e|delete|remove|cancel|clear|wipe|move|reschedule|push|shift|mark|check off|uncheck|reopen|complete|finish(?:ed)?|done|undo|plan|make (?:me )?a plan|create a plan|help me|give me)\b/i;
const MULTI_OR_PLAN =
  /\b(plan|schedule for|every|each|daily|weekly|monthly|recurring|routine|and then|calendar|week of|for the next|(?:mon|tues|wednes|thurs|fri|satur|sun)days|weekdays|weekends)\b|[,;]|\n/i;
const CAPTURE_LEAD =
  /^(?:please\s+)?(?:add|schedule|put|create|book|remind me to|remember to|i need to|i have to|i gotta|i should|need to|have to|gotta|don'?t forget to|todo:?|to do:?)\s+/i;
const DUE_CLAUSE = /\s+(?:due|by|before)\s+(.+)$/i;

/** Overnight 2 (L4, L5): "due Thu", "Fri 3pm" are days. "Sat" and "Sun" are
 *  left alone: "SAT practice" is the exam far more often than Saturday. */
const WEEKDAY_ABBR: Record<string, string> = { mon: "monday", tue: "tuesday", tues: "tuesday", wed: "wednesday", weds: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", fri: "friday" };
/** Overnight 2 (live L4c): "guitar Sat 10am" kept "Sat" in the title with no
 *  day. "Sat"/"Sun" count as days only when not all caps ("SAT" is the exam)
 *  and either a time follows or "due/on/by/this/next" comes before. */
const WEEKEND_ABBR =
  /\b(?:((?:due|on|by|this|next)\s+)(sat|sun)\b\.?|(sat|sun)\b\.?(?=\s+(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?\b))/gi;
const WEEKEND_FULL: Record<string, string> = { sat: "saturday", sun: "sunday" };

export function expandWeekdays(text: string): string {
  return text
    .replace(/\b(mon|tues?|weds?|thu|thurs?|fri)\b\.?/gi, (m, w: string) => WEEKDAY_ABBR[w.toLowerCase()] ?? m)
    .replace(WEEKEND_ABBR, (m, lead: string | undefined, w1: string | undefined, w2: string | undefined) => {
      const word = w1 ?? w2 ?? "";
      if (word === word.toUpperCase()) return m; // "SAT", "SUN"
      return `${lead ?? ""}${WEEKEND_FULL[word.toLowerCase()]}`;
    });
}

/** "Thursday Dec 17" when Dec 17 is a Thursday: the weekday only confirms
 *  the date, so it goes (L5 kept "Thu" in the title). */
function dropMatchingWeekday(s: string, tz: string, at: Date): string {
  const wd = s.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b,?\s*/i);
  if (!wd) return s;
  const rest = s.replace(wd[0], "").trim();
  const date = [ISO_RE, SLASH_RE, MONTH_DAY_RE].some((re) => re.test(rest)) ? parseDay(rest, tz, at) : null;
  if (!date) return s;
  const name = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }).toLowerCase();
  return name === wd[1].toLowerCase() ? rest : s;
}

export { isDatedExam };

export function quickCapture(text: string, tz: string, at: Date = currentInstant()): QuickCapture | null {
  const s = dropMatchingWeekday(expandWeekdays(text.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "")), tz, at);
  if (!s || s.length > 120 || s.includes("?")) return null;
  if (NOT_A_TODO.test(s) || MULTI_OR_PLAN.test(s)) return null;
  if (isPlanningRequest(s)) return null;
  // Fixed-wording commands keep their own no-AI routes.
  const routed = routeCommand(s, tz, at);
  if (routed && routed.op !== "add") return null;

  let body = s.replace(CAPTURE_LEAD, "");
  let deadline: string | undefined;
  const due = body.match(DUE_CLAUSE);
  if (due) {
    const d = parseDay(due[1], tz, at);
    if (d && stripWhen(due[1]).length === 0) {
      deadline = d;
      body = body.slice(0, due.index).trim();
    }
  }

  // One time, or one range ("robotics 4:30 to 6:30"), read by lib/clock.ts.
  const clocks = statedClocks(body);
  if (clocks.length > 1) return null;
  const clock = clocks[0];
  if (clock) body = `${body.slice(0, clock.index)} ${body.slice(clock.index + clock.length)}`.replace(/\s+/g, " ").trim();
  if (new RegExp(TIME_RE.source, "i").test(body)) return null;
  const time = clock?.start;
  const durationMin = clockMinutes(clock ?? null) ?? undefined;
  const dayHits =
    (body.match(RELATIVE_RE) ?? []).length + [ISO_RE, SLASH_RE, MONTH_DAY_RE].filter((re) => re.test(body)).length;
  if (dayHits > 1) return null;
  const date = dayHits === 1 ? parseDay(body, tz, at) ?? undefined : undefined;
  if (dayHits === 1 && !date) return null;

  const title = cleanTitle(stripWhen(body));
  if (!title || title.split(" ").length > 12) return null;
  // Review 2026-11-28: "study for chem test on thursday" was saved for
  // Thursday at 7 PM, after the test. The day is the test's, so it becomes
  // the deadline and the studying is placed before it.
  if (date && !time && !deadline && PREP_FOR_EXAM.test(title)) {
    return { title: title.charAt(0).toUpperCase() + title.slice(1), deadline: date };
  }
  return { title: title.charAt(0).toUpperCase() + title.slice(1), date, time, ...(durationMin ? { durationMin } : {}), deadline };
}

/** Getting ready for an exam: "study for chem test", "review for the AP Bio
 *  exam", "prep for SAT". Its day is the exam's, not a day to study on. */
// Bug bash K7: any "study for X" ("study for chem on thursday", "prep for the
// spanish oral"), not only when X says test or exam.
const PREP_FOR_EXAM = /^(?:study|studying|prep|prepare|review|revise|cram|practice|get ready)\b.*\b(?:for|before)\s+\S/i;

// ─── Several dated things in one line (overnight C09) ───────────────────────
// "AP Chem unit exam Friday, Precalc quiz Tuesday" is two to-dos. Split on
// commas, semicolons, new lines and "and", and only accept the split when
// every piece is a plain dated to-do on its own. Anything else (a plan, a
// question, a piece with no day) returns null and goes through the full
// pipeline, so nothing typed is guessed at or dropped.

export const MAX_CAPTURE_ITEMS = 6;

// Overnight 2 (L4, eval calc-and-essay): "due Monday" counts as a day, and a
// comma list may hold an undated to-do ("math hw due Thu, dentist Fri 3pm,
// start reading Gatsby") as long as one piece has a day. "and" still splits
// only when every side has its own day, so "study chem and bio friday" stays
// one thing.
const dated = (q: QuickCapture) => !!(q.date || q.deadline);

export function splitCaptureItems(text: string, tz: string, at: Date = currentInstant()): QuickCapture[] | null {
  const s = text.trim().replace(/[ \t]+/g, " ").replace(/[.!]+$/, "");
  if (!s || s.length > 300 || s.includes("?")) return null;
  const body = s.replace(CAPTURE_LEAD, "");
  const clauses = body
    .split(/\s*[,;\n]\s*/)
    .map((p) => p.trim().replace(/^and\s+/i, ""))
    .filter(Boolean);
  const items: QuickCapture[] = [];
  for (const clause of clauses) {
    const halves = clause.split(/\s+and\s+/i).map((p) => p.trim()).filter(Boolean);
    const split = halves.length > 1 ? halves.map((h) => quickCapture(h, tz, at)) : null;
    if (split && split.every((q) => q && dated(q))) {
      items.push(...(split as QuickCapture[]));
      continue;
    }
    const one = quickCapture(clause, tz, at);
    if (!one) return null;
    items.push(one);
  }
  if (items.length < 2 || items.length > MAX_CAPTURE_ITEMS) return null;
  // Most pieces carry a day, so it reads as a list of to-dos, not one
  // thought with commas ("AP Chem exam Friday, Precalc quiz" stays with the model).
  if (items.filter(dated).length * 2 <= items.length) return null;
  return items;
}
