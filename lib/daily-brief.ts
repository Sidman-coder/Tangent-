// Shared by both ways a "Daily Brief" notification gets created:
//  - app/api/daily-brief/route.ts        — the on-demand "Today's Summary" button
//    (Bell panel), calls the Messages API directly since a student clicking a
//    button wants an immediate result.
//  - app/api/cron/daily-brief/route.ts   — the scheduled brief that aggregates the
//    student's saved brief-sources config, calls the Batch API since it's a
//    non-interactive overnight job.
// Both paths publish through publishDailyBrief so there's one notification-creation
// path, not two, and the Bell only ever shows one pinned "daily_brief" per day.

import { sayPastDue } from "@/lib/past-due";
import { tracksCompletion } from "@/lib/urgency";
import { isBusyBlock } from "@/lib/schedule-slots";
import {
  addNotification,
  dismissNotification,
  getAllTasks,
  getNotifications,
  getBriefConfig,
  getPendingBriefBatch,
  getUserTimezone,
  setPendingBriefBatch,
} from "@/lib/store";
import { addDaysYMD, currentInstant, getUserToday } from "@/lib/time";
import type { Notification } from "@/lib/types";
import { briefHasContent } from "@/lib/notification-expiry";
import { extractStructuredJson } from "@/lib/anthropic-json";
import { studentFactsText } from "@/lib/ai/student-context";
import { busyText, timeForModel } from "@/lib/student/busy-lines";
import { modelParams } from "@/lib/ai/models";
import { submitMessageBatch, getBatchStatus, fetchBatchResults } from "@/lib/anthropic-batch";
import { checkStaleItems, fetchRSSSummary, summarizeManualUrl, generateBriefNarration } from "@/lib/brief-sources";

export const DAILY_BRIEF_SCHEMA = {
  type: "object",
  properties: {
    greeting: { type: "string" },
    summary: { type: "string" },
    topPriority: { type: "string" },
    suggestion: { type: "string" },
    overdueAlert: { type: ["string", "null"] },
  },
  required: ["greeting", "summary", "topPriority", "suggestion", "overdueAlert"],
  additionalProperties: false,
} as const;

export type DailyBrief = {
  greeting: string;
  summary: string;
  topPriority: string;
  suggestion: string;
  overdueAlert: string | null;
};

export const DEFAULT_DAILY_BRIEF: DailyBrief = {
  greeting: "Good morning.",
  summary: "Here is your day.",
  topPriority: "Check your tasks.",
  suggestion: "Stay focused.",
  overdueAlert: null,
};

export async function publishDailyBrief(brief: DailyBrief): Promise<Notification | null> {
  // Review 2026-11-28: 15 copies of the empty fallback ("Here is your day.
  // Priority: Check your tasks.") had piled up. Nothing to say: no brief.
  // A new brief replaces the last one instead of stacking under it.
  // Bug bash K24: the model may still write "overdue"; students see "past due".
  brief = {
    ...brief,
    greeting: sayPastDue(brief.greeting),
    summary: sayPastDue(brief.summary),
    topPriority: sayPastDue(brief.topPriority),
    suggestion: sayPastDue(brief.suggestion),
    overdueAlert: brief.overdueAlert === null ? null : sayPastDue(brief.overdueAlert),
  };
  const body = `${brief.summary} Priority: ${brief.topPriority}`;
  if (!briefHasContent(body)) return null;
  const previous = (await getNotifications().catch(() => [])).filter((n) => n.type === "daily_brief");
  await Promise.all(previous.map((n) => dismissNotification(n.id).catch(() => null)));
  return await addNotification({
    type: "daily_brief",
    title: brief.greeting,
    body,
    actionLabel: "View full brief",
    actionData: { brief },
  });
}

const DAILY_BRIEF_BATCH_CUSTOM_ID = "daily-brief";

const DAILY_BRIEF_SYSTEM_PROMPT = `Generate a concise daily brief for the user. Sound like a smart personal assistant, not a chatbot. Be specific to their actual schedule and to the external source material below, if any. No filler phrases. Direct and useful.

The greeting is one sentence referencing something specific about their day. The summary is 2 to 3 sentences covering what matters most today, weaving in relevant source material if any was provided. topPriority is the single most important thing to focus on. suggestion is one specific time-based suggestion based on their schedule and preferences. overdueAlert mentions past-due items only if there are any, otherwise null; when it gives a number, use exactly the Past due count given. Always say "past due", never "overdue".`;

async function buildBriefContext(): Promise<string> {
  const tasks = await getAllTasks();
  const userContext = await studentFactsText("brief");
  const config = await getBriefConfig();
  const timeZone = await getUserTimezone();
  const now = currentInstant();
  const today = getUserToday(timeZone, now);
  const tomorrow = addDaysYMD(getUserToday(timeZone, now), 1);

  // The School block is the timetable, not a task: it made "0 of 2 complete".
  const todayTasks = tasks.filter((t) => t.date === today && !isBusyBlock(t));
  const tomorrowTasks = tasks.filter((t) => t.date === tomorrow && !isBusyBlock(t));
  // Same overdue rule as Today and every widget (lib/urgency.ts), so the brief
  // never says "seven overdue" while Home says five.
  const overdueTasks = tasks.filter((t) => !t.completed && t.date < today && tracksCompletion(t));
  const completedToday = todayTasks.filter((t) => t.completed);

  // Deterministic + cheap source gathering (zero or low AI cost) via the existing,
  // already-built lib/brief-sources.ts functions, keyed off the student's saved
  // BriefConfig (app/api/brief-config/route.ts, "Brief" tab in the AI console).
  const staleItems = checkStaleItems(tasks);
  const feedHeadlines: Record<string, string[]> = {};
  const manualSummaries: string[] = [];
  for (const source of config?.sources ?? []) {
    if (source.type === "rss" && source.url) {
      feedHeadlines[source.label] = await fetchRSSSummary(source.url);
    } else if (source.type === "manual_url" && source.url) {
      const summary = await summarizeManualUrl(source.url);
      if (summary) manualSummaries.push(`${source.label}: ${summary}`);
    }
    // "stale_check" sources need no per-source fetch — checkStaleItems(tasks) above
    // already covers staleness for all tasks regardless of how many stale_check
    // sources are configured.
  }
  const sourceNarration = await generateBriefNarration({ staleItems, feedHeadlines, manualSummaries });

  return `
Date: ${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone })}
Time: ${now.toLocaleTimeString("en-US", { timeZone })}

Today's tasks (${todayTasks.length} total, ${completedToday.length} done):
${todayTasks.map((t) => `-${timeForModel(t) || ` ${t.time}`} ${t.title} [${t.completed ? "✓" : "pending"}]`).join("\n") || "Nothing scheduled"}

Tomorrow:
${tomorrowTasks.map((t) => `-${timeForModel(t) || ` ${t.time}`} ${t.title}`).join("\n") || "Nothing scheduled yet"}

${busyText(tasks, today, tomorrow) || "No other commitments today or tomorrow."}

Past due (${overdueTasks.length}):
${overdueTasks.slice(0, 5).map((t) => `- ${t.date} ${t.title}`).join("\n") || "None"}

About this user:
${userContext}

External sources today:
${sourceNarration || "No sources configured, or nothing new since last check."}
  `.trim();
}

/**
 * Submits a Batch request for today's Daily Brief and records it as pending.
 * Does not wait for the result — Vercel Cron functions can't stay alive for the
 * batch's typical turnaround (minutes to a couple hours, up to 24h max). Call
 * pollPendingBriefBatch() on a later tick to finalize it into a notification.
 */
export async function submitDailyBriefBatch(): Promise<{ batchId: string }> {
  const briefContext = await buildBriefContext();
  const batchId = await submitMessageBatch([
    {
      custom_id: DAILY_BRIEF_BATCH_CUSTOM_ID,
      params: {
        ...modelParams("dailyBrief", { format: { type: "json_schema", schema: DAILY_BRIEF_SCHEMA } }),
        system: [{ type: "text", text: DAILY_BRIEF_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: briefContext }],
      },
    },
  ]);
  await setPendingBriefBatch({ batchId, submittedAt: new Date().toISOString() });
  return { batchId };
}

export type PollBriefBatchResult = {
  checked: boolean;
  finalized: boolean;
  notification?: Notification;
  error?: string;
};

/**
 * Checks whether a previously-submitted Daily Brief batch has finished, and if so,
 * publishes the same pinned "daily_brief" notification the on-demand button
 * produces (via publishDailyBrief) and clears the pending state. Cheap to call
 * often — it's a no-op when there's nothing pending. app/api/cron/proactive/route.ts
 * calls this on every tick (its cadence is more frequent than the brief's) so a
 * finished batch gets turned into a notification the same day it was submitted.
 */
export async function pollPendingBriefBatch(): Promise<PollBriefBatchResult> {
  const pending = await getPendingBriefBatch();
  if (!pending) return { checked: false, finalized: false };

  let status;
  try {
    status = await getBatchStatus(pending.batchId);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    console.error("[daily-brief] pollPendingBriefBatch status check failed:", message);
    return { checked: true, finalized: false, error: message };
  }

  if (status.processing_status !== "ended") {
    return { checked: true, finalized: false };
  }

  await setPendingBriefBatch(null);

  if (!status.results_url) {
    return { checked: true, finalized: false, error: "Batch ended without a results_url" };
  }

  const results = await fetchBatchResults(status.results_url);
  const mine = results.find((r) => r.custom_id === DAILY_BRIEF_BATCH_CUSTOM_ID);

  if (!mine || mine.result.type !== "succeeded") {
    const error = mine ? mine.result.type : "custom_id not found in batch results";
    console.error("[daily-brief] Batch did not succeed:", error);
    return { checked: true, finalized: false, error };
  }

  let brief: DailyBrief = DEFAULT_DAILY_BRIEF;
  try {
    brief = extractStructuredJson<DailyBrief>(mine.result.message);
  } catch (e) {
    console.error("[daily-brief] Brief parsing failed:", e instanceof Error ? e.message : e);
  }

  const notification = (await publishDailyBrief(brief)) ?? undefined;
  return { checked: true, finalized: true, notification };
}
