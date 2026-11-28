// Review 2026-11-28: the AI's week view left out every busy block except
// School (buildStudentContext lists only work), so "when am I free on
// Wednesday?" answered "free from 5" over soccer practice 5-7. These lines
// give it the student's other commitments. Pure, so it can be tested.

import type { Task } from "@/lib/types";
import { isBusyBlock, isSchoolBlock, schoolEndFromNotes } from "@/lib/schedule-slots";
import { formatTime12, isAllDayTask } from "@/lib/dates";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function weekday(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function clock(minutes: number): string {
  return formatTime12(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
}

/** "- 2026-12-02 (Wed) 5:00 PM–7:00 PM: Soccer practice" for each busy block
 *  (not School, which has its own line) from `from` to `to`, in time order. */
export function busyLines(tasks: readonly Task[], from: string, to: string, max = 20): string[] {
  return tasks
    .filter((t) => !t.completed && t.date >= from && t.date <= to && isBusyBlock(t) && !isSchoolBlock(t))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .slice(0, max)
    .map((t) => {
      const end = schoolEndFromNotes(t.notes);
      const when = isAllDayTask(t) ? "all day" : `${formatTime12(t.time)}${end !== null ? `–${clock(end)}` : ""}`;
      return `- ${t.date} (${weekday(t.date)}) ${when}: ${t.title}`;
    });
}

/** How a task's time reads to the model: all-day events aren't at 9:00, and
 *  11:59 PM is a due time, not a time anything happens. */
export function timeForModel(t: Pick<Task, "time" | "notes">): string {
  if (isAllDayTask(t)) return " (all day)";
  return t.time && t.time !== "23:59" ? ` ${t.time}` : "";
}
