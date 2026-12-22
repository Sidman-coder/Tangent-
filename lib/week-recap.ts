// "Your week" on Home: what got done, and what slipped and got a new time
// instead of getting dropped. Counted from the student's own tasks and change
// records, never estimated.

import { isOnboardingSchoolTask } from "./school-block";
import { isBusyBlock } from "./task-kind";
import { addDaysYMD } from "./time";
import { tracksCompletion } from "./urgency";
import type { Task } from "./types";

export type RecapAction = { createdAt: string; undone: boolean; moved?: number };

export type WeekRecap = {
  done: number;
  /** Everything to do that is dated this week, done or not. */
  total: number;
  percent: number;
  /** Steps given a new time this week and not undone. */
  moved: number;
};

/** The first day of the week `ymd` is in. */
export function weekStartOf(ymd: string, weekStart: 0 | 1 | 6 = 0): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return addDaysYMD(ymd, -((dow - weekStart + 7) % 7));
}

/** Null when there is nothing to say yet. `dayOf` gives an instant's date where the student is. */
export function weekRecap(
  tasks: readonly Task[],
  actions: readonly RecapAction[],
  today: string,
  opts: { weekStart?: 0 | 1 | 6; dayOf: (iso: string) => string }
): WeekRecap | null {
  const from = weekStartOf(today, opts.weekStart ?? 0);
  const to = addDaysYMD(from, 6);
  const mine = tasks.filter((t) => t.date >= from && t.date <= to && tracksCompletion(t) && !isOnboardingSchoolTask(t) && !isBusyBlock(t));
  const done = mine.filter((t) => t.completed).length;
  const moved = actions.filter((a) => !a.undone && opts.dayOf(a.createdAt) >= from).reduce((n, a) => n + (a.moved ?? 0), 0);
  if (done === 0 && moved === 0) return null;
  const total = mine.length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100), moved };
}

/** The line under the bar. */
export function recapLine({ done, total, moved }: WeekRecap): string {
  const slipped = moved === 0 ? "" : `${moved} step${moved === 1 ? "" : "s"} got a new time instead of getting dropped.`;
  if (total > 0 && done === total) return slipped ? `Everything's done. ${slipped}` : "Everything's done.";
  return slipped || `${total - done} to go.`;
}
