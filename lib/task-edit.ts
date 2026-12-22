// Changing a task's name, day, start or end from its sheet (beta feedback, Dec
// 2026: "hard to change the time on the website"). Pure, so the sheet and the
// API share one set of rules.
//
// Where the end lives: School and weekly commitments keep it in their
// "Until 3:00 PM" note (lib/schedule-slots.ts reads it); everything else keeps
// a length in minutes (durationMin).

import { formatTime12 } from "./dates";
import { schoolEndFromNotes, toMinutes } from "./schedule-slots";
import { MIN_DURATION_MIN } from "./task-span";
import { taskEndTime } from "./task-when";
import type { Task } from "./types";

export type TaskEdit = {
  title?: string;
  date?: string;
  /** "HH:MM", or "" for no set time. */
  time?: string;
  /** "HH:MM"; null clears the end. */
  endTime?: string | null;
};

/** "one" changes this day only; "all" changes every one in the series. */
export type EditScope = "one" | "all";

export type EditFields = Partial<Pick<Task, "title" | "date" | "time" | "notes" | "allDay">> & { durationMin?: number | null };

const UNTIL = /until\s+\d{1,2}:\d{2}\s*[ap]\.?\s*m\.?/i;

/** Canvas owns its due dates: the next sync would put them back. */
export function canEditTask(task: Pick<Task, "source">): boolean {
  return task.source !== "canvas";
}

export function isSeries(task: Pick<Task, "recurring">): boolean {
  return Boolean(task.recurring?.parentId);
}

function hhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Minutes from start to end; null when either is missing. An evening start with
 *  an early-morning end runs past midnight ("11 PM to 1 AM"). */
export function clockLength(start: string, end: string): number | null {
  const [a, b] = [toMinutes(start), toMinutes(end)];
  if (a === null || b === null) return null;
  return b <= a && a >= 18 * 60 && b <= 6 * 60 ? b + 24 * 60 - a : b - a;
}

/** The end to suggest when only the start moves: the same length as before. */
export function shiftedEnd(oldStart: string, oldEnd: string | null, newStart: string): string | null {
  const length = oldEnd ? clockLength(oldStart, oldEnd) : null;
  const start = toMinutes(newStart);
  if (length === null || start === null || length <= 0) return oldEnd;
  const end = start + length;
  // Only an evening start may run into the next morning.
  return end >= 24 * 60 && (start < 18 * 60 || end - 24 * 60 > 6 * 60) ? "23:59" : hhmm(end % (24 * 60));
}

/**
 * The columns an edit writes, or what's wrong with it in words a student can
 * act on. Only fields that really change are returned.
 */
export function editFields(task: Task, edit: TaskEdit, scope: EditScope = "one"): { fields: EditFields } | { error: string } {
  if (!canEditTask(task)) return { error: "This comes from Canvas, so its date changes there." };
  const fields: EditFields = {};

  if (edit.title !== undefined) {
    const title = edit.title.trim();
    if (!title) return { error: "Give it a name." };
    if (title !== task.title) fields.title = title;
  }
  // One date can't apply to a whole series; each one keeps its own day.
  if (edit.date !== undefined && edit.date !== task.date && scope === "one") fields.date = edit.date;

  const time = edit.time ?? task.time;
  if (edit.time !== undefined && edit.time !== task.time) fields.time = edit.time;
  if (edit.time && task.allDay) {
    fields.allDay = false;
    fields.time = edit.time;
  }

  const hasNoteEnd = schoolEndFromNotes(task.notes) !== null;
  const wasEnd = taskEndTime(task);
  const end = edit.endTime === undefined ? (hasNoteEnd ? wasEnd : undefined) : edit.endTime;
  if (end) {
    if (toMinutes(time) === null) return { error: "Pick a start time first." };
    const length = clockLength(time, end);
    if (length === null || length <= 0) return { error: "The end has to be after the start." };
    if (length < MIN_DURATION_MIN) return { error: `Make it at least ${MIN_DURATION_MIN} minutes.` };
    if (hasNoteEnd) {
      if (end !== wasEnd) fields.notes = (task.notes ?? "").replace(UNTIL, `Until ${formatTime12(end)}`);
    } else if (length !== task.durationMin && (end !== wasEnd || fields.time !== undefined)) {
      fields.durationMin = length;
    }
  } else if (end === null && !hasNoteEnd && task.durationMin) {
    fields.durationMin = null;
  }
  return { fields };
}

/** What undo has to put back, for the same fields. */
export function priorFields(task: Task, fields: EditFields): EditFields {
  const prior: EditFields = {};
  if (fields.title !== undefined) prior.title = task.title;
  if (fields.date !== undefined) prior.date = task.date;
  if (fields.time !== undefined) prior.time = task.time;
  if (fields.notes !== undefined) prior.notes = task.notes;
  if (fields.durationMin !== undefined) prior.durationMin = task.durationMin ?? null;
  if (fields.allDay !== undefined) prior.allDay = task.allDay;
  return prior;
}

/** Tasks that share the same old values go back in one write each. */
export function priorGroups(tasks: readonly Task[], fields: EditFields): { ids: string[]; fields: EditFields }[] {
  const groups = new Map<string, { ids: string[]; fields: EditFields }>();
  for (const t of tasks) {
    const prior = priorFields(t, fields);
    const key = JSON.stringify(prior);
    const g = groups.get(key);
    if (g) g.ids.push(t.id);
    else groups.set(key, { ids: [t.id], fields: prior });
  }
  return Array.from(groups.values());
}
