// Pipeline V2 (B4): adds tasks to a plan or project the student already has.
// One SMART call (feature "extendPlan") returns ONLY the new tasks given the
// existing ones (prompt: extend-plan-prompt.ts); placement goes through
// Juann's spacing brain (lib/spacing.ts spreadPlanDates, which reads
// lib/load.ts capacity and school blocks), so they fit around school and the
// student's usual load; the student context is his buildStudentContext. The
// result is a draft ChangeSet (target_plan_id, add_task ops with plan_id,
// update_plan on a rename, never create_plan) shown as a preview card headed
// "Updating ICF Prep · 6 tasks → 8 tasks". On confirm, apply adds them to the
// plan like addTasksToPlan does, with batch Undo.

import "server-only";
import type { NextResponse } from "next/server";
import { callClaude } from "../ai/call";
import { buildStudentContext } from "../ai/student-context";
import { extractStructuredJson } from "../anthropic-json";
import { inferCalendarGroup } from "../calendars";
import { placementContext, spreadPlanDates } from "../spacing";
import { getAllTasks, getPlanById, getUserTimezone } from "../store";
import { addDaysYMD, localNow, promptDateContext } from "../time";
import { minutesFromNotes } from "../load";
import { deadlineFromNotes, planConstraints, ruleWindows, type Deadline } from "../plan-constraints";
import { checkPlacement } from "../placement-check";
import { planDeadlineCap } from "../today-steps";
import { respondWithDraft } from "./drafting";
import { EXTEND_SYSTEM } from "./extend-plan-prompt";
import { applyPlacements, EXTEND_JSON_SCHEMA, extendHeader, extendOps, readExtendOutput, spacingNotes, targetDates } from "./extend-plan-core";

export type ExtendResult = { ok: true; response: NextResponse } | { ok: false; reason: "no_plan" | "call_failed" | "no_tasks"; message: string };

export async function extendPlan(planId: string, request: string, source: "typed" | "voice"): Promise<ExtendResult> {
  const plan = await getPlanById(planId);
  if (!plan) return { ok: false, reason: "no_plan", message: "I couldn't find that plan anymore." };
  const tz = await getUserTimezone();
  const today = localNow(tz).date;
  const allTasks = await getAllTasks();
  const existing = allTasks.filter((t) => t.planId === planId).sort((a, b) => a.date.localeCompare(b.date));
  const picture = await buildStudentContext({ purpose: "extend", projectId: planId, query: request }).catch(() => null);

  const listed = existing
    .slice(-40)
    .map((t) => `- ${t.completed ? "[done] " : ""}${t.title} (${t.date}${t.time ? ` ${t.time}` : ""})`)
    .join("\n");
  const user = [
    promptDateContext(tz),
    `PLAN: "${plan.title}"${plan.description ? `\nGOAL: ${plan.description.slice(0, 300)}` : ""}`,
    `ITS TASKS (${existing.length}):\n${listed || "none yet"}`,
    picture ? `STUDENT CONTEXT:\n${picture.text}` : "",
    `REQUEST:\n${request.slice(0, 1500)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await callClaude(
    "extendPlan",
    { system: EXTEND_SYSTEM, messages: [{ role: "user", content: user }] },
    { format: { type: "json_schema", schema: EXTEND_JSON_SCHEMA } }
  );
  if (!result.ok) {
    console.warn("[extend-plan] model call failed:", result.status);
    return { ok: false, reason: "call_failed", message: result.budgetExceeded ? result.error : "Sorry, I couldn't add to that plan just now." };
  }
  let out;
  try {
    out = readExtendOutput(extractStructuredJson(result.message), existing.map((t) => t.title));
  } catch {
    return { ok: false, reason: "call_failed", message: "Sorry, I couldn't add to that plan just now." };
  }
  if (out.tasks.length === 0 && !out.new_title) return { ok: false, reason: "no_tasks", message: `I didn't find anything new to add to ${plan.title}.` };

  // Juann's spacing places every task the student didn't give a day and time.
  const open = existing.filter((t) => !t.completed && t.date >= today);
  const lastDate = open.length ? open[open.length - 1].date : null;
  const targets = targetDates(out.tasks, today, lastDate);
  // Round 6 (item 2): busy times in the request and the plan's deadline are
  // hard rules here too (the request, then the plan's notes, then its own fixed item).
  const cons = planConstraints(request, today);
  let deadline: Deadline | null = cons.deadline ?? deadlineFromNotes(plan.description ?? "");
  const cap = deadline ? null : planDeadlineCap(allTasks, plan.id, today);
  if (cap) deadline = { date: addDaysYMD(cap, 1), label: "the deadline" };
  const lastDay = deadline && addDaysYMD(deadline.date, -1) >= today ? addDaysYMD(deadline.date, -1) : undefined;
  const spaced: { date: string; time: string; note?: string }[] = await spreadPlanDates(targets, plan.id, { avoid: [...cons.avoid, ...ruleWindows(cons)], lastDate: lastDay, windows: cons.windows }).catch((e) => {
    console.warn("[extend-plan] spacing failed, using target dates:", e instanceof Error ? e.message : e);
    return targets.map((date) => ({ date, time: "16:00" }));
  });
  const spacedPlaced = applyPlacements(out.tasks, spaced);
  // The placement check covers what spacing placed; a day and time the student said stay theirs.
  const pctx = await placementContext().catch(() => null);
  const checked = pctx
    ? checkPlacement(
        spacedPlaced.filter((t) => t.spacedTime).map((t) => ({ ...t, minutes: minutesFromNotes(t.notes) ?? undefined })),
        { ...pctx, rules: { ...pctx.rules, avoid: [...cons.avoid, ...ruleWindows(cons)] }, deadline }
      )
    : null;
  const placed = checked
    ? [...spacedPlaced.filter((t) => !t.spacedTime), ...checked.steps.map(({ index: _index, minutes: _minutes, ...t }) => t)]
    : spacedPlaced;
  if (placed.length === 0 && out.tasks.length > 0 && !out.new_title) return { ok: false, reason: "no_tasks", message: checked?.notes[0] ?? `I couldn't fit anything new into ${plan.title}.` };
  const calendarId = existing[0]?.calendarId ?? inferCalendarGroup(plan.title);

  const response = await respondWithDraft(
    {
      source,
      requestText: request,
      summary: "Add to plan",
      headline: extendHeader(plan.title, existing.length, placed.length),
      intent: out.tasks.length ? "add_to_plan" : "change_plan",
      targetPlanId: plan.id,
      ops: extendOps(plan.id, placed, out.new_title, calendarId),
      assumptions: [...spacingNotes(placed), ...Array.from(new Set(spaced.flatMap((s) => (s.note ? [s.note] : [])))), ...(checked?.notes ?? [])],
    },
    { text: request, today, route: "extend_plan" }
  );
  return { ok: true, response };
}
