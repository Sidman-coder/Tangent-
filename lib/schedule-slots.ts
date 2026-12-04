// Open times for a Path's first step. Small and deterministic on purpose: no
// AI, no settings, no availability engine. It reads only what TANGENT already
// knows (the student's tasks and their School block) and proposes a few
// sensible times in the student's own timezone. The student always has "Pick
// a time" when these are wrong.

import type { SuggestedSlot, Task } from "./types";
import { commitmentOf } from "./task-kind";
import { addDaysYMD, weekdayOf } from "./time";
import { avoidOn, type AvoidWindow } from "./avoid-times";

/** Tasks have no duration; like the week view, a step is drawn as 45 minutes. */
export const STEP_BLOCK_MIN = 45;
/** A School block with no "Until" note is assumed to last this long. */
const SCHOOL_FALLBACK_MIN = 7 * 60;
/** Nothing sooner than this from now: time to actually get to it. */
const LEAD_MIN = 60;
/** Today plus this many days. */
const HORIZON_DAYS = 7;
const STEP_MIN = 30;

const WEEKDAY_EARLIEST = 15 * 60 + 30; // 3:30 PM
const WEEKDAY_LATEST_END = 20 * 60 + 30; // 8:30 PM
const AFTER_SCHOOL_GAP = 30;
/** The latest a fallback block may end when the usual hours are full. */
const LATEST_FALLBACK_END = 22 * 60;
const WEEKEND_WINDOWS: Array<[number, number]> = [
  [9 * 60 + 30, 12 * 60], // morning
  [14 * 60, 20 * 60], // afternoon and early evening
];

type Block = [number, number];

/** "HH:MM" (24-hour) to minutes since midnight; null for anything else,
 *  including the empty time an all-day task has. */
export function toMinutes(time: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Onboarding writes a School block's end as "Until 3:00 PM" in its notes. */
export function schoolEndFromNotes(notes: string | undefined): number | null {
  const m = /until\s+(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\b/i.exec(notes ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 1 || h > 12 || min > 59) return null;
  return ((h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0)) * 60 + min;
}

/** The recurring School block from onboarding, not any task tagged "school"
 *  (a test or a Canvas assignment is a moment, not the whole day). */
export function isSchoolBlock(t: Task): boolean {
  if (t.kind !== "school" || t.source === "canvas") return false;
  return schoolEndFromNotes(t.notes) !== null || t.title.trim().toLowerCase() === "school";
}

/** Time the student is already spoken for: the School block, or any block
 *  from "When are you already busy?" (lib/commitments.ts series ids start
 *  "cmt_"). Not work: it never counts as homework. */
export function isBusyBlock(t: Task): boolean {
  if (isSchoolBlock(t)) return true;
  return t.source !== "canvas" && !!t.recurring?.parentId?.startsWith("cmt_") && schoolEndFromNotes(t.notes) !== null;
}

function dayBusy(tasks: Task[], date: string, bufferMinutes = 0): { busy: Block[]; schoolEnd: number | null } {
  const busy: Block[] = [];
  let schoolEnd: number | null = null;
  for (const t of tasks) {
    // Canvas items are deadlines, not time the student is occupied.
    if (t.date !== date || t.source === "canvas") continue;
    const start = toMinutes(t.time);
    if (start === null) continue;
    if (isSchoolBlock(t)) {
      const parsed = schoolEndFromNotes(t.notes);
      const end = parsed !== null && parsed > start ? parsed : start + SCHOOL_FALLBACK_MIN;
      busy.push([start, end]);
      schoolEnd = Math.max(schoolEnd ?? 0, end);
    } else if (isBusyBlock(t)) {
      // Practice, work, lessons: busy for the whole block, start to "Until".
      const end = schoolEndFromNotes(t.notes)!;
      if (end > start) busy.push([start - bufferMinutes, end + bufferMinutes]);
    } else if (!t.completed) {
      const buffer = bufferMinutes > 0 && commitmentOf(t) === "fixed" ? bufferMinutes : 0;
      busy.push([start - buffer, start + STEP_BLOCK_MIN + buffer]);
    }
  }
  return { busy, schoolEnd };
}

function isWeekend(date: string): boolean {
  const wd = weekdayOf(date);
  return wd === 0 || wd === 6;
}

function dayWindows(date: string, schoolEnd: number | null): Block[] {
  if (isWeekend(date)) return WEEKEND_WINDOWS;
  const start = Math.max(WEEKDAY_EARLIEST, schoolEnd !== null ? schoolEnd + AFTER_SCHOOL_GAP : 0);
  return [[start, WEEKDAY_LATEST_END]];
}

function firstFree(windows: Block[], busy: Block[], earliest: number, length = STEP_BLOCK_MIN): number | null {
  for (const [from, to] of windows) {
    let s = Math.ceil(Math.max(from, earliest) / STEP_MIN) * STEP_MIN;
    for (; s + length <= to; s += STEP_MIN) {
      const e = s + length;
      if (!busy.some(([b0, b1]) => s < b1 && b0 < e)) return s;
    }
  }
  return null;
}

/**
 * Up to `count` open times over the next week: the first free slot on each
 * day, earliest days first, on different days. If none of those falls on a
 * weekend, the last is swapped for a weekend morning when one is free, so the
 * student sees one unhurried option.
 *
 * `now` is the student's local date and minutes since midnight (localNow).
 */
export function suggestSlots(
  tasks: Task[],
  now: { date: string; minutes: number },
  count = 3
): SuggestedSlot[] {
  type Candidate = SuggestedSlot & { weekendMorning: boolean };
  const candidates: Candidate[] = [];
  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const date = addDaysYMD(now.date, i);
    const { busy, schoolEnd } = dayBusy(tasks, date);
    const start = firstFree(dayWindows(date, schoolEnd), busy, i === 0 ? now.minutes + LEAD_MIN : 0);
    if (start === null) continue;
    const weekend = isWeekend(date);
    candidates.push({
      date,
      time: hhmm(start),
      afterSchool: !weekend && schoolEnd !== null,
      weekendMorning: weekend && start < WEEKEND_WINDOWS[0][1],
    });
  }

  const picked = candidates.slice(0, count);
  if (picked.length === count && !picked.some((c) => isWeekend(c.date))) {
    const morning = candidates.find((c) => c.weekendMorning);
    if (morning) picked[count - 1] = morning;
  }
  return picked
    .sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)))
    .map(({ date, time, afterSchool }) => ({ date, time, afterSchool }));
}

/** The first open "HH:MM" on `date` that fits `length` minutes after school
 *  (or in a weekend window), not before `earliest` minutes; null when the day
 *  has no room. Used by the spacing brain (lib/load.ts) to time a task once it
 *  has picked the day. */
export function firstOpenTime(
  tasks: Task[],
  date: string,
  earliest = 0,
  length = STEP_BLOCK_MIN,
  rules: { bufferMinutes?: number; preferredWindows?: { start: number; end: number }[]; avoid?: readonly AvoidWindow[] } = {}
): string | null {
  const buffer = rules.bufferMinutes ?? 0;
  const { busy, schoolEnd } = dayBusy(tasks, date, buffer);
  // Times the student said to keep free ("not tue 3:30-5, debate"), with the
  // same travel buffer as a commitment (Round 6: Priya's 2 PM shift end).
  busy.push(...avoidOn(rules.avoid, weekdayOf(date)).map(([s, e]): Block => [s - buffer, e + buffer]));
  const size = Math.min(length, 120);
  const windows = dayWindows(date, schoolEnd);
  // The student's preferred hours first, inside the hours the day has open.
  const preferred = (rules.preferredWindows ?? []).flatMap(({ start, end }) =>
    windows
      .map(([from, to]): Block => [Math.max(from, start), Math.min(to, end)])
      .filter(([from, to]) => from < to)
  );
  const start = firstFree(preferred, busy, earliest, size) ?? firstFree(windows, busy, earliest, size);
  return start === null ? null : hhmm(start);
}

/** Round 8 slip 1: every open start on `date` (half-hour steps), the student's
 *  preferred hours when any are open, else the day's usual hours. */
export function openTimes(
  tasks: Task[],
  date: string,
  earliest = 0,
  length = STEP_BLOCK_MIN,
  rules: { bufferMinutes?: number; preferredWindows?: { start: number; end: number }[]; avoid?: readonly AvoidWindow[] } = {}
): string[] {
  const { schoolEnd } = dayBusy(tasks, date);
  const busy = busyBlocksOn(tasks, date, rules);
  const windows = dayWindows(date, schoolEnd);
  const size = Math.min(length, 120);
  const open = (blocks: Block[]) => {
    const out: string[] = [];
    for (const [from, to] of blocks) {
      for (let s = Math.ceil(Math.max(from, earliest) / STEP_MIN) * STEP_MIN; s + size <= to; s += STEP_MIN) {
        if (!busy.some(([b0, b1]) => s < b1 && b0 < s + size)) out.push(hhmm(s));
      }
    }
    return out;
  };
  const preferred = (rules.preferredWindows ?? []).flatMap(({ start, end }) =>
    windows.map(([from, to]): Block => [Math.max(from, start), Math.min(to, end)]).filter(([from, to]) => from < to)
  );
  const first = open(preferred);
  return first.length ? first : open(windows);
}

/** Bug bash K21: a time for a day with no open slot of the usual kind,
 *  instead of a flat 4:00 PM on top of whatever is there. The first free slot
 *  that fits: the whole length later in the evening (until 10 PM), then a
 *  shorter 30-minute block in the usual hours, then later. Null only when the
 *  day has no free half hour at all. */
export function fallbackOpenTime(
  tasks: Task[],
  date: string,
  earliest = 0,
  length = STEP_BLOCK_MIN,
  rules: { bufferMinutes?: number; avoid?: readonly AvoidWindow[] } = {}
): string | null {
  const busy = busyBlocksOn(tasks, date, rules);
  const { schoolEnd } = dayBusy(tasks, date);
  const usual = dayWindows(date, schoolEnd);
  const late: Block[] = [[usual[0][0], LATEST_FALLBACK_END]];
  const size = Math.min(length, 120);
  const start =
    firstFree(late, busy, earliest, size) ?? firstFree(usual, busy, earliest, STEP_MIN) ?? firstFree(late, busy, earliest, STEP_MIN);
  return start === null ? null : hhmm(start);
}

/** Round 6 (item 2): every block on `date` a step must not touch: School,
 *  commitments (`cmt_`), other timed tasks and the typed busy windows, each
 *  with the buffer the placer uses. The placement check (lib/placement-check.ts)
 *  reads the same blocks the placer avoids, so the two never disagree. */
export function busyBlocksOn(
  tasks: Task[],
  date: string,
  rules: { bufferMinutes?: number; avoid?: readonly AvoidWindow[] } = {}
): Block[] {
  const buffer = rules.bufferMinutes ?? 0;
  const { busy } = dayBusy(tasks, date, buffer);
  return [...busy, ...avoidOn(rules.avoid, weekdayOf(date)).map(([s, e]): Block => [s - buffer, e + buffer])];
}

/** The labelled fixed blocks on `date` (School, commitments, fixed tasks) and
 *  where they end, for a reason or an if-then cue that names a real item. */
export function fixedItemsOn(tasks: Task[], date: string): { label: string; start: number; end: number }[] {
  const out: { label: string; start: number; end: number }[] = [];
  for (const t of tasks) {
    if (t.date !== date || t.source === "canvas" || t.completed) continue;
    const start = toMinutes(t.time);
    if (start === null) continue;
    if (isSchoolBlock(t)) {
      const parsed = schoolEndFromNotes(t.notes);
      out.push({ label: "school", start, end: parsed !== null && parsed > start ? parsed : start + SCHOOL_FALLBACK_MIN });
    } else if (isBusyBlock(t)) {
      out.push({ label: t.title.trim(), start, end: schoolEndFromNotes(t.notes)! });
    } else if (commitmentOf(t) === "fixed" && !t.planId) {
      out.push({ label: t.title.trim(), start, end: start + STEP_BLOCK_MIN });
    }
  }
  return out.sort((a, b) => a.end - b.end);
}

/** True when date/time is before `now` (student's local wall clock). */
export function isBeforeNow(date: string, time: string, now: { date: string; minutes: number }): boolean {
  if (date !== now.date) return date < now.date;
  const m = toMinutes(time);
  return m === null || m < now.minutes;
}
