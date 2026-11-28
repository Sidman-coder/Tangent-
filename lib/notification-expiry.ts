// Review 2026-11-28: the live bell held 49 notifications, all unread: 15
// copies of "Good morning. Here is your day. Priority: Check your tasks.", a
// "Move it to today at 2:00 PM" still offered at 3 PM, and overdue alerts from
// two weeks before. Notifications now expire. Pure; the route dismisses the
// ids this returns, so the list and the unread badge agree.

import type { Notification } from "@/lib/types";

/** Alerts older than this are history, not news. Questions are kept: each set is a conversation. */
export const NOTIFICATION_DAYS = 3;

const EMPTY_BRIEF = /^Here is your day\.\s*Priority: Check your tasks\.?$/;

/** The day and minute-of-day of `now` in the student's zone. */
function localNow(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export function expiredNotificationIds(list: readonly Notification[], now: Date, timeZone: string): string[] {
  const here = localNow(now, timeZone);
  const out = new Set<string>();
  let newestBrief: Notification | null = null;
  let newestSummary: Notification | null = null;
  for (const n of list) {
    const data = (n.actionData ?? {}) as { kind?: string; suggestedDate?: string; suggestedTime?: string };
    if (data.kind === "questions") continue;
    const ageDays = (now.getTime() - (Date.parse(n.timestamp) || now.getTime())) / 86_400_000;
    if (ageDays > NOTIFICATION_DAYS) {
      out.add(n.id);
      continue;
    }
    if (n.type === "daily_brief") {
      // Nothing to say, or not the latest brief: gone.
      if (EMPTY_BRIEF.test((n.body ?? "").trim())) out.add(n.id);
      else if (!newestBrief || n.timestamp > newestBrief.timestamp) {
        if (newestBrief) out.add(newestBrief.id);
        newestBrief = n;
      } else out.add(n.id);
      continue;
    }
    // "2 things are overdue" is a summary of the whole list, not one task:
    // the newest replaces the rest (live 2026-11-28 showed three at once).
    if (n.type === "overdue_task" && !(n.actionData as { taskId?: unknown } | undefined)?.taskId) {
      if (!newestSummary || n.timestamp > newestSummary.timestamp) {
        if (newestSummary) out.add(newestSummary.id);
        newestSummary = n;
      } else out.add(n.id);
      continue;
    }
    // A move into a slot that has already started can't be taken.
    if (n.type === "reschedule_offer" && data.suggestedDate) {
      const [h, m] = (data.suggestedTime ?? "23:59").split(":").map(Number);
      const slot = (h || 0) * 60 + (m || 0);
      if (data.suggestedDate < here.date || (data.suggestedDate === here.date && slot <= here.minutes)) out.add(n.id);
    }
  }
  return Array.from(out);
}

/** A brief worth sending: not the empty fallback. */
export function briefHasContent(body: string): boolean {
  return !EMPTY_BRIEF.test(body.trim());
}
