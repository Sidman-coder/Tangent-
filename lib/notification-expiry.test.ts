// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Notification } from "./types";
// Node's native TypeScript runner needs the extension to resolve this module.
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { briefHasContent, expiredNotificationIds } from "./notification-expiry.ts";

const NOW = new Date("2026-11-28T20:00:00Z"); // 3:00 PM in New York
const TZ = "America/New_York";
const n = (id: string, over: Record<string, unknown>) => ({ id, timestamp: "2026-11-28T15:00:00Z", type: "overdue_task", title: id, body: "", read: false, dismissed: false, ...over });

test("empty briefs go, and only the newest real brief stays (review 2026-11-28)", () => {
  const list = [
    n("b1", { type: "daily_brief", body: "Here is your day. Priority: Check your tasks." }),
    n("b2", { type: "daily_brief", body: "Chem final Monday. Priority: unit 4 review.", timestamp: "2026-11-27T12:00:00Z" }),
    n("b3", { type: "daily_brief", body: "TEDx checkpoint at 4. Priority: run-through.", timestamp: "2026-11-28T12:00:00Z" }),
  ];
  assert.deepEqual(expiredNotificationIds(list as unknown as Notification[], NOW, TZ).sort(), ["b1", "b2"]);
});

test("a move into a slot that already started is gone; a later one stays", () => {
  const list = [
    n("past", { type: "reschedule_offer", actionData: { taskId: "t", suggestedDate: "2026-11-28", suggestedTime: "14:00" } }),
    n("later", { type: "reschedule_offer", actionData: { taskId: "t2", suggestedDate: "2026-11-28", suggestedTime: "18:00" } }),
    n("yesterday", { type: "reschedule_offer", actionData: { taskId: "t3", suggestedDate: "2026-11-27", suggestedTime: "18:00" } }),
  ];
  assert.deepEqual(expiredNotificationIds(list as unknown as Notification[], NOW, TZ).sort(), ["past", "yesterday"]);
});

test("alerts older than three days go; question sets never expire", () => {
  const list = [
    n("old", { timestamp: "2026-11-16T12:00:00Z" }),
    n("fresh", { timestamp: "2026-11-27T12:00:00Z" }),
    n("q", { type: "proactive_suggestion", timestamp: "2026-11-01T12:00:00Z", actionData: { kind: "questions" } }),
  ];
  assert.deepEqual(expiredNotificationIds(list as unknown as Notification[], NOW, TZ), ["old"]);
});

test("overdue summaries: only the newest stays; one-task alerts are left alone", () => {
  const list = [
    n("s1", { title: "2 things are overdue", timestamp: "2026-11-26T15:33:00Z" }),
    n("s2", { title: "2 things are overdue", timestamp: "2026-11-27T15:33:00Z" }),
    n("s3", { title: "2 things are past due", timestamp: "2026-11-28T15:33:00Z" }),
    n("one", { title: "Still open: TEDx", actionData: { taskId: "t" } }),
  ];
  assert.deepEqual(expiredNotificationIds(list as unknown as Notification[], NOW, TZ).sort(), ["s1", "s2"]);
});

test("the fallback brief has nothing to say", () => {
  assert.equal(briefHasContent("Here is your day. Priority: Check your tasks."), false);
  assert.equal(briefHasContent("Chem final Monday. Priority: unit 4 review."), true);
});
