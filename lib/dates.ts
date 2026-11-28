/** YYYY-MM-DD in local time */
export function toYMD(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getMonthGrid(year: number, monthIndex: number): Date[] {
  const first = new Date(year, monthIndex, 1);
  const startPad = first.getDay(); // 0 Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Date[] = [];
  for (let i = 0; i < startPad; i++) {
    const d = new Date(year, monthIndex, -startPad + i + 1);
    cells.push(d);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(year, monthIndex, d));
  }
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1];
    cells.push(new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1));
  }
  return cells;
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "14:05" -> "2:05 PM". Falls back to the raw input if it isn't HH:MM. */
export function formatTime12(t: string): string {
  const [hStr, mStr] = t.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export const DEFAULT_TIMEZONE = "America/New_York";

/** True for a timezone name Intl accepts (e.g. "America/Chicago"). */
export function isValidTimezone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== "string" || !timeZone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** A Canvas deadline (or anything due at 11:59 PM) is a due date, not a time. */
/** An all-day event from an imported calendar file. Task has no all-day
 *  field yet, so the import (components/settings/CalendarImport.tsx) stores
 *  09:00 with an "All day" note; review 2026-11-28 found SAT, MATHCOUNTS and
 *  others showing "9:00 AM". Read the note until a real column exists. */
export function isAllDayTask(task: { notes?: string | null; time?: string | null }): boolean {
  // Only while it still has the import's 09:00 placeholder: once the student
  // gives it a time (TEDx moved to 4 PM, live 2026-11-28), that time shows.
  return /^All day\b/.test(task.notes ?? "") && (task.time ?? "09:00") === "09:00";
}

export function isDueOnly(task: { source?: string | null; time?: string | null }): boolean {
  return task.source === "canvas" || task.time === "23:59";
}
