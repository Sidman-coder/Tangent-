// Pure helpers for the Canvas feed sync (lib/canvas-ics.ts), kept apart so
// they can be tested without the store.

import type { Task } from "./types";

/** The event's link as text. node-ical gives URL as `{ params, val }` like
 *  SUMMARY, and `String()` of that was "[object Object]" on every Canvas task
 *  (review 2026-11-28). */
export function canvasEventUrl(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && typeof (value as { val?: unknown }).val === "string") return (value as { val: string }).val.trim();
  return "";
}

/** A Canvas task saved with the broken "[object Object]" link. */
export function hasBrokenCanvasLink(task: Pick<Task, "resources">): boolean {
  return (task.resources ?? []).some((r) => String(r.url).includes("[object"));
}

/** Extra copies of one Canvas event (same externalId and day) to remove,
 *  keeping one: the done copy if any, else the first. Review 2026-11-28 found
 *  21 such groups (one assignment six times). */
export function duplicateCanvasIds(tasks: readonly Pick<Task, "id" | "externalId" | "date" | "completed">[]): string[] {
  const groups = new Map<string, Pick<Task, "id" | "completed">[]>();
  for (const t of tasks) {
    if (!t.externalId) continue;
    const key = `${t.externalId}|${t.date}`;
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }
  const extra: string[] = [];
  for (const list of Array.from(groups.values())) {
    if (list.length < 2) continue;
    const keep = list.find((t) => t.completed) ?? list[0];
    for (const t of list) if (t !== keep) extra.push(t.id);
  }
  return extra;
}

/** Bug bash K3: the unique index from migration 20261128000000 (one task per
 *  feed event and day) stopped a second copy. */
export function isCanvasEventConflict(error: { code?: string; message?: string }): boolean {
  return error.code === "23505" && (error.message ?? "").includes("tasks_user_external_date_uidx");
}
