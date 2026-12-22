import "server-only";

// The spacing brain (lib/load.ts) wired to the signed-in student's real data:
// their tasks, their capacity and their local clock. Everything that adds work
// on the student's behalf goes through placeNewTask, so nothing lands on a day
// that's already full without saying so.

import { getAllTasks, getCapacity, getUserTimezone } from "@/lib/store";
import {
  DEFAULT_CAPACITY,
  DEFAULT_PLACEMENT_RULES,
  type Capacity,
  type PlacementRules,
  type Placement,
  type ReliefSuggestion,
  capacityOn,
  dayLoad,
  dayName,
  minutesFromNotes,
  placeTask,
  spreadSessions,
  suggestRelief,
} from "@/lib/load";
import { beforeDeadline, localNow } from "@/lib/time";
import { dayForTime } from "@/lib/clock";
import type { AvoidWindow } from "@/lib/avoid-times";
import { fallbackOpenTime } from "@/lib/schedule-slots";
import type { Task } from "@/lib/types";
import { getContextSlots } from "@/lib/context/store";
import { preferredWindows } from "@/lib/context/flow";
import { completionByHour, preferredStepSize } from "@/lib/student/observations";
import { readStepEvents } from "@/lib/student/step-events";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^\d{1,2}:\d{2}$/;

/** The rules for this student, with their preferred work times once known
 *  (the "When do you usually like to work?" answer). Never blocks placement. */
async function studentRules(): Promise<PlacementRules> {
  try {
    const slots = await getContextSlots();
    // What they said wins; otherwise the hours they actually finish things in
    // (Round 4 §3.4: steps go in the student's best hours).
    const windows = preferredWindows(slots?.global.preferredWorkTimes) ?? (await observedWindows());
    return windows ? { ...DEFAULT_PLACEMENT_RULES, preferredWindows: windows } : DEFAULT_PLACEMENT_RULES;
  } catch {
    return DEFAULT_PLACEMENT_RULES;
  }
}

/** Two-hour windows around the hours the student finishes most steps, or
 *  undefined until there's enough to say. */
async function observedWindows(): Promise<{ start: number; end: number }[] | undefined> {
  const best = completionByHour(await readStepEvents().catch(() => [])).value.best;
  const windows = best.filter((h) => h >= 6 && h <= 22).map((h) => ({ start: h * 60, end: Math.min(23 * 60, (h + 2) * 60) }));
  return windows.length ? windows : undefined;
}

/** The step size the student actually finishes, in minutes, or null. */
export async function studentStepMinutes(): Promise<number | null> {
  return preferredStepSize(await readStepEvents().catch(() => [])).value;
}

export async function studentCapacity(): Promise<{ cap: Capacity; known: boolean }> {
  const saved = await getCapacity();
  return { cap: saved ?? DEFAULT_CAPACITY, known: saved !== null };
}

export async function studentNow() {
  return localNow(await getUserTimezone());
}

/**
 * When a new task should happen.
 * - day and time both said: exactly that.
 * - only a day: that day, at its first open time after school; a warning if
 *   it pushes the day over the student's usual load.
 * - neither: the lightest day with room before the deadline (or within the
 *   next week), at its first open time.
 */
export async function placeNewTask(input: {
  date?: string | null;
  time?: string | null;
  deadline?: string | null;
  notes?: string;
}): Promise<Placement> {
  const date = input.date && YMD.test(input.date) ? input.date : null;
  const time = input.time && HHMM.test(input.time) ? input.time.padStart(5, "0") : null;
  if (date && time) return { date, time };

  // Beta feedback, Dec 2026: "robotics 4:30 to 6:30" names a time and no day.
  // The time used to be dropped here and a free slot picked instead. A time the
  // student gave is kept; only the day is worked out.
  if (time) return { date: dayForTime(await studentNow(), time), time };

  const [tasks, { cap }, now, rules] = await Promise.all([getAllTasks(), studentCapacity(), studentNow(), studentRules()]);
  const minutes = minutesFromNotes(input.notes) ?? undefined;

  if (date) {
    const placed = placeTask(tasks, { now, cap, minutes, earliest: date, latest: date, rules });
    const over = dayLoad(tasks, date) + (minutes ?? 45) > capacityOn(date, cap);
    return {
      date,
      // Bug bash K21: a full day gets its first free slot, not 4:00 PM on top of it.
      time: placed?.time ?? fallbackOpenTime(tasks, date, date === now.date ? now.minutes + 60 : 0, minutes ?? 45, rules) ?? "16:00",
      note: over ? `Heads up: ${dayName(date)} is now over your usual load.` : undefined,
    };
  }

  const deadline = input.deadline && YMD.test(input.deadline) ? input.deadline : null;
  // Work for something due on a day is done before that day, even when no
  // slot fits (bug bash K7: the fallback was tomorrow, the test day itself).
  const { latest, fallback } = beforeDeadline(now.date, deadline);
  return (
    placeTask(tasks, { now, cap, minutes, latest, rules }) ?? {
      date: fallback,
      time: fallbackOpenTime(tasks, fallback, fallback === now.date ? now.minutes + 60 : 0, minutes ?? 45, rules) ?? "16:00",
    }
  );
}

/** One suggested move if the next week has an overloaded day, else null.
 *  Never applied here: the student accepts it (/api/reschedule, with Undo). */
export async function reliefSuggestion(): Promise<ReliefSuggestion | null> {
  try {
    const [tasks, { cap }, now] = await Promise.all([getAllTasks(), studentCapacity(), studentNow()]);
    return suggestRelief(tasks, { now, cap });
  } catch (e) {
    console.warn("[spacing] reliefSuggestion:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** A plan's evenly spaced session dates, moved off heavy days and given real
 *  open times (lib/load.ts spreadSessions). Same length and order as `dates`. */
export async function spreadPlanDates(
  dates: string[],
  projectId?: string | null,
  /** Round 6: typed busy times, and the last day a session may use (before a deadline). */
  limits: { avoid?: readonly AvoidWindow[]; lastDate?: string; windows?: { start: number; end: number }[] | null; vary?: boolean } = {}
): Promise<{ date: string; time: string; note?: string }[]> {
  const [tasks, { cap }, now, base] = await Promise.all([getAllTasks(), studentCapacity(), studentNow(), studentRules()]);
  let rules = limits.avoid?.length ? { ...base, avoid: limits.avoid } : base;
  // Round 7 Phase 4: the hours the student just said work beat saved or observed ones.
  if (limits.windows?.length) rules = { ...rules, preferredWindows: limits.windows };
  return spreadSessions(tasks, dates, { now, cap, rules, projectId, lastDate: limits.lastDate, vary: limits.vary });
}

/** Round 6: what the placement check needs, read once: the student's tasks,
 *  capacity, local now and placement rules. */
export async function placementContext(): Promise<{ tasks: Task[]; cap: Capacity; now: { date: string; minutes: number }; rules: PlacementRules }> {
  const [tasks, { cap }, now, rules] = await Promise.all([getAllTasks(), studentCapacity(), studentNow(), studentRules()]);
  return { tasks, cap, now, rules };
}
