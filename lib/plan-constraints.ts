// Round 6 (item 2): the hard facts in a request, read in code. Busy times the
// student typed ("I work at the bakery Wed 4-9pm and Sat-Sun 8am-2pm", "not
// tue 3:30-5 (debate)") and the deadline ("test Friday", "final is Thu Dec
// 17", "ready before Jan 5"). They go to the placer as structured blocks, so
// no step lands in them, whatever the model writes. Pure.
//
// Sims (2026-11-22): Priya's step landed in her bakery shift, Leo's after his
// Friday test, Maya's in debate and on the day of her final.

import { avoidWindows, type AvoidWindow } from "./avoid-times";
import { readRange, statedClocks } from "./clock";
import { addDaysYMD, weekdayOf } from "./time";
import { findMonthDates, upcomingYmd } from "./upcoming-date";

/** A typed busy time, with what it is ("bakery shifts", "debate"). */
export type BusyWindow = AvoidWindow & { label: string };
/** The last moment the plan is for: no step on or after `date` unless it is the event. */
export type Deadline = { date: string; label: string };

export type PlanConstraints = {
  /** Every block the placer must keep free: busy times plus a late cutoff. */
  avoid: AvoidWindow[];
  busy: BusyWindow[];
  deadline: Deadline | null;
  /** "nothing after 11pm": minutes since midnight, or null. */
  latestEnd: number | null;
  /** Round 7: weekdays taken without a time ("soccer Tue and Thu after school"). */
  busyDays: number[];
  /** Round 7: the weekdays they said work ("Mon/Wed/Fri works for me"); [] when unsaid. */
  days: number[];
  /** Round 7: the hours they said work ("only evenings"), or null when unsaid. */
  windows: { start: number; end: number }[] | null;
  /** Round 8 slip 2: "weekdays only", "only free on weekends": no step on any other day. */
  hardDays: number[];
  /** Round 8 slip 2: "not on weekends": no step on these days. */
  hardNever: number[];
  /** Round 8 slip 1: "after 4": no step before this on these weekdays. */
  after: { days: number[]; start: number }[];
};

const DAY_WORD = "(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:days?|nesdays?|sdays?|rsdays?|urdays?|days?)?";
const DAY_SEP = "\\s*(?:-|–|—|to|through|thru|\\/|,|&|and|or)\\s*";
const DAY_SPEC = `(?:weekends?|weekdays|every\\s*day|daily|${DAY_WORD}(?:${DAY_SEP}${DAY_WORD})*)`;
const TIME = "(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?";
const PAIR = new RegExp(
  `\\b(${DAY_SPEC})\\b\\.?,?\\s*(?:from\\s+|at\\s+|between\\s+)?${TIME}\\s*(?:-|–|—|to|until|till)\\s*${TIME}`,
  "gi"
);

// Words that say the time is taken (busy) or that it's time to use (free).
const CUE = /\b(?:not|no|never|avoid|except|busy|can'?t|cannot|don'?t|nothing|unavailable)\b/gi;
const ACTIVITY =
  /\b(?:i\s+(?:work|volunteer|babysit|coach|tutor|train|swim|play|have)|job|jobs|shifts?|practices?|rehearsals?|lessons?|games?|meets?|debate|soccer|basketball|football|volleyball|baseball|softball|tennis|hockey|lacrosse|wrestling|swimming|track|cross\s+country|band|orchestra|choir|robotics|church|tutoring|club|team|work(?!\s+on\b))\b/gi;
const USE =
  /\b(?:study|studying|review|reviewing|work\s+on|working\s+on|finish|write|writing|read|reading|session|sessions|schedule|put|plan|free|open|available|block)\b/gi;

const WEEKDAYS: [RegExp, number][] = [
  [/^sun/, 0],
  [/^mon/, 1],
  [/^tue/, 2],
  [/^wed/, 3],
  [/^thu/, 4],
  [/^fri/, 5],
  [/^sat/, 6],
];

function weekdayWord(word: string): number | null {
  const w = word.trim().toLowerCase();
  for (const [re, n] of WEEKDAYS) if (re.test(w)) return n;
  return null;
}

/** "Sat-Sun" → [6, 0], "Mon–Fri" → [1..5], "Tue and Thu" → [2, 4], "weekends" → [6, 0]. */
export function daysOf(spec: string): number[] {
  const s = spec.toLowerCase().trim();
  if (/^weekends?$/.test(s)) return [6, 0];
  if (s === "weekdays" || s === "weeknights") return [1, 2, 3, 4, 5];
  if (s === "school nights") return [0, 1, 2, 3, 4];
  if (/^(every\s*day|daily)$/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  const out: number[] = [];
  const parts = s.split(/(\s*(?:-|–|—|to|through|thru)\s*|\s*(?:\/|,|&|and|or)\s*)/);
  let rangeNext = false;
  for (const part of parts) {
    if (!part.trim()) continue;
    if (/^\s*(?:-|–|—|to|through|thru)\s*$/.test(part)) {
      rangeNext = true;
      continue;
    }
    if (/^\s*(?:\/|,|&|and|or)\s*$/.test(part)) {
      rangeNext = false;
      continue;
    }
    const day = weekdayWord(part);
    if (day === null) continue;
    if (rangeNext && out.length > 0) {
      for (let d = (out[out.length - 1] + 1) % 7, guard = 0; guard < 7; d = (d + 1) % 7, guard++) {
        out.push(d);
        if (d === day) break;
      }
    } else {
      out.push(day);
    }
    rangeNext = false;
  }
  return Array.from(new Set(out));
}

function toMin(h: string, m: string | undefined, ap: string | undefined): number {
  let hour = Number(h) % 24;
  const a = ap?.toLowerCase().replace(/\./g, "");
  if (a === "pm" && hour < 12) hour += 12;
  else if (a === "am" && hour === 12) hour = 0;
  // "3:30-5" from a student means the afternoon.
  else if (!a && hour >= 1 && hour < 8) hour += 12;
  return hour * 60 + Number(m ?? 0);
}

/** Both ends, read the way every other path reads a clock (lib/clock.ts). */
function rangeOf(m: RegExpMatchArray, sentence: string): [number, number] | null {
  const r = readRange(m[2], m[3], m[4], m[5], m[6], m[7], sentence);
  return r ? [r.start, r.end] : null;
}

const DAY_AFTER = new RegExp(`^\\s*(?:on\\s+|every\\s+|each\\s+)*(${DAY_SPEC})\\b(?!\\.?,?\\s*(?:from\\s+|at\\s+|between\\s+)?\\d)`, "i");
const DAY_BEFORE = new RegExp(`\\b${DAY_SPEC}\\.?,?\\s*$`, "i");
const BARE_DAYS = new RegExp(`\\b(${DAY_WORD})\\s+(?=${DAY_WORD}\\b)`, "gi");

/** The same sentence with the day before its hours, the order PAIR reads:
 *  "robotics 4:30-6:30 every tuesday" → "robotics tuesday 4:30-6:30", and
 *  "mon wed 5-7" → "mon, wed 5-7" (beta feedback, Dec 2026). */
export function dayFirst(sentence: string): string {
  let s = sentence.replace(BARE_DAYS, "$1, ");
  for (const c of statedClocks(s).filter((x) => x.end).reverse()) {
    const before = s.slice(0, c.index);
    const after = s.slice(c.index + c.length);
    const day = DAY_AFTER.exec(after);
    if (!day || DAY_BEFORE.test(before)) continue;
    const hours = s.slice(c.index, c.index + c.length).replace(/^(?:from|between|at)\s+/i, "").replace(/\sand\s/i, " to ");
    s = `${before}${day[1]} ${hours}${after.slice(day[0].length)}`;
  }
  return s;
}

function lastMatch(re: RegExp, s: string): { index: number; text: string } | null {
  let best: { index: number; text: string } | null = null;
  for (const m of Array.from(s.matchAll(re))) best = { index: m.index ?? 0, text: m[0] };
  return best;
}

function tidy(label: string): string {
  return label.replace(/\s+/g, " ").trim().toLowerCase();
}

/** What the block is, in a few words: "(debate)" → "debate", "I work at the bakery" → "bakery shifts". */
function labelFor(before: string, after: string): string {
  const paren = /^\s*\(([^)]{2,30})\)/.exec(after);
  if (paren) return tidy(paren[1]);
  const workAt = /\bi\s+work\s+(?:at|for)\s+(?:the\s+|a\s+|my\s+)?([a-z][a-z' ]{1,24}?)(?=\s+(?:on|every|from|$)|\s*$)/i.exec(before.trim());
  if (workAt) return tidy(`${workAt[1]} shifts`);
  const sport = /\b((?:[a-z]+\s+)?(?:practice|rehearsal|lessons?|club|team|games?|meets?))\b/i.exec(before);
  if (sport) {
    const words = sport[1].trim().split(/\s+/);
    const lead = words.length > 1 && /^(i|have|my|the|a|on|at|got|with)$/i.test(words[0]) ? words.slice(1) : words;
    return tidy(lead.join(" "));
  }
  const act = lastMatch(ACTIVITY, before);
  if (act) {
    const t = tidy(act.text);
    if (/^i\s+work$|^work$|^jobs?$|^shifts?$/.test(t)) return "work";
    if (!/^i\s/.test(t)) return t;
  }
  return "busy time";
}

/**
 * Busy times the student typed: a cue ("not", "busy", "can't") or an activity
 * ("I work at the bakery", "soccer", "debate") before a day and time range.
 * A chain keeps its kind: "I work Wed 4-9pm and Sat-Sun 8am-2pm" is two busy
 * times. "study tue 3:30-5" and "work on my essay tue 4-5" are times to use.
 */
export function busyWindows(text: string): BusyWindow[] {
  const out: BusyWindow[] = [];
  for (const sentence of text.split(/[.;!?\n]+/).map(dayFirst)) {
    let prevEnd = 0;
    let prevBusy = false;
    let prevLabel = "";
    for (const m of Array.from(sentence.matchAll(PAIR))) {
      const at = m.index ?? 0;
      const before = sentence.slice(prevEnd, at);
      const cue = lastMatch(CUE, before);
      const act = lastMatch(ACTIVITY, before);
      const use = lastMatch(USE, before);
      const busyAt = Math.max(cue?.index ?? -1, act?.index ?? -1);
      // Only "and"/"," between this pair and the last one: the chain goes on.
      const chained = prevEnd > 0 && /^\s*(?:,|and|&|plus|also)?\s*$/i.test(before);
      const busy: boolean = chained ? prevBusy : busyAt >= 0 && busyAt > (use?.index ?? -1);
      const range = rangeOf(m, sentence);
      prevEnd = at + m[0].length;
      prevBusy = busy;
      if (!busy || !range) continue;
      const label = chained && prevLabel ? prevLabel : labelFor(sentence.slice(0, at), sentence.slice(prevEnd));
      prevLabel = label;
      for (const weekday of daysOf(m[1])) {
        if (out.some((w) => w.weekday === weekday && w.start === range[0] && w.end === range[1])) continue;
        out.push({ weekday, start: range[0], end: range[1], label });
      }
    }
  }
  return out.slice(0, 14);
}

/** "nothing after 11pm", "no sessions past 9:30": the latest a step may end. */
export function latestEndFrom(text: string): number | null {
  const m = /\b(?:nothing|no(?:\s+\w+)?|not|never)\s+(?:after|past|later\s+than)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(text);
  if (!m) return null;
  const ap = m[3]?.toLowerCase();
  let hour = Number(m[1]) % 24;
  if (ap === "pm" && hour < 12) hour += 12;
  else if (ap === "am" && hour === 12) hour = 0;
  else if (!ap && hour >= 1 && hour < 12) hour += 12;
  return hour * 60 + Number(m[2] ?? 0);
}

// Round 7: races, weddings and fairs on a date are deadlines too ("the charity 5K is April 18").
const EVENT = "(test|exam|final|midterm|quiz|presentation|recital|tryouts?|audition|interview|race|5k|10k|marathon|wedding|fair|competition|tournament|concert|showcase)";
const DUE = "(due|deadline|before|by|until|ready|submit)";

function labelOfEvent(word: string): string {
  const w = word.toLowerCase();
  if (/^(due|deadline|before|by|until|ready|submit)$/.test(w)) return "the deadline";
  return `your ${w.replace(/s$/, "")}`;
}

function nextWeekday(today: string, weekday: number): string {
  const ahead = (weekday - weekdayOf(today) + 7) % 7 || 7;
  return addDaysYMD(today, ahead);
}

/**
 * The deadline the request names, or null. A month date next to an exam or
 * due word ("final is Thu Dec 17", "ready before Jan 5"), else an exam or due
 * word next to a weekday ("test Friday", "Friday's quiz", "due Mon") or
 * "tomorrow". A weekday means its next one after today.
 */
export function deadlineFrom(text: string, today: string): Deadline | null {
  const s = text.toLowerCase();
  const dates = findMonthDates(s);
  for (const found of dates) {
    // Round 7 loop 3 (D62): "the SAT in March … It's Saturday, March 13": a bare
    // month takes the day they gave for that month anywhere else.
    const d = found.explicit ? found : dates.find((o) => o.explicit && o.month === found.month) ?? found;
    if (d !== found) {
      const before = s.slice(Math.max(0, found.position - 30), found.position);
      if (new RegExp(`\\b${EVENT}\\b[^.;\\n]*$`).test(before) || new RegExp(`\\b${DUE}\\b[^.;\\n]*$`).test(before)) {
        const word = new RegExp(`\\b${EVENT}\\b[^.;\\n]*$`).exec(before)?.[1] ?? new RegExp(`\\b${DUE}\\b[^.;\\n]*$`).exec(before)?.[1] ?? "due";
        const date = upcomingYmd(today, d.month, d.day);
        if (date > today) return { date, label: labelOfEvent(word) };
      }
    }
    const before = s.slice(Math.max(0, d.position - 30), d.position);
    const after = s.slice(d.position, d.position + 30);
    const word =
      new RegExp(`\\b${EVENT}\\b[^.;\\n]*$`).exec(before)?.[1] ??
      new RegExp(`\\b${DUE}\\b[^.;\\n]*$`).exec(before)?.[1] ??
      new RegExp(`^[^.;\\n]*?\\b${EVENT}\\b`).exec(after.slice(3))?.[1];
    if (!word) continue;
    const date = upcomingYmd(today, d.month, d.day);
    if (date > today) return { date, label: labelOfEvent(word) };
  }
  const near = new RegExp(`\\b${EVENT}\\b[^.;\\n]{0,24}?\\b(?:on\\s+|this\\s+|next\\s+)?(${DAY_WORD}|tomorrow)\\b`, "i").exec(s);
  const far = new RegExp(`\\b(${DAY_WORD}|tomorrow)(?:'s)?\\s+(?:\\w+\\s+){0,2}?${EVENT}\\b`, "i").exec(s);
  const due = new RegExp(`\\b(?:due|deadline\\s+is)\\s+(?:on\\s+|this\\s+|by\\s+)?(${DAY_WORD}|tomorrow)\\b`, "i").exec(s);
  const pick = near ? { day: near[2], word: near[1] } : far ? { day: far[1], word: far[2] } : due ? { day: due[1], word: "due" } : null;
  if (!pick) return null;
  const date = pick.day.toLowerCase() === "tomorrow" ? addDaysYMD(today, 1) : (() => {
    const wd = weekdayWord(pick.day);
    return wd === null ? null : nextWeekday(today, wd);
  })();
  if (!date) return null;
  // Round 7 loop 3 (D62): "a week from this friday", "next week friday", "the friday after next".
  const at = s.indexOf(pick.day.toLowerCase(), near ? near.index : far ? far.index : due!.index);
  const around = s.slice(Math.max(0, at - 24), at + pick.day.length + 12);
  const later = new RegExp(`\\b(?:a|one)\\s+week\\s+(?:from|after)\\s+(?:this\\s+|next\\s+)?${pick.day}|\\bnext\\s+week\\s+(?:on\\s+)?${pick.day}|\\b${pick.day}\\s+after\\s+next\\b`, "i").test(around);
  // "next Friday" said on a Wednesday or Thursday is the one after: nobody says it for tomorrow.
  const soon = date <= addDaysYMD(today, 2) && new RegExp(`\\bnext\\s+${pick.day}`, "i").test(around);
  return { date: addDaysYMD(date, (later ? 7 : 0) + (soon ? 7 : 0)), label: labelOfEvent(pick.word) };
}

// ─── Round 7 Phase 4: days and hours from the student's own words ──────────

const DAY_ONLY = new RegExp(`\\b(weekends?|weekdays|weeknights|school nights|${DAY_WORD}(?:${DAY_SEP}${DAY_WORD})*)\\b`, "gi");
const NEG = /\b(?:no|not|never|can'?t|cannot|don'?t|hate|impossible|hard|tough|rough|bad|isn'?t|aren'?t|busy|worst)\b/i;
const GOOD_DAYS = /\b(?:works?(?:\s+(?:best|better|well|great))?(?:\s+for\s+me)?|is\s+best|are\s+best|best\s+days?|prefer|i'?m\s+free|free\s+on|good\s+for\s+me|i\s+can\s+do|(?:are|is|'re)\s+(?:mostly\s+|usually\s+|pretty\s+|wide\s+)?(?:free|open))\b/i;
const EVENT_RE = new RegExp(`\\b${EVENT}\\b|\\b${DUE}\\b`, "i");
const fresh = (re: RegExp) => new RegExp(re.source, re.flags);
/** "those are basically out", "weekdays are packed": days the student called taken. */
const OUT = /\b(?:are|is|'re|'s)\s+(?:basically\s+|pretty\s+much\s+|totally\s+|mostly\s+|all\s+|kind\s+of\s+)?(?:out|taken|booked|full|packed|slammed|gone)\b/i;
/** "30 min on weekdays", "2 hours Saturday morning": a session length on a day offers that day. */
const LENGTH_ON = /\b\d+(?:\.\d+)?\s*(?:min(?:ute)?s?|hours?|hrs?)\s+(?:on\s+|every\s+|each\s+|a\s+)?$/i;

/** "Soccer's Tuesday and Thursday after school", "I work Saturdays": weekdays
 *  taken by something with no hours given. A day with hours is a busy window
 *  (busyWindows); a test day or a study day is not busy. */
export function busyDays(text: string): number[] {
  const out: number[] = [];
  // "after practice on Tuesday" offers Tuesday; it doesn't take it.
  for (const sentence of text.replace(fresh(AFTER_ACTIVITY), "then").split(/[.;!?\n]+/)) {
    if (fresh(PAIR).test(dayFirst(sentence))) continue;
    for (const m of Array.from(sentence.matchAll(DAY_ONLY))) {
      const before = sentence.slice(0, m.index ?? 0);
      const act = lastMatch(ACTIVITY, before) ?? lastMatch(CUE, before);
      if (!act) {
        // "Mon/Wed/Fri I've got school and swim practice till 6, so those are basically out."
        const after = sentence.slice((m.index ?? 0) + m[0].length).split(/\b(?:but|though|except)\b/i)[0];
        const clause = after.split(/,|\bso\b/i)[0];
        const taken = (fresh(ACTIVITY).test(clause) && !fresh(USE).test(clause)) || OUT.test(after);
        if (taken) for (const d of daysOf(m[1])) if (!out.includes(d)) out.push(d);
        continue;
      }
      const use = lastMatch(USE, before);
      if (use && use.index > act.index) continue;
      if (EVENT_RE.test(before.slice(act.index + act.text.length))) continue;
      for (const d of daysOf(m[1])) if (!out.includes(d)) out.push(d);
    }
  }
  return out.length >= 5 ? [] : out;
}

/** "Evening runs on Mon/Wed/Fri works for me", "weekends work best": the
 *  weekdays they said suit them. A deadline day ("test Friday") never counts. */
export function statedDays(text: string): number[] {
  const out: number[] = [];
  for (const sentence of text.split(/[.;!?\n]+/)) {
    if (NEG.test(sentence) || EVENT_RE.test(sentence)) continue;
    if (GOOD_DAYS.test(sentence)) {
      // "weekends work best": the "work" there is not a job.
      if (fresh(ACTIVITY).test(sentence.replace(GOOD_DAYS, " "))) continue;
      for (const m of Array.from(sentence.matchAll(DAY_ONLY))) for (const d of daysOf(m[1])) if (!out.includes(d)) out.push(d);
      continue;
    }
    // Round 7 loop 3 (D62): "About 30 min on weekdays, and 2 hours Saturday morning."
    const offered = Array.from(sentence.matchAll(DAY_ONLY)).filter((m) => LENGTH_ON.test(sentence.slice(0, m.index ?? 0)));
    if (offered.length && !fresh(ACTIVITY).test(sentence)) for (const m of offered) for (const d of daysOf(m[1])) if (!out.includes(d)) out.push(d);
  }
  return out.length >= 7 ? [] : out;
}

const AFTER_ACTIVITY = /\bafter\s+(?:my\s+|the\s+)?(?:(?!school\b)[a-z]+\s+)?(?:practice|rehearsal|work|training|soccer|basketball|football|swim(?:ming)?|track|band|lessons?|club|debate)\b/gi;

const clausesOf = (text: string) => text.split(/[.;!?\n,]+|\b(?:but|so|because|since|and\s+(?=i\b|i'))\b/i).filter((c) => c && c.trim());
const daysIn = (clause: string) => Array.from(new Set(Array.from(clause.matchAll(fresh(DAY_ONLY))).flatMap((m) => daysOf(m[1]))));

/** Round 8 slip 2: "weekdays only", "I'm only free on weekends": the only days a
 *  step may use. An activity's days ("I only work Saturdays") and a test day aren't. */
export function hardDays(text: string): number[] {
  const out: number[] = [];
  for (const clause of clausesOf(text.replace(fresh(AFTER_ACTIVITY), "then"))) {
    if (!/\bonly\b/i.test(clause) || NEG.test(clause) || EVENT_RE.test(clause) || fresh(ACTIVITY).test(clause)) continue;
    for (const d of daysIn(clause)) if (!out.includes(d)) out.push(d);
  }
  return out.length >= 7 ? [] : out;
}

/** Round 8 slip 2: "not on weekends", "I can't do Sundays": days with no steps. */
export function hardNever(text: string): number[] {
  const out: number[] = [];
  for (const clause of clausesOf(text.replace(/\bnot\s+only\b/gi, ""))) {
    if (EVENT_RE.test(clause) || fresh(ACTIVITY).test(clause)) continue;
    for (const m of Array.from(clause.matchAll(new RegExp(`\\b(?:no|not|never|can'?t|cannot|don'?t)\\b(?:\\s+(?:on|do|any|work|study|free|available|put|use|the|anything|stuff|sessions?|steps?)){0,4}\\s+(?:${DAY_ONLY.source})`, "gi")))) {
      // "no Saturday 10-12" is one window (avoidWindows), not the day.
      if (/^\s*(?:from\s+|at\s+)?\d/.test(clause.slice((m.index ?? 0) + m[0].length)) || /^\s*(?:morning|afternoon|evening|night|before|after|until)/i.test(clause.slice((m.index ?? 0) + m[0].length))) continue;
      for (const d of daysIn(m[0])) if (!out.includes(d)) out.push(d);
    }
    // "I'd rather keep weekends off", "weekends off please": a day to leave alone, unlike "I have Friday off".
    const kept = new RegExp(`\\b(?:keep(?:ing)?|want|like|prefer|rather(?:\\s+(?:keep|have|take))?|leave)\\s+(?:(?:my|the|having|to\\s+(?:keep|have))\\s+)*(?:${DAY_ONLY.source})\\s+(?:off|free|clear)\\b(?!\\s+(?:for|to)\\b)`, "i").exec(clause)
      ?? new RegExp(`^\\s*(?:${DAY_ONLY.source})\\s+off(?:\\s+(?:please|pls|if possible))?\\s*$`, "i").exec(clause);
    if (kept) for (const d of daysIn(kept[0])) if (!out.includes(d)) out.push(d);
  }
  return out.length >= 7 ? [] : out;
}

/** Round 8 slip 1: "I'm free weekdays after 4", "anytime after 5:30pm": the
 *  earliest a step may start, on the days named (every day when none are). */
export function afterClock(text: string): { days: number[]; start: number }[] {
  const out: { days: number[]; start: number }[] = [];
  let named: number[] = [];
  for (const clause of clausesOf(text)) {
    // "practice is Mon/Wed/Fri, so I'm only free after 6 on those days": the days just named.
    const those = /\b(?:those|these)\s+(?:days|nights)\b/i.test(clause) ? named : [];
    if (daysIn(clause).length) named = daysIn(clause);
    if (NEG.test(clause) || /\bnothing\b/i.test(clause) || EVENT_RE.test(clause) || fresh(ACTIVITY).test(clause)) continue;
    const m = /\bafter\s+(?:like\s+|about\s+|around\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?=\s*$|\s+(?:on|most|every|each|during|works?|is|are|for|usually|weekdays|weekends|if|when|or)\b)/i.exec(clause);
    if (!m) continue;
    const hour = Number(m[1]);
    if (hour < 1 || hour > 23) continue;
    const ap = m[3]?.toLowerCase().replace(/\./g, "");
    const start = (ap === "am" ? hour % 12 : hour < 12 ? hour + 12 : hour) * 60 + Number(m[2] ?? 0);
    if (start > 21 * 60) continue;
    const days = daysIn(clause).length ? daysIn(clause) : those;
    out.push({ days: days.length ? days : [0, 1, 2, 3, 4, 5, 6], start });
  }
  // Loop 2: "I've got cross country till 5:30 so it'd be after that".
  for (const s of text.split(/[;!?\n]+|\.(?:\s|$)/)) {
    const m = /\b(?:till|until|til)\s+(?:like\s+|about\s+|around\s+)?([1-9])(?::(\d{2}))?\b[^.]{0,40}\bafter\s+that\b/i.exec(s);
    if (m && !NEG.test(s.slice(m.index)) && !daysIn(s).length) out.push({ days: [1, 2, 3, 4, 5], start: (Number(m[1]) + 12) * 60 + Number(m[2] ?? 0) });
  }
  return out;
}

/** Loop 3: "Saturday mornings I can do 2 hours": the rest of that day is out. */
export function dayParts(text: string): AvoidWindow[] {
  const out: AvoidWindow[] = [];
  for (const clause of clausesOf(text)) {
    if (NEG.test(clause) || EVENT_RE.test(clause) || fresh(ACTIVITY).test(clause)) continue;
    const m = new RegExp(`\\b(${DAY_WORD}|weekend)s?\\s+(morning|afternoon|evening)s?\\b`, "i").exec(clause);
    if (!m || !/\b(?:can|free|open|works?|hours?|hrs?|minutes?|min)\b/i.test(clause)) continue;
    if (Array.from(clause.matchAll(/\b(?:morning|afternoon|evening|night)s?\b/gi)).length > 1) continue;
    const part = m[2].toLowerCase();
    for (const weekday of daysIn(m[1])) {
      if (part !== "morning") out.push({ weekday, start: 0, end: part === "afternoon" ? 11 * 60 + 45 : 16 * 60 + 45 });
      if (part !== "evening") out.push({ weekday, start: part === "morning" ? 12 * 60 + 15 : 18 * 60, end: 24 * 60 });
    }
  }
  return out;
}

/** The placer's travel buffer (DEFAULT_PLACEMENT_RULES): "after 4" starts at 4, not 4:15. */
const RULE_BUFFER = 15;

/** Round 8 slip 2: the day and hour rules as busy time, so the placer and the
 *  check after it hold to them the same way. A weekday the student asked to
 *  move a step to (`asked`) is allowed. */
export function ruleWindows(c: Pick<PlanConstraints, "hardDays" | "hardNever" | "after">, asked: readonly number[] = []): AvoidWindow[] {
  const out: AvoidWindow[] = [];
  for (let weekday = 0; weekday < 7; weekday++) {
    const off = (c.hardDays.length > 0 && !c.hardDays.includes(weekday)) || c.hardNever.includes(weekday);
    if (off && !asked.includes(weekday)) out.push({ weekday, start: 0, end: 24 * 60 });
    for (const a of c.after) if (!off && a.days.includes(weekday)) out.push({ weekday, start: 0, end: a.start - RULE_BUFFER });
  }
  return out;
}

/** "weekends", "weekdays", "Saturdays", "Mon and Wed". */
export function daysLabel(days: readonly number[]): string {
  const key = [...days].sort((a, b) => a - b).join(",");
  if (key === "0,6") return "weekends";
  if (key === "1,2,3,4,5") return "weekdays";
  const full = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  const short = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (days.length === 1) return full[days[0]];
  const names = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => short[d]);
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Round 8 slip 3: the plan runs past its week because the free days are few. */
export function stretchNote(freeOn: string, until: string): string {
  const day = `${MONTH_NAMES[Number(until.slice(5, 7)) - 1]} ${Number(until.slice(8, 10))}`;
  return `${freeOn ? `You're only free on ${freeOn}` : "Your free days are few"}, so this takes until ${day}. Want a shorter version?`;
}

/** Round 8 slip 1: no times given: which part of the day the steps landed in. */
export function pickedTimesNote(times: readonly string[]): string {
  const part = (t: string) => (Number(t.slice(0, 2)) < 12 ? "mornings" : Number(t.slice(0, 2)) < 17 ? "afternoons" : "evenings");
  const parts = ["mornings", "afternoons", "evenings"].filter((p) => times.some((t) => part(t) === p));
  if (!parts.length) return "";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `I picked ${list}; change any time.`;
}

/** Round 8 slips 2 and 3: every round date on an allowed day, in order. When
 *  they can't fit by `last` they run on (up to 6 weeks), and `until` says to
 *  when; `hardLast` (the day before a deadline) is never passed, and `left`
 *  counts the steps with no day. */
export function fitHard(
  dates: string[],
  days: { only: readonly number[]; never: readonly number[] },
  last: string,
  hardLast?: string
): { dates: string[]; until: string | null; left: number } {
  if (!dates.length || (!days.only.length && !days.never.length)) return { dates, until: null, left: 0 };
  const ok = (d: string) => (!days.only.length || days.only.includes(weekdayOf(d))) && !days.never.includes(weekdayOf(d));
  const end = hardLast ?? addDaysYMD(dates[0], 42);
  const pool: string[] = [];
  for (let d = dates[0]; d <= end; d = addDaysYMD(d, 1)) if (ok(d)) pool.push(d);
  const gap = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`));
  const out: string[] = [];
  dates.forEach((date, i) => {
    const prev = out[out.length - 1] ?? "";
    let left = pool.filter((d) => d > prev);
    // Before a deadline, leave a day for each step still to come.
    const keep = Math.max(1, left.length - (dates.length - 1 - i));
    if (hardLast) left = left.slice(0, keep);
    if (left.length) out.push(left.reduce((best, d) => (gap(d, date) < gap(best, date) ? d : best)));
  });
  const final = out[out.length - 1] ?? "";
  return { dates: out, until: final > last ? final : null, left: dates.length - out.length };
}

const EVENING = /\b(?:evenings?|after\s+dinner|at\s+night|nights|weeknights?|tonight)\b/i;
const MORNING = /\b(?:mornings?|before\s+school)\b/i;
const AFTER_SCHOOL = /\bafter\s+school\b/i;
const HOURS = { evening: { start: 19 * 60, end: 22 * 60 }, morning: { start: 6 * 60, end: 9 * 60 }, afterSchool: { start: 15 * 60, end: 18 * 60 } };

/** "I can only run in the evenings since mornings are impossible": the hours
 *  they said work, or null. A busy activity's time ("soccer after school") is
 *  not a preference; "no mornings" alone means after school or evening. */
export function statedWindows(text: string): { start: number; end: number }[] | null {
  const good = new Set<keyof typeof HOURS>();
  const bad = new Set<keyof typeof HOURS>();
  for (const said of text.split(/[.;!?\n]+/)) {
    // Round 7b FIX 5: "evenings work best for me" is a preference, not a job.
    const sentence = said.replace(/(?<!\b(?:i|we|he|she|they)\s+)\bworks?\s+(?=(?:best|better|well|great|fine|for me)\b)/gi, "");
    // "Soccer's Tuesday and Thursday after school": after school is taken.
    const busySentence = fresh(ACTIVITY).test(sentence);
    const clauses = sentence.split(/,|\b(?:so|since|but|because|and|though)\b/i);
    const named = clauses.filter((c) => fresh(DAY_ONLY).test(c)).length;
    for (const clause of clauses) {
      if (!clause || !clause.trim() || fresh(ACTIVITY).test(clause)) continue;
      // "30 min on weekdays and 2 hrs Saturday morning": the morning is Saturday's, not every day's.
      if (named >= 2 && new RegExp(`\\b${DAY_WORD}\\b`, "i").test(clause)) continue;
      const neg = NEG.test(clause);
      const found: (keyof typeof HOURS)[] = [];
      if (EVENING.test(clause)) found.push("evening");
      if (MORNING.test(clause)) found.push("morning");
      if (AFTER_SCHOOL.test(clause) && !busySentence) found.push("afterSchool");
      for (const f of found) (neg ? bad : good).add(f);
    }
  }
  for (const b of Array.from(bad)) good.delete(b);
  // Round 8 slip 1: "after practice" is a time they offered, once it ends.
  if (!good.size && fresh(AFTER_ACTIVITY).test(text) && !/\b(?:not|no|never|can'?t|tired|busy)\b[^.;!?\n]{0,24}\bafter\b/i.test(text)) {
    const ends = [...busyWindows(text), ...afterSchoolTaken(text.replace(fresh(AFTER_ACTIVITY), "then"))].map((w) => w.end).filter((e) => e >= 15 * 60 && e <= 20 * 60);
    return [{ start: ends.length ? Math.max(...ends) : 17 * 60 + 30, end: 22 * 60 }];
  }
  if (good.size) return (["morning", "afterSchool", "evening"] as const).filter((k) => good.has(k)).map((k) => HOURS[k]);
  if (bad.has("morning") && !bad.has("evening")) return [{ start: 15 * 60, end: 22 * 60 }];
  if (bad.has("evening")) return [HOURS.afterSchool];
  return null;
}

/** Round dates moved onto days that work: each to the nearest allowed day
 *  after the one before it (the earlier one on a tie), never past `last`.
 *  When the days can't all fit, the dates stay as they were. */
export function fitDays(dates: string[], days: { only: readonly number[]; never: readonly number[] }, last: string): string[] {
  const ok = (d: string) => (!days.only.length || days.only.includes(weekdayOf(d))) && !days.never.includes(weekdayOf(d));
  if (!dates.length || dates.every(ok)) return dates;
  const pool: string[] = [];
  for (let d = dates[0], guard = 0; d <= last && guard < 120; d = addDaysYMD(d, 1), guard++) if (ok(d)) pool.push(d);
  const out: string[] = [];
  for (const date of dates) {
    const prev = out[out.length - 1] ?? "";
    const left = pool.filter((d) => d > prev);
    if (!left.length) return dates;
    const gap = (d: string) => Math.abs(Date.parse(`${d}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`));
    out.push(left.reduce((best, d) => (gap(d) < gap(best) ? d : best)));
  }
  return out;
}

/** Round 7b FIX 5: the student's lines of an earlier chat ("User: … / Assistant: …",
 *  lib/chat-reply.ts conversationContext). Tangent's "so the runs go on Mon, Wed and
 *  Sat" was read as the student's busy days. Text with no speakers stays as it is. */
export function studentSide(chat: string): string {
  if (!/^(?:User|Assistant): /m.test(chat)) return chat;
  const out: string[] = [];
  let theirs = false;
  for (const line of chat.split("\n")) {
    const who = /^(User|Assistant): /.exec(line);
    if (who) theirs = who[1] === "User";
    if (theirs) out.push(who ? line.slice(who[0].length) : line);
  }
  return out.join("\n");
}

/** Everything the placer must hold to, from the request (and any earlier context). */
/** Round 7 loop 3 (D62): "Weekdays are mostly packed with school and practice",
 *  "Mon/Wed/Fri school and swim practice till 6": days with an activity and no
 *  hours lose the after-school block (to the "till" hour when one is given). */
export function afterSchoolTaken(text: string): AvoidWindow[] {
  const out: AvoidWindow[] = [];
  for (const sentence of text.split(/[.;!?\n]+/)) {
    if (fresh(PAIR).test(dayFirst(sentence)) || !(fresh(ACTIVITY).test(sentence) || OUT.test(sentence))) continue;
    if (EVENT_RE.test(sentence)) continue;
    const till = /\b(?:till|until|til|to)\s+(\d{1,2})(?::(\d{2}))?\s*(?:pm|p\.m\.)?\b/i.exec(sentence);
    const hour = till ? Number(till[1]) : 18;
    const end = (hour >= 4 && hour <= 9 ? hour + 12 : 18) * 60 + (till?.[2] ? Number(till[2]) : 0);
    for (const m of Array.from(sentence.matchAll(DAY_ONLY))) {
      if (/^weekends?$/i.test(m[1])) continue;
      const before = sentence.slice(0, m.index ?? 0);
      if (lastMatch(USE, before) && !lastMatch(ACTIVITY, before)) continue;
      for (const weekday of daysOf(m[1])) if (!out.some((w) => w.weekday === weekday)) out.push({ weekday, start: 15 * 60, end });
    }
  }
  return out;
}

export function planConstraints(text: string, today: string): PlanConstraints {
  const busy = busyWindows(text);
  const avoid: AvoidWindow[] = busy.map(({ weekday, start, end }) => ({ weekday, start, end }));
  for (const w of afterSchoolTaken(text)) if (!avoid.some((a) => a.weekday === w.weekday)) avoid.push(w);
  for (const w of avoidWindows(text)) {
    if (!avoid.some((a) => a.weekday === w.weekday && a.start === w.start && a.end === w.end)) avoid.push(w);
  }
  avoid.push(...dayParts(text));
  const latestEnd = latestEndFrom(text);
  if (latestEnd !== null && latestEnd < 24 * 60) {
    for (let weekday = 0; weekday < 7; weekday++) avoid.push({ weekday, start: latestEnd, end: 24 * 60 });
  }
  return { avoid, busy, deadline: deadlineFrom(text, today), latestEnd, busyDays: busyDays(text), days: statedDays(text), windows: statedWindows(text), hardDays: hardDays(text), hardNever: hardNever(text), after: afterClock(text) };
}

/** "Deadline: 2026-12-17 (your final)", kept in a project's notes so later rounds keep it. */
export function deadlineNote(d: Deadline): string {
  return `Deadline: ${d.date} (${d.label})`;
}

export function deadlineFromNotes(notes: string | null | undefined): Deadline | null {
  const m = /^Deadline:\s*(\d{4}-\d{2}-\d{2})(?:\s*\(([^)]+)\))?/m.exec(notes ?? "");
  return m ? { date: m[1], label: m[2] ?? "the deadline" } : null;
}
