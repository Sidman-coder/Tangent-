// FUTURE CONSIDERATION (not yet implemented):
// A semester/course data model and a historical-duration-based time
// estimator are being evaluated as deterministic/statistical alternatives
// to LLM-based date reasoning and time estimation. Do not build until
// a concrete data source (e.g. Canvas or manual course entry) exists.

// NOTE: Anthropic free tier has 8000 output tokens per minute limit
// To increase limits go to console.anthropic.com/settings/billing
// Add credits to advance to next tier with higher rate limits
// Current tier limits cause 429 errors on large plan generations
//
// This is the shared voice-command handler, factored out of app/api/voice/route.ts
// so both the pen/text pipeline and the browser hold-to-record endpoint
// (app/api/voice-browser/route.ts) call the exact same downstream logic —
// Next.js route files may only export HTTP method handlers, so this can't
// live in route.ts itself.
import { answeredEndDate, withoutFrequencies } from "@/lib/timeframe";
import { NextResponse } from "next/server";
import { inferCalendarGroup, parseCalendarGroup } from "@/lib/calendars";
import { addTasksToPlan } from "@/lib/store";
import { addTask, addPlanWithTasks, addRecurringTask, completeTask, deleteTask, updateTask, addVoiceLog, getAppState, getAllTasks, getCalendars, moveTasksToCalendar, getTasksMatchingFilter, getContextAsString, recordAction, addPendingConfirmation, getUserTimezone, getAllPlans, getPlanById } from "@/lib/store";
import { addDaysYMD, localNow, promptDateContext, singleRelativeDay, ymdFromParts } from "@/lib/time";
import type { Plan, Task, TaskKind } from "@/lib/types";
import { findMonthDates, upcomingRange, upcomingYmd } from "@/lib/upcoming-date";
import { agentToolsFor, runVoiceAgentToolLoop } from "@/lib/voice-agent-tools";
import { extractStructuredJson } from "@/lib/anthropic-json";
import { generatePlan, isClearPlanRequest } from "@/lib/ai/plan";
import { placeNewTask, placementContext, spreadPlanDates, studentStepMinutes } from "@/lib/spacing";
import { daysLabel, deadlineFromNotes, deadlineNote, fitDays, fitHard, pickedTimesNote, planConstraints, ruleWindows, stretchNote, studentSide, type Deadline } from "@/lib/plan-constraints";
import { checkPlacement, dayItems, shortDate } from "@/lib/placement-check";
import { ifThenLine, stepTitle } from "@/lib/if-then";
import { planDeadlineCap } from "@/lib/today-steps";
import { ROUND_ONE_COPY, capMinutes, roundDates, roundLine, statedCapacity } from "@/lib/rounds";
import { capacityText, studentWords } from "@/lib/conversation/state";
import { minutesFromNotes, PACKED_NOTE } from "@/lib/load";
import { buildStudentContext } from "@/lib/ai/student-context";
import { briefAssumptions, briefNotes, readBrief } from "@/lib/ai/plan-brief";
import { briefGuidance, buildPlanBrief, type PlanBrief } from "@/lib/ai/plan-brief-call";
import { PLAN_GUARD } from "@/lib/ai/plan-guard-config";
import { alignSteps, claimCheck, finalReason, followBrief, generaliseTasks, isGenericTitle, plainWhy, repeatSwaps, whyMismatch, type ClaimFacts } from "@/lib/ai/plan-guard";
import { datesBetween, weekSummary } from "@/lib/ai/week-summary";
import { becauseLine } from "@/lib/because";
import { freshLines, freshText, oncePerBrief } from "@/lib/conversation/repeats";
import { groundedSaid, honestSaid } from "@/lib/said";
import { resolvePlanTitle } from "@/lib/plan-title";
import { perfCount, perfSpan, withPerfTrace } from "@/lib/perf";
import type Anthropic from "@anthropic-ai/sdk";
import { callClaude, recordUsage } from "@/lib/ai/call";
import { layeredSystem } from "@/lib/ai/cache";
import { matchTask, routeCommand, ROUTES, type FastRoute } from "@/lib/ai/router";
import { getRequestContext, setAiRoute } from "@/lib/request-context";
import { formatTime12 } from "@/lib/dates";
import { TANGENT_PIPELINE_V2 } from "@/lib/pipeline/flags";
import { logEvent } from "@/lib/pipeline/events";
import { respondWithDraft } from "@/lib/pipeline/drafting";
import { planOps, taskOp } from "@/lib/pipeline/draft";
import { dayName, resolveDayMoves } from "@/lib/pipeline/step-move";
import type { ChangeSet } from "@/lib/pipeline/changeset";
import { classifyWithFallback } from "@/lib/task-kind-ai";
import { closestQuestion } from "@/lib/closest-match";
import { pickCandidates } from "@/lib/ai/pick-candidate";
import { ASK_WHICH, bulkDeleteMessage, emptiedPlans, isFullClearRequest, parseDeleteScope, planBulkDelete, planRemovalNote, titleList } from "@/lib/delete-scope";
import { asksForCalendars, makePendingQuestion, pendingQuestionCard, resolvePendingAnswer, taskCandidates, type PendingQuestion } from "@/lib/pending-question";
import { cleanTitle, hasTimeWords } from "@/lib/quick-add";
import { joinSources } from "@/lib/source-read";
import { grillAlreadyAsked } from "@/lib/context/goal-slots";

const RESOURCE_ITEM_SCHEMA = {
  type: "object",
  properties: {
    label: { type: "string" },
    url: { type: "string" },
  },
  required: ["label", "url"],
  additionalProperties: false,
} as const;

/** Shape returned by the standard single-task/command call (voiceSystemPrompt)
 *  and reused for the 429-retry call, which only ever populates a subset of it. */
const VOICE_COMMAND_SCHEMA = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: ["add_task", "complete_task", "delete_task", "add_recurring_task", "create_plan", "delete_all_tasks", "get_calendars", "move_tasks"],
    },
    response: { type: "string" },
    title: { type: "string" },
    date: { type: "string" },
    time: { type: "string" },
    calendarId: { type: "string" },
    notes: { type: "string" },
    startAction: { type: "string" },
    resources: { type: "array", items: RESOURCE_ITEM_SCHEMA },
    frequency: { type: "string", enum: ["daily", "weekly", "monthly", "yearly"] },
    startDate: { type: "string" },
    endDate: { type: ["string", "null"] },
    daysOfWeek: { type: ["array", "null"], items: { type: "integer" } },
    targetCalendarId: { type: "string" },
  },
  required: ["action", "response"],
  additionalProperties: false,
} as const;
// NOTE: intentionally has no "tasks" field and no dedicated move_tasks filter
// fields. The Anthropic API's undocumented schema-complexity ceiling ("Schema
// is too complex", 400) was empirically bisected against this exact schema:
// it is not tied to any one nested structure (a populated "tasks" array, a
// nested filter/dateRange object, and the flat "resources" array were each
// tested independently) but to the *total top-level property count* — 14
// properties (this schema, as written) succeeds; 16-17 fails regardless of
// which fields those are or how they're shaped. So move_tasks reuses the
// existing "title" field as the filter keyword and "startDate"/"endDate" as
// the filter date range instead of adding dedicated fields — see the
// move_tasks handling in handleVoiceText and the MOVE TASKS prompt section
// below. This schema also has no "tasks" field, so it can only signal plan
// intent (action: create_plan); handleVoiceText then re-enters with forcePlan to
// generate the tasks with the two-stage generator in lib/ai/plan.ts.

type DeleteMeta = { text: string; drafting: boolean; source: "typed" | "voice"; today: string };

/** ChangeSet ops are capped at 400 (lib/pipeline/changeset.ts); bigger deletes use a pending confirmation. */
const MAX_DRAFT_DELETES = 400;

/**
 * Proposes deleting these tasks and never deletes anything itself. Pipeline V2
 * drafting: a preview card of delete_task ops (one batch Undo when confirmed).
 * Otherwise a pending confirmation resolved by app/api/confirm. Either way the
 * student sees the count and up to five titles first.
 */
async function proposeDelete(
  tasks: Task[],
  meta: DeleteMeta,
  scope: { all?: boolean; label?: string } = {},
  calendar?: { tasks: Task[]; plans: Plan[] }
): Promise<NextResponse> {
  // Plans left with no tasks go too (A2): checked by default in the preview,
  // named in the confirmation text otherwise.
  const { tasks: allTasks, plans } = calendar ?? { tasks: await getAllTasks(), plans: await getAllPlans() };
  const emptied = emptiedPlans(tasks, allTasks, plans);
  const message = bulkDeleteMessage(tasks.map((t) => t.title), { ...scope, plans: emptied.map((p) => p.title) });
  const n = tasks.length;
  if (meta.drafting && n + emptied.length <= MAX_DRAFT_DELETES) {
    return respondWithDraft(
      {
        source: meta.source,
        requestText: meta.text,
        summary: scope.all ? `Clear ALL ${n} tasks from your schedule` : `Delete ${n} task${n === 1 ? "" : "s"}${scope.label ? ` matching "${scope.label}"` : ""}`,
        intent: "delete_task",
        ops: [
          ...tasks.map((t) => ({ op: "delete_task" as const, task_id: t.id })),
          ...emptied.map((p) => ({ op: "delete_plan" as const, plan_id: p.id })),
        ],
        assumptions: scope.all ? ["This removes every task on your schedule"] : [],
      },
      { text: meta.text, today: meta.today, route: scope.all ? "clear" : "delete_scope" }
    );
  }
  const planIds = emptied.map((p) => p.id);
  const pending = scope.all
    ? await addPendingConfirmation("delete_all_tasks", message, { planIds })
    : n === 1
      ? await addPendingConfirmation("delete_task", message, { taskId: tasks[0].id, title: tasks[0].title, planIds })
      : await addPendingConfirmation("delete_task", message, { taskIds: tasks.map((t) => t.id), label: scope.label ?? null, planIds });
  await addVoiceLog({ text: meta.text, response: `Awaiting confirmation to delete ${n} task(s)`, action: "confirm_required", ok: true });
  return NextResponse.json({
    ok: true,
    action: "confirm_required",
    pending: { id: pending.id, kind: pending.kind, message: pending.message },
    response: pending.message,
  });
}

/** A one-task delete's confirmation. A plan the delete leaves empty is named
 *  in the text and removed on confirm (A2), as in proposeDelete. */
async function confirmSingleDelete(found: Task) {
  const [tasks, plans] = await Promise.all([getAllTasks(), getAllPlans()]);
  const emptied = emptiedPlans([found], tasks, plans);
  return addPendingConfirmation(
    "delete_task",
    `Delete "${found.title}" from your schedule?${planRemovalNote(emptied.map((p) => p.title))}`,
    { taskId: found.id, title: found.title, planIds: emptied.map((p) => p.id) }
  );
}

/** A reply that changes nothing (a question back to the student). With a
 *  pending question (A1), the reply carries it and, when there are choices,
 *  Juann's question card with a button per choice. */
async function askBack(text: string, response: string, pending?: PendingQuestion): Promise<NextResponse> {
  await addVoiceLog({ text, response, action: "clarify", ok: true });
  if (!pending) return NextResponse.json({ ok: true, action: "clarify", response });
  if (TANGENT_PIPELINE_V2) logEvent("clarify_shown", { reason: "pending_question", options: pending.candidates.length });
  return NextResponse.json({
    ok: true,
    action: "clarify",
    response,
    pendingQuestion: pending,
    questions: pending.candidates.length ? [pendingQuestionCard(pending, response)] : undefined,
  });
}

/** "Which one?" for a delete: the candidates as buttons, held for ten minutes. */
function askWhich(
  text: string,
  response: string,
  kind: PendingQuestion["kind"],
  candidates: { id: string; title: string; hint?: string }[],
  closest?: { mention: string; note?: string }
) {
  return askBack(text, response, makePendingQuestion(kind, candidates, text, new Date(), { closest }));
}

/** Master fix B5: an answer that still doesn't place. The FAST model gets one
 *  look (its pick is only ever offered, never deleted); then the buttons stay
 *  up with "Other…" to type. It never gives up on the student. */
async function askAgain(text: string, q: PendingQuestion): Promise<NextResponse> {
  const now = new Date();
  if (q.reasked < 1 && q.candidates.length > 0) {
    const ids = await pickCandidates(q.closest ? "Delete that?" : "Which one should I delete?", text, q.candidates);
    const picked = q.candidates.filter((c) => ids?.includes(c.id));
    if (picked.length === 1) {
      const others = q.candidates.filter((c) => c.id !== picked[0].id);
      const mention = text.replace(/\s+/g, " ").trim().slice(0, 40);
      return askBack(
        text,
        closestQuestion(q.kind === "task" ? "task" : "plan", "", picked[0].title),
        { ...makePendingQuestion(q.kind, [picked[0], ...others], q.request, now, { closest: { mention } }), reasked: 1 }
      );
    }
    if (picked.length > 1) {
      return askBack(text, `Did you mean these? Pick the ones to delete.`, { ...makePendingQuestion(q.kind, q.candidates, q.request, now), reasked: 1 });
    }
  }
  if (q.candidates.length === 0) {
    return askBack(text, `I couldn't tell which tasks you meant. Name them, like "my SAT tasks", or say Cancel.`, { ...q, reasked: 1 });
  }
  const fresh: PendingQuestion = { ...makePendingQuestion(q.kind, q.candidates, q.request, now), reasked: 1 };
  return askBack(
    text,
    q.reasked >= 1 ? "Pick one below, or tap Other… to type the name." : "I couldn't tell which one you meant. Pick one below, or tap Other… to type it.",
    fresh
  );
}

/**
 * The student's reply to a pending question (A1), before any routing: a
 * resolved delete goes to the delete preview (a ChangeSet with the pipeline
 * on, the confirmation otherwise); it never creates a plan or reaches a fast
 * path. Returns null for a reply that is a new request, which the caller then
 * routes as usual (the question is dropped).
 */
export async function handlePendingAnswer(text: string, q: PendingQuestion, opts: VoiceOptions = {}): Promise<NextResponse | null> {
  const answer = resolvePendingAnswer(text, q);
  const local = localNow(await getUserTimezone());
  const meta: DeleteMeta = { text: q.request || text, drafting: TANGENT_PIPELINE_V2 && opts.preview === true, source: opts.source ?? "typed", today: local.date };
  if (TANGENT_PIPELINE_V2) logEvent("pending_question_resolved", { how: answer.kind });
  switch (answer.kind) {
    case "unrelated":
      return null;
    case "cancel":
      await addVoiceLog({ text, response: "Cancelled, nothing deleted", action: "cancel", ok: true });
      return NextResponse.json({ ok: true, action: "cancelled", response: "Okay, I didn't delete anything." });
    case "unclear":
      return askAgain(text, q);
    case "closest": {
      const others = q.candidates.filter((c) => c.id !== answer.candidate.id);
      const closest = answer.note ? { mention: answer.mention, note: answer.note } : { mention: answer.mention };
      return askBack(
        text,
        closestQuestion(q.kind === "task" ? "task" : "plan", answer.mention, answer.candidate.title, answer.note),
        { ...makePendingQuestion(q.kind, [answer.candidate, ...others], q.request, new Date(), { closest }), reasked: q.reasked }
      );
    }
    case "another":
      return askBack(text, "Which should I delete? Pick one or more.", { ...makePendingQuestion(q.kind, q.candidates, q.request, new Date()), reasked: q.reasked });
    case "scope": {
      const scoped = await handleBulkDelete({ ...meta, text: `delete ${answer.words}` });
      return scoped ?? askBack(text, `I couldn't find tasks matching "${answer.words}", so I didn't delete anything.`);
    }
    case "pick": {
      const ids = new Set(answer.candidates.map((c) => c.id));
      const [tasks, plans] = await Promise.all([getAllTasks(), getAllPlans()]);
      const chosen = tasks.filter((t) => (q.kind === "plan" ? !!t.planId && ids.has(t.planId) : ids.has(t.id)));
      if (chosen.length === 0) return askBack(text, "Those are already gone, so there was nothing to delete.");
      const label = answer.candidates.length === 1 ? answer.candidates[0].title : undefined;
      if (chosen.length === 1 && q.kind === "task" && !meta.drafting) {
        const pending = await confirmSingleDelete(chosen[0]);
        await addVoiceLog({ text, response: "Awaiting confirmation to delete task", action: "confirm_required", ok: true });
        return NextResponse.json({ ok: true, action: "confirm_required", pending: { id: pending.id, kind: pending.kind, message: pending.message }, response: pending.message });
      }
      return proposeDelete(chosen, meta, { label }, { tasks, plans });
    }
  }
}

/**
 * Delete requests about more than one task (or an explicit full clear), before
 * any model call. Returns null when the text isn't one. Decided by
 * planBulkDelete (lib/delete-scope.ts): it proposes or asks, never widens.
 */
async function handleBulkDelete(meta: DeleteMeta): Promise<NextResponse | null> {
  const full = isFullClearRequest(meta.text);
  if (!full && !parseDeleteScope(meta.text)) return null;
  const [tasks, plans] = await Promise.all([getAllTasks(), getAllPlans()]);
  const plan = planBulkDelete(meta.text, tasks, full ? [] : plans);
  if (!plan) return null;
  if (plan.kind === "ask") {
    return plan.candidates?.length
      ? askWhich(meta.text, plan.message, "plan", plan.candidates, plan.closest)
      : askWhich(meta.text, plan.message, "scope", []);
  }
  if (plan.kind === "empty") {
    await addVoiceLog({ text: meta.text, response: "Nothing to clear — schedule is already empty", action: "delete_all_tasks", ok: true });
    return NextResponse.json({ ok: true, action: "delete_all_tasks", response: "Your schedule is already empty.", state: await getAppState() });
  }
  return proposeDelete(plan.tasks, meta, { all: plan.all, label: plan.label }, { tasks, plans });
}

/** School or No school (lib/calendars.ts) for a calendar the AI named, falling
 *  back to the task's own words when it named neither. */
export async function resolveCalendarId(input: string | undefined, title = ""): Promise<string> {
  return parseCalendarGroup(input) ?? inferCalendarGroup(title || input || "");
}

// ─── Deterministic intent pre-classifier ──────────────────────────────────────
// Runs before any LLM call so a recurring commitment (e.g. "soccer practice
// every Tuesday and Thursday") is never mistaken for a multi-day AI plan
// request just because it shares wording with plan-style phrasing.
function classifyIntent(text: string): 'recurring_commitment'
  | 'goal_plan' | 'single_task' | 'unclear' {
  const lower = text.toLowerCase()

  const hasDeadlineLanguage = /\bby\s+(next|this|\w+day|december|january|february|march|april|may|june|july|august|september|october|november)|\bdue\b|\bdeadline\b|\bin \d+ (days|weeks|months)\b/.test(lower)
  const hasGoalLanguage = /\bhelp me (build|learn|study|prepare|finish|write|create)\b|\bplan for\b|\bstudy plan\b|\bworkout plan\b|\bwant to (build|learn|master)\b/.test(lower)
  const hasRecurrencePattern = /\bevery (mon|tue|wed|thu|fri|sat|sun)\w*(\s+and\s+\w+)?\b|\brecurring\b|\bweekly\b(?!\s+plan)/.test(lower)
  const hasNoGoalVerb = !/\b(build|learn|study|master|write|create|finish|prepare for)\b/.test(lower)

  if (hasRecurrencePattern && hasNoGoalVerb && !hasDeadlineLanguage) {
    return 'recurring_commitment'
  }
  if (hasGoalLanguage || hasDeadlineLanguage) {
    return 'goal_plan'
  }
  if (hasRecurrencePattern) {
    return 'goal_plan' // recurring but with a goal verb, e.g. "study every day for finals"
  }
  return 'unclear'
}

/** Days of week (0=Sun … 6=Sat) mentioned by name in free text, e.g. "Tuesday and Thursday". */
function extractDaysOfWeek(text: string): number[] {
  const DAY_NAME_TO_NUM: Record<string, number> = {
    sun: 0, sunday: 0,
    mon: 1, monday: 1,
    tue: 2, tues: 2, tuesday: 2,
    wed: 3, weds: 3, wednesday: 3,
    thu: 4, thurs: 4, thursday: 4,
    fri: 5, friday: 5,
    sat: 6, saturday: 6,
  };
  const lower = text.toLowerCase();
  const found = new Set<number>();
  const dayPattern = /\b(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?)\b/g;
  let match: RegExpExecArray | null;
  while ((match = dayPattern.exec(lower)) !== null) {
    const num = DAY_NAME_TO_NUM[match[1]];
    if (num !== undefined) found.add(num);
  }
  return Array.from(found).sort((a, b) => a - b);
}

/** Deterministic (non-AI) time extraction — handles "6pm", "6:30 pm", and 24-hour "18:30". */
function extractTime(text: string): string | undefined {
  const lower = text.toLowerCase();
  const ampm = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (ampm) {
    let h = parseInt(ampm[1], 10);
    const m = ampm[2] ? parseInt(ampm[2], 10) : 0;
    if (ampm[3] === "pm" && h !== 12) h += 12;
    if (ampm[3] === "am" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const military = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (military) {
    return `${military[1].padStart(2, "0")}:${military[2]}`;
  }
  return undefined;
}

/** The activity name is whatever precedes "every" — e.g. "soccer practice" from
 *  "soccer practice every Tuesday and Thursday". */
function extractActivityName(text: string): string {
  const idx = text.search(/\bevery\b/i);
  const raw = idx !== -1 ? text.slice(0, idx) : text;
  return raw.trim().replace(/^(add|schedule|create)\s+/i, "").trim() || "Activity";
}

const SIDE_EC_KEYWORDS = /\b(sport|sports|soccer|basketball|football|baseball|tennis|swim|swimming|track|volleyball|hockey|golf|wrestling|gym|workout|fitness|hobby|hobbies|art|drawing|painting|music|guitar|piano|photograph(?:y)?|cooking|baking|gaming|dance|dancing|yoga|climbing|skiing|surfing|hiking)\b/i;

/** Keyword-based (non-AI) kind default for AI-generated plans — academic-ec unless
 *  the topic clearly matches a side-EC pattern (sports, hobby keywords). */
function inferPlanKind(topic: string): TaskKind {
  return SIDE_EC_KEYWORDS.test(topic) ? "side-ec" : "academic-ec";
}

/** Voice command prompt in cache order (lib/ai/cache.ts): the playbook is the
 *  same for every student; their memory and calendars follow; the date is last. */
async function voiceSystemPrompt(tz: string, userContext?: string): Promise<Anthropic.TextBlockParam[]> {
  const calendars = await getCalendars();
  const calendarList = calendars.map((c) => `${c.id} (${c.name})`).join(", ");
  const context = `${userContext ? `STUDENT CONTEXT (what Tangent knows about this student and their schedule):
${userContext}

Use this context to:
- Schedule tasks at times that match their preferences
- Reference their goals and commitments when relevant
- Personalize suggestions based on their patterns
- Never ask for information you already know from context

` : ""}Current calendars: ${calendarList}`;
  return layeredSystem({ playbook: VOICE_PLAYBOOK, context, volatile: promptDateContext(tz) });
}

const VOICE_PLAYBOOK = `TONE AND VOICE RULES — follow these exactly:
- Write like a smart focused personal assistant, not like an AI chatbot
- Never use filler phrases like "Certainly!", "Of course!", "Great question!", "Sure!", "Absolutely!"
- Never start a response with "I"
- Be direct and specific — say exactly what was done or found, nothing more
- Use short sentences. No corporate speak.
- When confirming a task was added say exactly what was added, nothing else
- When summarizing information be precise and factual, not enthusiastic
- Responses should feel like a text from a competent friend, not a customer service bot

WHEN A NEW TASK HAPPENS (Tangent's spacing brain places it — you don't):
- "date": only if the user named a day ("tomorrow", "friday", "oct 12"). Otherwise "".
- "time": only if the user named a time ("at 4", "7pm", "tonight"). Otherwise "".
- "endDate": if the work has a deadline ("due friday", "before thursday's test"), the deadline date. Otherwise null. Never put a deadline in "date".
- Leaving them empty is correct and expected: Tangent puts the task on the lightest day with room before the deadline, around the student's existing load (shown in their context).
- "response": say what was added, not when — Tangent adds the when.

CALENDAR AWARENESS:
The user has multiple calendars (listed after these instructions). Before adding any task you must determine which calendar it belongs to.
Default rules for calendar assignment:
- There are exactly two: cal_school (School) and cal_other (No school). cal_all is a view, never a target.
- Schoolwork (classes, homework, assignments, tests, quizzes, studying, essays, teachers) → cal_school
- Everything else (practices, clubs, extracurriculars, jobs, projects, gym, family, errands, hobbies) → cal_other
- If the user explicitly says school or no school, follow that

When adding a task always include the calendarId field in your JSON response.
When the user says "move tasks to X calendar" use the move_tasks action.
When the user says "this is for school" or "not school" use that calendar's id.
When the user asks what calendars they have, use the get_calendars action.

The student's local date and time are given at the very end. Resolve every relative date against them.

--- RECURRING COMMAND (use this when user says "every", "each", "weekly", "daily", "monthly", "every Saturday", "every Monday", "every weekday", "every day", "every week", etc.) ---
Return this exact JSON:
{"action":"add_recurring_task","title":"task title","startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD or null","frequency":"daily|weekly|monthly|yearly","daysOfWeek":[0,1,2,3,4,5,6] or null,"time":"HH:MM","response":"confirmation mentioning how many instances will be created"}

Day numbers: 0=Sunday 1=Monday 2=Tuesday 3=Wednesday 4=Thursday 5=Friday 6=Saturday

Examples:
- "every Saturday" → frequency:"weekly", daysOfWeek:[6], startDate: next Saturday from today, endDate: end of current year
- "every Saturday for 2026" → frequency:"weekly", daysOfWeek:[6], startDate:"2026-01-03", endDate:"2026-12-31"
- "every weekday" → frequency:"weekly", daysOfWeek:[1,2,3,4,5], startDate: today
- "every day" → frequency:"daily", daysOfWeek:null
- "every Monday and Wednesday" → frequency:"weekly", daysOfWeek:[1,3]
- "every month on the 15th" → frequency:"monthly", daysOfWeek:null
- If no end date specified, default endDate to December 31 of the current year

--- PLAN REQUEST (use this when user asks for a study plan, workout plan, project plan, weekly schedule, exam prep, or any multi-step goal) ---
Return this exact JSON:
{"action":"create_plan","response":"one short sentence acknowledging the goal — do not state task or session counts"}

Do NOT list tasks here. The individual tasks are generated by a dedicated planner after you return create_plan.
Use create_plan for any open-ended goal or skill the user wants to improve at or make progress on (e.g. "help me get better at chess", "help me start my history essay").

--- SINGLE TASK COMMAND (add/complete/delete one task) ---
Return this exact JSON:
{"action":"add_task"|"complete_task"|"delete_task","title":"task title","date":"YYYY-MM-DD or empty","time":"HH:MM or empty","endDate":"YYYY-MM-DD deadline or null","calendarId":"cal_school|cal_other","notes":"structured notes following the NOTES FORMAT below","startAction":"one specific concrete action under 20 words, starting with a verb","resources":[{"label":"Site — exact page title","url":"https://exact/url"}],"response":"confirmation under 15 words"}

Example:
{"action":"add_task","title":"Robotics practice","date":"2026-07-20","time":"16:00","calendarId":"cal_other","notes":"GOAL: ...","startAction":"...","resources":[],"response":"Added robotics practice."}

Another example:
{"action":"add_task","title":"Study derivatives","date":"","time":"","endDate":"2026-07-24","calendarId":"cal_school","notes":"GOAL: ...\\nFOCUS: ...\\nTIME: ...","startAction":"Open the Khan Academy derivatives unit and complete the first 3 exercises","resources":[{"label":"Khan Academy — Derivatives Intro","url":"https://www.khanacademy.org/..."}],"response":"Added a derivatives study session."}

CALENDARID — always include a "calendarId" field, following the CALENDAR AWARENESS rules above.

NOTES FORMAT — the notes field must follow this exact structure:
GOAL: One sentence — what you will have achieved by the end of this session.
FOCUS: 2 to 3 sentences — exactly what to work on, in what order, and how to approach it. Be specific to the actual topic, not generic.
TIME: One sentence — realistic time estimate and how to split it (example: 45 mins total — 20 mins reading, 25 mins practice problems).
The notes field must contain only plain readable text with no links or URLs. Never include URLs inside the notes text itself.

RESOURCES — find 2 to 3 specific pages from this approved list that best match this exact topic. Choose only the most relevant sources — do not include all of them. Use web search to find exact URLs, not homepage links:
- Khan Academy: exact unit or exercise page
- YouTube: exact video title and channel
- Coursera: exact course page
- MIT OpenCourseWare: exact lecture or problem set
- Quizlet: exact study set if one exists for this topic
- Crash Course: exact episode if one exists
- Codecademy: exact lesson if topic is programming related
- Google Scholar: exact paper if topic is research based
- Desmos: only if topic involves math graphing
Return task resources as a separate JSON array field called "resources" alongside the notes field.
Each resource must be an object with these exact fields:
{"label": "Khan Academy — Derivatives Introduction", "url": "https://www.khanacademy.org/exact/path/here"}
Never include a site if you are not certain the specific page exists and is relevant.
The resources array contains all links separately — never embed them in notes.

STARTACTION — generate a "startAction" field for every task alongside title, date, time, notes, and resources.
The startAction must be one specific concrete thing the user can do in the first 2 minutes to begin this task.
It must reference something real — a specific resource linked in the resources array, a specific page number, a specific action, or a specific tool to open.
It must be under 20 words.
It must start with a verb — Watch, Read, Open, Write, Complete, Solve, Review, Draft.
Never say "Start by" or "Begin with" — just give the direct action.

--- CLEAR SCHEDULE COMMAND (use this ONLY when the user asks to remove every task: "clear my whole schedule", "delete everything", "delete all my tasks". Never for a group of tasks like "all the SAT tasks" or "my SAT plan") ---
Return this exact JSON:
{"action":"delete_all_tasks","response":"confirmation under 15 words"}

--- GET CALENDARS (use this when the user asks what calendars exist, e.g. "what calendars do I have", "list my calendars") ---
Return this exact JSON:
{"action":"get_calendars","response":"Here are your calendars."}
Use this when you are unsure what calendars exist before assigning a task.

--- MOVE TASKS (use this when the user says "move my essays to school", "those aren't school", "move everything from last week to no school", etc.) ---
Return this exact JSON:
{"action":"move_tasks","targetCalendarId":"cal_school","title":"essay","response":"Moving essay tasks to School."}
Required fields: targetCalendarId (string — the id or exact name of the destination calendar). For move_tasks, reuse the "title" field as a keyword to match task titles, and "startDate"/"endDate" as an optional YYYY-MM-DD date range to filter by. Omit them entirely to match all tasks.

Rules:
- If no date mentioned use the student's local date (given at the end). If no time is mentioned, omit the time field (the task is untimed). Never pick a time from the current time.
- Titles are short noun phrases without lead-ins: "I have a dentists appointment" → "Dentists appointment".
- Choose recurring vs single based on whether the user says a repeating word like "every" or "each".
- Choose plan vs single based on whether the user wants a multi-step schedule (plan) or one specific task (single).
- Use delete_all_tasks ONLY for explicit clear/wipe/remove-all commands, never for deleting a single task.
- Use get_calendars when the user asks what calendars exist.
- Use move_tasks when the user asks to move, reassign, or transfer tasks to a different calendar.`;

async function findTaskByTitle(title: string) {
  const tasks = await getAllTasks();
  const n = title.trim().toLowerCase();
  if (!n) return undefined;
  return (
    tasks.find((t) => t.title.toLowerCase() === n) ??
    tasks.find((t) => t.title.toLowerCase().includes(n) || n.includes(t.title.toLowerCase()))
  );
}

const TITLED = ["add_task", "complete_task", "delete_task", "add_recurring_task"];
const TITLED_ACTIONS = new Set(TITLED);
const KNOWN_ACTIONS = new Set(TITLED.concat(["create_plan", "delete_all_tasks", "get_calendars", "move_tasks"]));

/** A FAST voiceCommand reply the handler can act on. Anything else is
 *  low-confidence and escalates to SMART once. Exported for tests. */
export function isUsableCommand(cmd: Record<string, unknown> | null): boolean {
  if (!cmd || typeof cmd.action !== "string" || !KNOWN_ACTIONS.has(cmd.action)) return false;
  if (TITLED_ACTIONS.has(cmd.action)) return typeof cmd.title === "string" && cmd.title.trim().length > 0;
  if (cmd.action === "move_tasks") return Boolean(cmd.targetCalendarId || cmd.calendarId);
  return true;
}

/** Did the student name a day? ("tomorrow", "friday", "oct 12", "10/12") */
function mentionsDay(text: string): boolean {
  return /\b(today|tonight|tomorrow|tmrw|mon(day)?|tue(s(day)?)?|wed(nesday)?|thu(rs(day)?)?|fri(day)?|sat(urday)?|sun(day)?|weekend|next week|jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?|\d{1,2}\/\d{1,2})\b/i.test(text);
}

/** Did the student give a time of day? ("at 4", "7pm", "noon", "tomorrow
 *  morning"; "after practice" doesn't count). Overnight 2: "tomorrow morning"
 *  only counted as "in the morning", so it landed at 3:30 PM. */
function mentionsTime(text: string): boolean {
  return /\b(\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)|at \d{1,2}(:\d{2})?|noon|midnight|\d{1,2}:\d{2}|morning|afternoon|evening|tonight)\b/i.test(text);
}

/** "due friday", "before the test on thursday", "by monday". */
function mentionsDeadline(text: string): boolean {
  return /\b(due|by|before|deadline)\b/i.test(text);
}

/** "today", "tomorrow" or "Fri, Oct 3", plus " at 4:00 PM" when a time is given. */
function friendlyWhen(date: string, time: string | undefined, today: string): string {
  const day =
    date === today ? "today"
    : date === addDaysYMD(today, 1) ? "tomorrow"
    : new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return time ? `${day} at ${formatTime12(time)}` : day;
}

/** Runs a no-AI route from lib/ai/router.ts. Returns null when it can't be
 *  carried out (no task by that name, or several), so the model gets a turn. */
async function runFastRoute(route: FastRoute, text: string, today: string): Promise<NextResponse | null> {
  const done = async (body: Record<string, unknown>) => {
    // Zero-cost ai_usage row so routing distribution can be reported next to model calls.
    void recordUsage({ userId: getRequestContext().userId, feature: "router", model: "none", usage: {}, durationMs: 0, route: `fast:${route.op}` });
    // Pipeline V2: fast paths stay instant (with undo); they are only counted.
    if (TANGENT_PIPELINE_V2) logEvent("request_received", { route: `fast:${route.op}`, fast: true });
    await addVoiceLog({ text, response: String(body.response ?? ""), action: String(body.action), ok: true });
    console.log("[router] fast path:", route.op);
    return NextResponse.json({ ok: true, ...body });
  };
  const confirmBody = (pending: { id: string; kind: string; message: string }) => ({
    action: "confirm_required",
    pending: { id: pending.id, kind: pending.kind, message: pending.message },
    response: pending.message,
  });

  if (route.op === "due") {
    const due = (await getAllTasks())
      .filter((t) => !t.completed && t.date >= route.start && t.date <= route.end)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const label = route.range === "week" ? "this week" : route.range;
    const shown = due.slice(0, 8).map((t) => `${t.title} (${friendlyWhen(t.date, t.time || undefined, today)})`);
    const response =
      due.length === 0 ? `Nothing due ${label}.`
      : `${due.length} due ${label}: ${shown.join("; ")}${due.length > shown.length ? `; and ${due.length - shown.length} more` : ""}.`;
    return done({ action: "list_due", response, count: due.length });
  }

  if (route.op === "add") {
    // The router keeps "I have a" and "coming up"; cleanTitle drops them. The
    // date and time the student said stand as given.
    const title = cleanTitle(route.title);
    const calendarId = inferCalendarGroup(title);
    // Same rule as the AI path below: task.time is rendered on its own.
    const task = await addTask({ title, date: route.date, time: route.time, completed: false, calendarId });
    if (task.wasDuplicate) {
      return done({ action: "add_task", task, response: `Skipped 1 duplicate (already have "${task.title}" around ${task.time}).`, state: await getAppState() });
    }
    const record = await recordAction("add_task", `Added "${task.title}"`, { addedTaskIds: [task.id] });
    return done({ action: "add_task", task, response: `Added ${title} for ${friendlyWhen(route.date, route.time, today)}.`, actionId: record.id, state: await getAppState() });
  }

  const tasks = await getAllTasks();

  if (route.op === "complete" || route.op === "uncomplete") {
    const completing = route.op === "complete";
    const found = matchTask(tasks, route.title, { prefer: (t) => t.completed !== completing, today });
    if (!found) return null;
    if (found.completed === completing) {
      return done({ action: completing ? "complete_task" : "uncomplete_task", response: `"${found.title}" is already ${completing ? "done" : "not done"}.` });
    }
    if (!completing) {
      const task = await updateTask(found.id, { completed: false });
      return done({ action: "uncomplete_task", task, response: `Marked "${found.title}" not done.`, state: await getAppState() });
    }
    const task = await completeTask(found.id);
    const record = await recordAction("complete_task", `Completed "${found.title}"`, { completedTaskId: found.id });
    return done({ action: "complete_task", task, response: `Marked "${found.title}" done.`, actionId: record.id, state: await getAppState() });
  }

  if (route.op === "delete") {
    const found = matchTask(tasks, route.title, { date: route.date, time: route.time });
    if (!found) return null;
    // Same confirmation as the model's delete_task.
    const pending = await confirmSingleDelete(found);
    return done(confirmBody(pending));
  }

  // reschedule: a change to something already on the calendar, so it's confirmed too.
  const found = matchTask(tasks, route.title, {
    date: route.fromDate,
    prefer: (t) => !t.completed && t.date >= today,
    today,
  });
  if (!found) return null;
  const date = route.date ?? found.date;
  const time = route.time ?? found.time;
  const pending = await addPendingConfirmation(
    "reschedule_task",
    `Move "${found.title}" to ${friendlyWhen(date, time || undefined, today)}?`,
    { taskId: found.id, title: found.title, date, time }
  );
  return done(confirmBody(pending));
}

/** Shared voice-command handler — used by both the pen/text pipeline (app/api/voice/route.ts)
 *  and the browser hold-to-record endpoint (app/api/voice-browser/route.ts), so the
 *  downstream Claude tool-use logic is only implemented once. */
/** Progress while a plan is generated, for callers that stream it (/api/chat). */
export type PlanProgress =
  | { type: "plan_outline"; title: string; taskCount: number }
  | { type: "plan_task"; index: number; task: { title: string; date: string; time: string } }
  /** Master fix Phase 4: a talked reply as it's written (the text so far). */
  | { type: "reply_text"; text: string }
  /** Round 5A 2.2: the real planning steps as they start ("Reading your week" …). */
  | { type: "stage"; id: PlanStage }
  /** Round 5A 2.3: the brief (goal line and each step's why) once it's decided. */
  | { type: "plan_brief"; brief: BriefView };

export type PlanStage = "week" | "facts" | "steps" | "place";

/** What the client shows of the brief (lib/ai/plan-brief-call.ts PlanBrief). */
export type BriefView = {
  goalLine: string;
  /** `because`: the fact the why used, in the student's terms (Overnight 2 Phase 3, lib/because.ts). */
  steps: { what: string; when: string; why: string; youllHave: string; because: string; ifThen?: string }[];
  dropNote: string;
  /** "What I used about you": the facts the steps lean on, in the student's words. */
  used: string[];
  /** Round 7 3.1: the approach (the formula, with an honest caveat). Shown
   *  above the brief in the existing note line (app/api/chat/route.ts grillNote). */
  approach?: string;
};

export function briefView(
  brief: PlanBrief,
  facts: readonly { id: string; text: string }[],
  weekTasks: Parameters<typeof becauseLine>[2] = []
): BriefView {
  const byId = new Map(facts.map((f) => [f.id, f.text]));
  return {
    goalLine: brief.goal_line,
    steps: brief.steps.map((s) => ({ what: s.what, when: s.when_hint, why: s.why, youllHave: s.youll_have, because: becauseLine(s.why_ref, facts, weekTasks, `${s.what} ${s.youll_have} ${brief.goal_line}`, `${s.what} ${s.youll_have}`) })),
    dropNote: brief.dropNote,
    used: brief.factIds.map((id) => byId.get(id)).filter((t): t is string => !!t),
    ...(brief.approach ? { approach: brief.approach } : {}),
  };
}

/** Every line of the brief that can quote them, with hedged answers reworded (slip 5). */
function honestView(view: BriefView, own: string): void {
  view.goalLine = honestSaid(view.goalLine, own);
  if (view.approach) view.approach = freshText(honestSaid(view.approach, own), [view.goalLine]);
  for (const s of view.steps) {
    s.why = groundedSaid(honestSaid(s.why, own), own);
    s.because = honestSaid(s.because, own);
  }
}

export type VoiceOptions = {
  forcePlan?: boolean;
  /** Pipeline V2 (B1): the student tapped "Just add one task", so the plan
   *  generator is skipped even when the words sound like a plan. */
  forceTask?: boolean;
  context?: string;
  /** Called as the plan outline and each task arrive. Nothing is saved until the end. */
  onProgress?: (event: PlanProgress) => void;
  /** The caller can show a preview card (/api/chat). With TANGENT_PIPELINE_V2
   *  on, AI-generated tasks and plans are then saved as a draft ChangeSet
   *  instead of being written; the student confirms them. Ignored when off. */
  preview?: boolean;
  /** Where the words came from, recorded on drafts and events. Defaults to
   *  "typed" when previewing, "voice" otherwise (the pen). */
  source?: "typed" | "voice";
  /** Inside a Project: new tasks and plan sessions join it instead of
   *  standing alone or starting a new plan. */
  projectId?: string;
  /** Goal for a newly created project (the plan's description). */
  projectGoal?: string;
  /** Round 5A Phase 5: ops added to a project plan's draft (the next round's
   *  line), so confirming and undoing the draft carries them too. */
  extraOps?: ChangeSet["ops"];
  /** Overnight 2 (L12): the next round's "changed because you said…" line, shown first in the draft's notes. */
  reviewNote?: string;
};

/**
 * `opts.context` is earlier conversation (e.g. a plan drafted in Plan mode) that
 * the model may draw on. It only reaches the LLM prompts — never the keyword
 * detectors, so words inside a drafted plan can't trigger a clear or a reroute.
 */
export async function handleVoiceText(
  text: string,
  opts: VoiceOptions = {}
): Promise<NextResponse> {
  // Dev-only timing (lib/perf.ts); the plan path re-enters here and joins the same trace.
  if (opts.forcePlan) perfCount("pipeline re-entries");
  return withPerfTrace(`voice pipeline "${text.slice(0, 40)}"`, () => handleVoiceTextInner(text, opts));
}

async function handleVoiceTextInner(
  text: string,
  opts: VoiceOptions
): Promise<NextResponse> {
  const withContext = (t: string) =>
    opts.context
      ? `${t}\n\nEarlier in this conversation (use it for what "it", "that", or "this plan" refers to):\n${opts.context}`
      : t;
  // Pipeline V2 (lib/pipeline). Neither does anything when the flag is off.
  const drafting = TANGENT_PIPELINE_V2 && opts.preview === true;
  // Round 5A (Sid, Q3): a plan is always a draft when the caller can preview it.
  const planDrafting = opts.preview === true;
  const received = (route: string) => {
    if (TANGENT_PIPELINE_V2) logEvent("request_received", { route, fast: false, source: opts.source ?? (opts.preview ? "typed" : "voice"), reentry: !!opts.forcePlan });
  };
  try {
    const tz = await getUserTimezone();
    const local = localNow(tz);

    // Deletes of more than one task, before the router or any model call:
    // an explicit full clear, or a named group ("all of the SAT tasks").
    // Both are proposed, never applied here (lib/delete-scope.ts).
    const deleteMeta: DeleteMeta = { text, drafting, source: opts.source ?? (opts.preview ? "typed" : "voice"), today: local.date };
    if (!opts.forcePlan) {
      const bulk = await handleBulkDelete(deleteMeta);
      if (bulk) {
        console.log("[api/voice] bulk delete request — proposing, not deleting");
        received("delete_scope");
        return bulk;
      }
    }

    // ── Deterministic intent classification — runs before any AI plan-generation path ──
    const classifiedIntent = classifyIntent(text);
    console.log("[intent] classified as:", classifiedIntent);

    if (classifiedIntent === "recurring_commitment") {
      received("recurring");
      const activityName = cleanTitle(extractActivityName(text));
      const extractedDays = extractDaysOfWeek(text);
      const daysOfWeek = extractedDays.length > 0 ? extractedDays : [1, 2, 3, 4, 5];
      const time = extractTime(text) ?? "";
      const calendarId = inferCalendarGroup(activityName);

      // Master fix B1: a recurring task is a preview too.
      if (drafting) {
        return await respondWithDraft(
          {
            source: opts.source ?? "typed",
            requestText: text,
            summary: `Add recurring '${activityName}'`,
            intent: "add_task",
            ops: [
              taskOp({
                title: activityName,
                date: local.date,
                time,
                kind: "commitment",
                calendarId,
                notes: `Recurring commitment: "${text}"`,
                repeat: { frequency: "weekly", daysOfWeek },
              }),
            ],
            assumptions: [
              ...(extractedDays.length === 0 ? ["No days given, so weekdays (Mon–Fri)"] : []),
              ...(!time ? ["No time given, so no set time"] : []),
              "Starts today and repeats until you remove it",
            ],
          },
          { text, today: local.date, route: "recurring" }
        );
      }

      const recurringTasks = await addRecurringTask(
        {
          title: activityName,
          date: local.date,
          time,
          kind: "commitment",
          completed: false,
          calendarId,
          notes: `Recurring commitment added by voice: "${text}"`,
        },
        { frequency: "weekly", daysOfWeek }
      );

      const record = await recordAction("add_recurring_task", `Added ${recurringTasks.length} recurring "${activityName}" instances`, {
        addedTaskIds: recurringTasks.map((t) => t.id),
      });

      const response = `Added "${activityName}" as a recurring commitment. Created ${recurringTasks.length} instances.`;
      await addVoiceLog({ text, response, action: "add_recurring_task", ok: true });
      console.log("[api/voice] recurring_commitment handled deterministically — instances:", recurringTasks.length);

      return NextResponse.json({
        ok: true,
        action: "add_recurring_task",
        count: recurringTasks.length,
        response,
        actionId: record.id,
        state: await getAppState(),
      });
    }

    // ── No-AI fast paths (lib/ai/router.ts) ──
    // Before the agent check: "what's due today" would otherwise start the Canvas tool loop.
    if (!opts.forcePlan) {
      const fast = routeCommand(text, tz);
      if (fast) {
        const handled = await perfSpan(`router: ${fast.op}`, () => runFastRoute(fast, text, local.date));
        if (handled) return handled;
        console.log("[router] fast path missed:", fast.op, "— asking the model");
        setAiRoute(ROUTES.fastMiss);
      }
    }
    const routeAs = (route: string) => {
      if (!getRequestContext().aiRoute) setAiRoute(route);
    };

    // Gmail / Canvas commands — routed through a genuine multi-turn Claude tool-use loop
    // so Claude can read real inbox/assignment data, then act using add_task / create_plan.
    if (agentToolsFor(text, opts)) {
      received("agent");
      routeAs(ROUTES.smart);
      console.log("[api/voice] Detected Gmail/Canvas/Calendar command — running agent tool loop");
      try {
        const result = await runVoiceAgentToolLoop(withContext(text), text, { draft: drafting });
        // Master fix B1: with a preview, what the loop would have written is a draft.
        if (result.drafted) {
          const ops = result.drafted;
          const sources = result.sourcesChecked?.filter((s) => s !== "your tasks") ?? [];
          return await respondWithDraft(
            {
              source: opts.source ?? "typed",
              requestText: text,
              summary: ops.every((o) => o.op === "update_task")
                ? `Move ${ops.length} task${ops.length === 1 ? "" : "s"} to another calendar`
                : `Add ${ops.length} task${ops.length === 1 ? "" : "s"}`,
              intent: ops.some((o) => o.op === "create_plan") ? "new_plan" : ops.every((o) => o.op === "update_task") ? "change_task" : "add_task",
              ops,
              assumptions: sources.length ? [`Based on what Tangent read in ${joinSources(sources)}`] : [],
            },
            { text, today: local.date, route: "agent" }
          );
        }
        await addVoiceLog({ text, response: result.response, action: result.action, ok: true });
        console.log("[api/voice] Agent tool loop finished — action:", result.action);
        if (result.action === "confirm_required" && result.pending) {
          return NextResponse.json({
            ok: true,
            action: "confirm_required",
            pending: result.pending,
            response: result.response,
          });
        }
        return NextResponse.json({
          ok: true,
          action: result.action,
          response: result.response,
          task: result.task,
          plan: result.plan,
          count: result.count,
          actionId: result.actionId,
          sourcesChecked: result.sourcesChecked,
          state: await getAppState(),
        });
      } catch (e) {
        const message = e instanceof Error ? e.message : "Agent tool loop failed";
        console.error("[api/voice] Agent tool loop error:", message);
        await addVoiceLog({ text, response: message, action: "error", ok: false });
        return NextResponse.json({ ok: false, error: message }, { status: 502 });
      }
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error("[api/voice] Missing ANTHROPIC_API_KEY");
      await addVoiceLog({ text, response: "Missing ANTHROPIC_API_KEY", action: "error", ok: false });
      return NextResponse.json({ ok: false, error: "Missing ANTHROPIC_API_KEY" }, { status: 401 });
    }

    const today = local.date;

    // ── Two-step plan approach (FIX 1 + FIX 2) ───────────────────────────────
    const isPlanRequest = !opts.forceTask && (opts.forcePlan || classifiedIntent === "goal_plan" || isClearPlanRequest(text) || /plan|study|workout|routine|schedule|prepare|curriculum|course|week|month|learn|guide/i.test(text));

    if (isPlanRequest) {
      received("plan");
      routeAs(ROUTES.smart);
      console.log("[api/voice] Detected plan request — using two-step approach");

      // FIX 2 — Extract date range from user text
      let startDate = today;
      let endDate = addDaysYMD(today, 7);

      // Round 7 Phase 4: dates, lengths, days and hours come from the student's
      // own words, never from Tangent's summary, assumptions or topic notes.
      const own = studentWords(text);
      // Month names, full or short ("Dec 17"), in the order said (overnight 2, lib/upcoming-date.ts).
      // "the SAT in March … It's March 13" is one date, not a range from March 1 (D62).
      const foundDates = findMonthDates(own).filter((d, _, all) => d.explicit || !all.some((o) => o.explicit && o.month === d.month));

      // A month with no year is the next one (overnight 2: "in May", said in November).
      if (foundDates.length >= 2) {
        ({ start: startDate, end: endDate } = upcomingRange(today, foundDates[0], foundDates[1]));
        console.log("[api/voice] Extracted date range from text:", startDate, "to", endDate);
      } else if (foundDates.length === 1) {
        startDate = today;
        endDate = upcomingYmd(today, foundDates[0].month, foundDates[0].day);
        console.log("[api/voice] Extracted end date only:", endDate);
      }

      // Duration word detection — overrides date extraction when explicit duration is mentioned
      // Singular and hyphenated forms count too: "2 week plan", "3-month plan".
      const durationPatterns: [RegExp, number][] = [
        [/\b((one|1|a)[- ]year|yearly|365 days)\b/i, 365],
        [/\b(half[- ]year|(6|six)[- ]months?|180 days)\b/i, 180],
        [/\b((3|three)[- ]months?|90 days|quarter)\b/i, 90],
        [/\b((2|two)[- ]months?|60 days)\b/i, 60],
        [/\b((one|1|a)[- ]month|monthly|30 days)\b/i, 30],
        [/\b((4|four)[- ]weeks?|28 days)\b/i, 28],
        [/\b((3|three)[- ]weeks?|21 days)\b/i, 21],
        [/\b((2|two)[- ]weeks?|fortnight|14 days)\b/i, 14],
        [/\b((one|1|a)[- ]week|weekly|7 days)\b/i, 7],
      ];

      const durationText = withoutFrequencies(own);
      for (const [pattern, days] of durationPatterns) {
        if (pattern.test(durationText)) {
          endDate = addDaysYMD(today, days - 1);
          startDate = today;
          console.log("[api/voice] Duration word matched — days:", days, "| endDate:", endDate);
          break;
        }
      }
      // A tapped "By when?" answer is the student's last word on it.
      const answeredEnd = answeredEndDate(text, today);
      if (answeredEnd) {
        startDate = today;
        endDate = answeredEnd;
      }
      // Round 6 (item 2): typed busy times and the deadline are hard rules.
      // "test Friday" ends the round on Thursday; Round 2 and re-plans keep the
      // deadline from the project's notes or its own fixed item.
      const cons = planConstraints(`${own}\n${studentSide(opts.context ?? "")}`, today);
      let deadline: Deadline | null = cons.deadline;
      if (!deadline && opts.projectId) {
        const project = await getPlanById(opts.projectId).catch(() => null);
        deadline = deadlineFromNotes(project?.description ?? "");
        const cap = deadline ? null : planDeadlineCap(await getAllTasks().catch(() => []), opts.projectId, today);
        if (cap) deadline = { date: addDaysYMD(cap, 1), label: "the deadline" };
      }
      const lastDay = deadline && addDaysYMD(deadline.date, -1) >= today ? addDaysYMD(deadline.date, -1) : undefined;
      if (lastDay && endDate > lastDay) endDate = lastDay;
      if (lastDay && startDate > lastDay) startDate = today;
      console.log("[api/voice] Final date range:", startDate, "to", endDate, deadline ? `| deadline ${deadline.date}` : "", cons.busy.length ? `| ${cons.busy.length} busy windows` : "");

      // Round 5A 2.2: each stage is sent as its real step starts, so the
      // "Reading your week → … → Placing them" row is honest, not a timer.
      const stage = (id: PlanStage) => opts.onProgress?.({ type: "stage", id });

      // Stage 1, "Reading your week": round size, busy days, open times.
      stage("week");
      // Round 4 §3.4: plans come in rounds. This round is about a week of 3 to
      // 7 steps, sized to the step size the student actually finishes; the
      // next round is planned from how these went.
      // Round 7 3.3: fewer, better steps (3 to 6), sized to the capacity they
      // stated ("3 days a week", "30 minutes a day") before their history.
      const stated = statedCapacity(capacityText(text));
      const stepMinutes = stated.minutes ?? (await studentStepMinutes().catch(() => null));
      const goalEnd = endDate;
      // Round 7 Phase 4: "Mon/Wed/Fri works for me", "soccer Tue and Thu": the
      // round lands on the days that work and never on a busy day.
      // Round 8 slips 2 and 3: "weekdays only" is a rule, so the round keeps to it
      // and runs on past the week (saying so) when those days are too few.
      const hard = cons.hardDays.length > 0 || cons.hardNever.length > 0;
      const perWeek = cons.hardDays.length ? Math.min(stated.perWeek ?? 5, cons.hardDays.length) : stated.perWeek;
      const wanted = roundDates(startDate, endDate, stepMinutes, perWeek);
      const noBusy = [...cons.hardNever, ...cons.busyDays];
      const busyFits = (cons.hardDays.length ? cons.hardDays : [0, 1, 2, 3, 4, 5, 6]).some((d) => !noBusy.includes(d));
      const fitted = hard
        ? fitHard(wanted, { only: cons.hardDays, never: busyFits ? noBusy : cons.hardNever }, goalEnd < addDaysYMD(startDate, 6) ? goalEnd : addDaysYMD(startDate, 6), lastDay)
        : { dates: fitDays(wanted, { only: cons.days, never: cons.busyDays }, lastDay ?? addDaysYMD(goalEnd, 2)), until: null, left: 0 };
      const freeOn = cons.hardDays.length ? daysLabel(cons.hardDays) : "";
      const evenDates = fitted.dates;
      if (evenDates.length === 0 && deadline) {
        const response = `None of the days you said you're free come before ${deadline.label} (${shortDate(deadline.date)}). Is there another day you could use?`;
        await addVoiceLog({ text, response, action: "chat_reply", ok: true });
        return NextResponse.json({ ok: true, action: "chat_reply", response, message: response });
      }
      endDate = evenDates[evenDates.length - 1] ?? startDate;
      // The spacing brain moves sessions off days that are already full and
      // gives each one a real open time (lib/spacing.ts).
      // Overnight 2 (Maya): "not tue 3:30-5 (debate)" in the request keeps that time free;
      // Round 6: so do stated busy times ("I work at the bakery Wed 4-9pm").
      // Busy days are whole-day busy windows; "only evenings" is the hours they said work.
      const busyAllDay = cons.busyDays.map((weekday) => ({ weekday, start: 0, end: 24 * 60 }));
      // Days they asked for (two or more) that the whole round fits on are kept
      // through spacing too; a rule ("only") always is.
      const softDays = !hard && cons.days.length >= 2 && evenDates.every((d) => cons.days.includes(new Date(`${d}T12:00:00Z`).getUTCDay())) ? cons.days : [];
      const dayRules = { hardDays: cons.hardDays.length ? cons.hardDays : softDays, hardNever: cons.hardNever, after: cons.after };
      // Round 8 slip 1: no time given means the steps spread over the open ones.
      const noTimes = !cons.windows?.length && cons.after.length === 0;
      const spaced = await spreadPlanDates(evenDates, null, { avoid: [...cons.avoid, ...busyAllDay, ...ruleWindows(dayRules)], lastDate: lastDay, windows: cons.windows, vary: noTimes }).catch((e) => {
        console.warn("[api/voice] spacing failed, using even dates:", e instanceof Error ? e.message : e);
        return null;
      });
      let dates = spaced ? spaced.map((s) => s.date) : evenDates;
      const timeByDate = new Map(spaced?.map((s) => [s.date, s.time]) ?? []);
      const shifted = spaced ? spaced.filter((s, i) => s.date !== evenDates[i]).length : 0;
      const weekTasks = await getAllTasks().catch(() => []);
      const week = weekSummary(weekTasks, datesBetween(startDate, endDate));
      console.log("[api/voice] Plan sessions:", dates.length, "from", startDate, "to", endDate, "| moved off busy days:", shifted);

      // Stage 2, "Checking what you've told me": the context pack.
      stage("facts");
      // Session dates are fixed above (lib/ai/plan.ts sessionInterval), not by the model.
      const picture = await buildStudentContext({ purpose: "plan", query: text }).catch(() => null);
      const studentPicture = picture?.text ?? "";
      // Master fix Phase 3: the plan brief (answers, chat and context filled in;
      // defaults for the rest) steers the planner and is kept as project notes.
      const brief = readBrief(text, { studentContext: studentPicture, capacityKnown: picture?.capacityKnown });
      const briefText = brief && brief.type !== "single" ? briefNotes(brief) : "";
      const projectNotes =
        [opts.projectGoal, briefText, opts.projectId ? "" : roundLine({ n: 1, startedOn: startDate }), deadline ? deadlineNote(deadline) : ""]
          .filter(Boolean)
          .join("\n") || undefined;

      // Stage 3, "Choosing steps": the reasoning call (Q1), then the writer.
      stage("steps");
      const facts = (picture?.factsUsed ?? []).slice(0, 16);
      const stepBrief = await perfSpan("plan: brief", () =>
        buildPlanBrief({
          request: withContext(text),
          dateContext: promptDateContext(tz),
          weekSummary: week,
          facts,
          dates,
          // Overnight 2 (L2): the times are fixed already; the reasons must match them.
          times: dates.map((d) => timeByDate.get(d)),
          // Overnight 2 (L2, eval): never block a plan the student asked for.
          // Asking happens before this (talk-first, the clarify card); what
          // the brief doesn't know goes in its assumptions, which the student
          // sees and can correct. A question here threw away a finished plan.
          noQuestion: true,
          today,
          guard: PLAN_GUARD,
        })
      ).catch((e) => {
        console.warn("[api/voice] plan brief failed, planning without it:", e instanceof Error ? e.message : e);
        return null;
      });
      if (stepBrief?.question) {
        // Ask it in the thread; the reply comes back with "My answers to your questions:".
        await addVoiceLog({ text, response: stepBrief.question, action: "chat_reply", ok: true });
        return NextResponse.json({ ok: true, action: "chat_reply", response: stepBrief.question, message: stepBrief.question, planQuestion: true });
      }
      // Dropped steps take their dates with them, so the rest stay on their days.
      if (stepBrief && stepBrief.steps.length > 0 && stepBrief.steps.length < dates.length) {
        dates = stepBrief.kept.map((i) => dates[i]).filter(Boolean);
      }
      const view = stepBrief && stepBrief.steps.length > 0 ? briefView(stepBrief, facts.filter((f) => !f.guess), weekTasks) : null;
      // Round 8 slip 5: "you said" only for what they said outright.
      if (view) honestView(view, own);
      if (view) opts.onProgress?.({ type: "plan_brief", brief: { ...view, steps: oncePerBrief(view.steps) } });

      const generated = await perfSpan("plan: generate", () =>
        generatePlan({
          request: [
            withContext(text),
            briefText ? `PLAN BRIEF (follow it; "Assumed" lines are defaults the student can change):\n${briefText}` : "",
            studentPicture ? `STUDENT CONTEXT (fit the plan to this student):\n${studentPicture}` : "",
          ].filter(Boolean).join("\n\n"),
          brief: stepBrief ? briefGuidance(stepBrief) : undefined,
          briefTitles: stepBrief && stepBrief.steps.length === dates.length ? stepBrief.steps.map((s) => s.what) : undefined,
          dateContext: promptDateContext(tz),
          dates,
          onOutline: (o) => opts.onProgress?.({ type: "plan_outline", title: resolvePlanTitle(o.title, text), taskCount: o.taskCount }),
          onTask: (index, t) => opts.onProgress?.({ type: "plan_task", index, task: { title: t.title, date: t.date, time: timeByDate.get(t.date) ?? t.time } }),
        })
      );
      const budgetMessage = !generated.ok && generated.budgetExceeded ? generated.error : null;
      if (!generated.ok) console.error("[api/voice] Plan generation failed:", generated.error);

      if (generated.ok && generated.tasks.length > 0) {
        // Round 7b FIX 2: the writer can't make up a count either.
        const known = [withContext(text), week, ...facts.map((f) => f.text), ...(stepBrief?.steps ?? []).map((s) => `${s.what} ${s.youll_have}`)].join("\n");
        generated.tasks = generaliseTasks(generated.tasks, known);
        // Round 7b FIX 5: a step the writer repeated becomes the brief step it left out.
        if (stepBrief) {
          for (const [i, j] of Array.from(repeatSwaps(generated.tasks.map((t) => t.title), stepBrief.steps))) {
            const b = stepBrief.steps[j];
            generated.tasks[i] = { ...generated.tasks[i], title: b.what, notes: `YOU'LL HAVE: ${b.youll_have}`, startAction: "", resources: [] };
          }
        }
        // Loop 3: and a writer that drifted goes back to the brief's steps, in the brief's order.
        const follow = stepBrief ? followBrief(generated.tasks.map((t) => t.title), stepBrief.steps) : null;
        const drifted = !!follow && follow.some((i, j) => i !== j);
        if (stepBrief && follow && drifted) {
          const written = generated.tasks;
          generated.tasks = written.map((slot, j) => {
            const from = follow[j];
            const b = stepBrief.steps[j];
            return from === null
              ? { ...slot, title: b.what, notes: `YOU'LL HAVE: ${b.youll_have}`, startAction: "", resources: [] }
              : { ...written[from], date: slot.date, time: slot.time };
          });
        }
        // Stage 4, "Placing them": open times, calendars, the why on each step.
        stage("place");
        const planKind = inferPlanKind(text);
        // Round 5A 2.3: each step keeps its why as a WHY: note line (lib/note-parts.ts).
        // Round 7 loop 4 (D65): task i is paired with the brief step it really is;
        // a task that is none of them keeps its own words and no borrowed why.
        const align: (number | null)[] = !stepBrief ? generated.tasks.map(() => null) : follow ? generated.tasks.map((_t, i) => i) : alignSteps(generated.tasks.map((t) => t.title), stepBrief.steps);
        const briefIndex = (i: number) => align[i] ?? null;
        const briefStep = (i: number) => {
          const j = briefIndex(i);
          return j === null ? undefined : stepBrief?.steps[j];
        };
        const viewStep = (i: number) => {
          const j = briefIndex(i);
          return j === null ? undefined : view?.steps[j];
        };
        const ownOutcome = (i: number) => /YOU'LL HAVE:\s*([^\n|]+)/i.exec(generated.tasks[i]?.notes ?? "")?.[1]?.trim() ?? "";
        // Round 7b FIX 5: the why is about the step that's on the calendar, or it goes.
        const whyFor = (i: number) => {
          const b = briefStep(i);
          if (!b?.why) return "";
          const title = generated.tasks[i].title;
          return title !== b.what && whyMismatch({ ...b, what: title, youll_have: `${b.what} ${b.youll_have}` }, { topicText: withContext(text), factIds: [], dates }) ? "" : b.why;
        };
        // Overnight 2 Phase 3: and the fact it used, as a BECAUSE: line.
        const becauseFor = (i: number) => viewStep(i)?.because ?? "";
        // 2.4: a written title that's only generic words ("Practice problems")
        // falls back to the brief's step title, which already passed the guard.
        const titleFor = (title: string, i: number) => {
          const fromBrief = briefStep(i)?.what;
          return fromBrief && isGenericTitle(title, PLAN_GUARD) ? fromBrief : title;
        };
        const calendarIds = new Map<string, string>();
        for (const id of Array.from(new Set(generated.tasks.map((t) => t.calendarId)))) calendarIds.set(id, await resolveCalendarId(id, generated.title));
        // Bug bash K22: a long title loses a clause, never its articles; the full
        // wording stays in the notes as "What to do".
        const placedTasks = generated.tasks.map((t, i) => ({
          // Round 7 Phase 4 (D60): the session length they gave caps every step.
          ...stepTitle(cleanTitle(capMinutes(titleFor(t.title, i), stated.minutes)), capMinutes(t.notes ?? "", stated.minutes) || t.notes),
          date: t.date,
          time: timeByDate.get(t.date) ?? t.time,
          kind: planKind,
          completed: false,
          calendarId: calendarIds.get(t.calendarId) ?? inferCalendarGroup(t.title),
          startAction: t.startAction || undefined,
          resources: t.resources.length > 0 ? t.resources : undefined,
        }));
        // Bug bash K19: "move the flashcards to Thursday" moves that step. Dates
        // are set in code, so the model saying it moved never made it so.
        // Round 7 loop 4 (D65): only their own words ask for a move, never Tangent's Ready summary.
        const askedMoves = resolveDayMoves(own, placedTasks, today, (opts.context ?? "").split("\n"));
        for (const mv of askedMoves.moves) if (mv.date >= today) mv.step.date = mv.date;
        const unmoved = askedMoves.unresolved.map((m) => `I couldn't tell which step to move to ${dayName(m.weekday)}; tap it on the calendar to move it`);
        // Round 6 (item 2): the placement check. A step in a block or on/after
        // the deadline moves to the nearest free slot with room, or is dropped
        // with a question. Then each reason is checked against the final slot.
        const pctx = await placementContext().catch(() => null);
        const checked = pctx
          ? checkPlacement(
              placedTasks.map((t) => ({ ...t, minutes: minutesFromNotes(t.notes) ?? undefined })),
              { ...pctx, rules: { ...pctx.rules, avoid: [...cons.avoid, ...ruleWindows(dayRules, askedMoves.moves.map((m) => new Date(`${m.date}T12:00:00Z`).getUTCDay()))] }, deadline }
            )
          : null;
        const kept = checked?.steps ?? placedTasks.map((t, i) => ({ ...t, minutes: undefined as number | undefined, index: i }));
        if (checked && (checked.moved || checked.dropped.length)) console.log("[api/voice] placement check:", checked.moved, "moved,", checked.dropped.length, "dropped");
        const checkedReasons = kept.map((t, k) => {
          const i = t.index;
          const facts: ClaimFacts = { date: t.date, time: t.time, minutes: t.minutes, blocks: dayItems(pctx?.tasks ?? weekTasks, t.date, cons.busy), deadline, today };
          const moved = t.date !== placedTasks[i].date || t.time !== placedTasks[i].time;
          const outcome = briefStep(i)?.youll_have ?? ownOutcome(i);
          // Round 7b FIX 4: a reason that had to go becomes a plain true one, never the step said again.
          const plain = view ? plainWhy({ what: t.title, youll_have: outcome }, kept[k + 1] ? { what: kept[k + 1].title } : undefined, kept[k - 1] ? { what: kept[k - 1].title } : undefined) : "";
          const why = whyFor(i) ? finalReason(whyFor(i), facts, moved, plain) : plain;
          // Round 6 (item 4): the if-then line, cued by what really ends just before the slot.
          const when = ifThenLine({ title: t.title, date: t.date, time: t.time, minutes: t.minutes }, facts.blocks);
          // A calendar reason shows only on the day it is about; any reason that's now false goes.
          let because = becauseFor(i);
          const ref = briefStep(i)?.why_ref;
          if (because && ((ref?.kind === "calendar" && (moved || ref.ref !== t.date)) || claimCheck(because, facts))) because = "";
          return { why: groundedSaid(honestSaid(why, own), own), because, when };
        });
        // Round 8 slip 4: one brief says each fact, and each why, once.
        const reasons = oncePerBrief(checkedReasons);
        // One insert for every task, with plan_id already set (store.addPlanWithTasks).
        const planTasks = kept.map((t, k) => {
          const { index: _index, minutes: _minutes, ...task } = t;
          const { why, because, when } = reasons[k];
          const notes =
            [task.notes, when ? `WHEN: ${when}` : "", why ? `WHY: ${why}` : "", why && because ? `BECAUSE: ${because}` : ""].filter(Boolean).join("\n") ||
            undefined;
          return { ...task, notes };
        });
        const placeNotes = checked?.notes ?? [];
        if (planTasks.length === 0) {
          const response = placeNotes[0] ?? "I couldn't fit any of these steps before the deadline.";
          await addVoiceLog({ text, response, action: "chat_reply", ok: true });
          return NextResponse.json({ ok: true, action: "chat_reply", response, message: response });
        }
        const finalView = view
          ? {
              ...view,
              steps: kept.flatMap((t, k) =>
                viewStep(t.index)
                  ? // Round 7 Phase 4 (D59): the brief's "when" was the model's hint
                    // ("Sat morning") before placement; it shows where the step landed.
                    // Round 7b FIX 5: and the card names the step the calendar has.
                    [{ ...viewStep(t.index)!, what: t.title, youllHave: ownOutcome(t.index) || viewStep(t.index)!.youllHave, when: friendlyWhen(t.date, t.time ?? undefined, today), why: reasons[k].why, because: reasons[k].because, ifThen: reasons[k].when }]
                  : // A task the brief never had shows as itself (D65).
                    [{ what: t.title, when: friendlyWhen(t.date, t.time ?? undefined, today), why: reasons[k].why, youllHave: ownOutcome(t.index), because: "", ifThen: reasons[k].when }]
              ),
            }
          : null;

        if (planDrafting) {
          // The same tasks, saved as a draft for the student to confirm
          // (always, when previewing: Round 5A Q3).
          const planTitle = resolvePlanTitle(generated.title, text);
          const assumptions = opts.projectId ? (opts.reviewNote ? [opts.reviewNote] : []) : [startDate === endDate && deadline ? "One session before your deadline covers it all." : fitted.until ? stretchNote(freeOn, fitted.until) : ROUND_ONE_COPY];
          if (opts.projectId && fitted.until) assumptions.push(stretchNote(freeOn, fitted.until));
          if (fitted.left && deadline) assumptions.push(`Only ${evenDates.length} step${evenDates.length === 1 ? "" : "s"} fit on the days you're free before ${deadline.label} (${shortDate(deadline.date)})`);
          if (noTimes) {
            const picked = pickedTimesNote(kept.flatMap((t) => (t.time ? [t.time] : [])));
            if (picked) assumptions.push(picked);
          }
          assumptions.push(
            startDate === endDate ? `One session, ${friendlyWhen(startDate, undefined, today)}` : `Spread from ${friendlyWhen(startDate, undefined, today)} to ${friendlyWhen(endDate, undefined, today)}`
          );
          if (goalEnd > endDate) assumptions.push(`Your goal runs to ${friendlyWhen(goalEnd, undefined, today)}; later rounds cover the rest`);
          if (shifted > 0) assumptions.push(`${shifted} session${shifted > 1 ? "s" : ""} moved off days that were already full`);
          // Master fix B4: say the spacing happened even when nothing had to move.
          else if (spaced && (cons.busy.length > 0 || weekTasks.some((t) => !t.completed && t.date >= startDate && t.date <= endDate))) assumptions.push("Spaced around your busy days");
          if (spaced?.some((s) => s.note)) assumptions.push(PACKED_NOTE);
          if (deadline) assumptions.push(`Everything lands before ${deadline.label} (${shortDate(deadline.date)})`);
          if (checked?.moved) assumptions.push(`${checked.moved} step${checked.moved > 1 ? "s" : ""} moved to a free time${cons.busy.length ? " outside your busy times" : ""}`);
          assumptions.push(...placeNotes, ...unmoved);
          if (askedMoves.moves.length) assumptions.push(...askedMoves.moves.map((m) => `Moved "${m.step.title}" to ${dayName(new Date(`${m.step.date}T12:00:00Z`).getUTCDay())}, as you asked`));
          if (text.includes("\n\nMy answers to your questions:")) assumptions.push("Built from your answers above");
          // Round 7 loop 3 (D64): the brief's default ("3 sessions a week") is not what was
          // planned; say the round's real count instead.
          if (brief) assumptions.push(...briefAssumptions(brief).map((a) => (/^\d+ sessions a week$/.test(a) ? `${kept.length} session${kept.length === 1 ? "" : "s"} in this round` : a)));
          for (const a of stepBrief?.assumptions ?? []) if (!assumptions.includes(a)) assumptions.push(a);
          const draftTasks = planTasks.map((t) => ({ ...t, resources: t.resources ?? [] }));
          return await respondWithDraft(
            {
              source: opts.source ?? "typed",
              requestText: text,
              summary: opts.projectId ? "Add to project" : "New plan",
              intent: "new_plan",
              ops: opts.projectId
                ? [...draftTasks.map((t) => taskOp(t, { plan_id: opts.projectId })), ...(opts.extraOps ?? [])]
                : planOps(planTitle, draftTasks, projectNotes),
              assumptions: freshLines(assumptions, []),
            },
            { text, today, route: "plan", extra: finalView ? { brief: finalView } : undefined }
          );
        }

        // Inside a Project the sessions join it; otherwise they become a new
        // project of their own (a Plan is what the Projects page lists).
        if (opts.projectId) {
          const { tasks: addedToProject, skippedDuplicates: skipped } = await addTasksToPlan(opts.projectId, planTasks);
          const ids = addedToProject.map((t) => t.id);
          const rec = await recordAction("create_plan", `Added ${ids.length} steps to a project`, { addedTaskIds: ids });
          await addVoiceLog({ text, response: `Added ${ids.length} steps to project`, action: "create_plan", ok: true });
          return NextResponse.json({
            ok: true,
            action: "create_plan",
            count: ids.length,
            response: `Added ${ids.length} steps${shifted > 0 ? `, spaced around your busy days` : ""}.${skipped > 0 ? ` Skipped ${skipped} duplicate${skipped > 1 ? "s" : ""}.` : ""}${placeNotes.length ? ` ${placeNotes.join(" ")}` : ""}`,
            actionId: rec.id,
            state: await getAppState(),
          });
        }

        const { plan, tasks: created, skippedDuplicates } = await perfSpan(`plan: insert ${planTasks.length} tasks`, () =>
          addPlanWithTasks({ title: resolvePlanTitle(generated.title, text), description: projectNotes ?? "" }, planTasks)
        );
        const taskIds = created.map((t) => t.id);
        const record = await perfSpan("plan: undo record", () => recordAction("create_plan", `Created plan "${plan.title}" with ${taskIds.length} tasks`, {
          addedTaskIds: taskIds,
          addedPlanId: plan.id,
        }));

        const dupSuffix = `${skippedDuplicates > 0 ? ` Skipped ${skippedDuplicates} duplicate${skippedDuplicates > 1 ? "s" : ""}.` : ""}${placeNotes.length ? ` ${placeNotes.join(" ")}` : ""}`;
        await perfSpan("plan: voice log", () => addVoiceLog({ text, response: `Plan created with ${taskIds.length} tasks`, action: "create_plan", ok: true }));
        return NextResponse.json({
          ok: true,
          action: "create_plan",
          count: taskIds.length,
          response: `Added "${plan.title}": ${taskIds.length} sessions${shifted > 0 ? `, spaced around your busy days (${shifted} moved off days that were already full)` : ""}.${dupSuffix}`,
          plan: { id: plan.id, title: plan.title, taskCount: taskIds.length, color: plan.color },
          actionId: record.id,
          state: await perfSpan("plan: full app state", () => getAppState()),
        });
      }

      if (budgetMessage) {
        await addVoiceLog({ text, response: budgetMessage, action: "error", ok: false });
        return NextResponse.json({ ok: false, error: budgetMessage, response: budgetMessage }, { status: 429 });
      }

      // Fallback: add as a single generic task if plan generation failed
      console.log("[api/voice] Plan generation failed — adding as single task");
      if (drafting) {
        return await respondWithDraft(
          {
            source: opts.source ?? "typed",
            requestText: text,
            summary: "Add a task",
            intent: "add_task",
            ops: [taskOp({ title: cleanTitle(text).substring(0, 50), date: today, time: "09:00", kind: inferPlanKind(text), notes: "Plan requested: " + text })],
            assumptions: ["A full plan couldn't be made, so this is a single task", "Assumed today at 9:00 AM"],
          },
          { text, today, route: "plan_fallback" }
        );
      }
      const fallbackTask = await addTask({
        title: cleanTitle(text).substring(0, 50),
        date: today,
        time: "09:00",
        kind: inferPlanKind(text),
        completed: false,
        calendarId: null,
        notes: "Plan requested: " + text,
      });
      if (fallbackTask.wasDuplicate) {
        const dupResponse = "Skipped 1 duplicate (already have a similar task around that time).";
        await addVoiceLog({ text, response: dupResponse, action: "add_task", ok: true });
        return NextResponse.json({ ok: true, action: "add_task", task: fallbackTask, response: dupResponse, state: await getAppState() });
      }
      const fallbackRecord = await recordAction("add_task", `Added "${fallbackTask.title}"`, { addedTaskIds: [fallbackTask.id] });
      await addVoiceLog({ text, response: "Added as single task", action: "add_task", ok: true });
      return NextResponse.json({
        ok: true,
        action: "add_task",
        actionId: fallbackRecord.id,
        task: fallbackTask,
        response: "I added this to your tasks. For detailed plans try being more specific.",
        state: await getAppState(),
      });
    }

    // ── Standard single-task / recurring path ─────────────────────────────────
    received("standard");
    console.log("[api/voice] Calling Anthropic API...");
    routeAs(ROUTES.fast);
    // Memory, school hours, capacity, how full the next two weeks are, what's
    // due, their goals (lib/ai/student-context.ts).
    const userContext = await buildStudentContext({ purpose: "voice", query: text })
      .then((c) => c.text)
      .catch(() => getContextAsString());
    const voiceRequest = {
      system: await voiceSystemPrompt(tz, userContext),
      messages: [{ role: "user" as const, content: withContext(text) }],
    };
    const anthropicResponse = await callClaude("voiceCommand", voiceRequest, {
      format: { type: "json_schema", schema: VOICE_COMMAND_SCHEMA },
    });

    if (!anthropicResponse.ok) {
      console.error("[api/voice] Anthropic error:", anthropicResponse.status, anthropicResponse.error);

      if (anthropicResponse.status === 429) {
        console.log("[api/voice] Rate limited — waiting 2 seconds and retrying with simpler request");
        await new Promise((resolve) => setTimeout(resolve, 2000));

        const retryResponse = await callClaude(
          "voiceCommandRetry",
          {
            system: `Extract a short task title from the user's message and respond with an add_task command. ${promptDateContext(tz)}`,
            messages: [{ role: "user", content: text.substring(0, 100) }],
          },
          { format: { type: "json_schema", schema: VOICE_COMMAND_SCHEMA } }
        );

        if (retryResponse.ok) {
          let retryJson: Record<string, unknown> | null = null;
          try {
            retryJson = extractStructuredJson<Record<string, unknown>>(retryResponse.message);
          } catch (e) {
            console.error("[api/voice] Retry response parsing failed:", e instanceof Error ? e.message : e);
          }
          if (retryJson) {
            const cmd = retryJson;
            if (cmd.action === "add_task" && typeof cmd.title === "string" && cmd.title) {
              const retryDate = singleRelativeDay(text, tz) ?? (typeof cmd.date === "string" ? cmd.date : today);
              const retryTime = hasTimeWords(text) && typeof cmd.time === "string" ? cmd.time : "";
              if (drafting) {
                return await respondWithDraft(
                  {
                    source: opts.source ?? "typed",
                    requestText: text,
                    summary: "Add a task",
                    intent: "add_task",
                    ops: [taskOp({ title: cleanTitle(cmd.title), date: retryDate, time: retryTime, notes: "Added after retry: " + text.substring(0, 100) })],
                    assumptions: retryTime ? [] : ["No time given, so it's untimed (all day)"],
                  },
                  { text, today, route: "standard_retry" }
                );
              }
              const task = await addTask({
                title: cleanTitle(cmd.title),
                date: retryDate,
                time: retryTime,
                completed: false,
                calendarId: null,
                notes: "Added after retry: " + text.substring(0, 100),
              });
              if (task.wasDuplicate) {
                const dupResponse = `Skipped 1 duplicate (already have "${task.title}" around ${task.time}).`;
                await addVoiceLog({ text, response: dupResponse, action: "add_task", ok: true });
                return NextResponse.json({ ok: true, action: "add_task", task, response: dupResponse, state: await getAppState() });
              }
              const retryRecord = await recordAction("add_task", `Added "${task.title}"`, { addedTaskIds: [task.id] });
              await addVoiceLog({ text, response: "Task added after retry", action: "add_task", ok: true });
              return NextResponse.json({
                ok: true,
                action: "add_task",
                task,
                response: `Added "${task.title}" for ${friendlyWhen(retryDate, retryTime || undefined, today)}.`,
                actionId: retryRecord.id,
                state: await getAppState(),
              });
            }
          }
        }

        return NextResponse.json({
          ok: false,
          error: "Rate limit exceeded. Please wait a moment and try again.",
          response: "Too many requests. Please wait 30 seconds and try again.",
        }, { status: 429 });
      }

      await addVoiceLog({ text, response: `Anthropic error ${anthropicResponse.status}`, action: "error", ok: false });
      return NextResponse.json({ ok: false, error: `Anthropic error: ${anthropicResponse.status} ${anthropicResponse.error}` }, { status: 502 });
    }


    let parsed: Record<string, unknown> | null = null;
    let parseError = "Could not understand that command.";
    try {
      parsed = extractStructuredJson<Record<string, unknown>>(anthropicResponse.message);
    } catch (e) {
      parseError = e instanceof Error ? e.message : parseError;
    }
    // Low-confidence FAST reply (unparseable, unknown action, or missing the
    // field the action needs): ask the SMART model once before giving up.
    if (!isUsableCommand(parsed)) {
      console.log("[router] FAST reply unusable — escalating to SMART:", parsed ? `action=${String(parsed.action)} fields=${Object.keys(parsed).join(",")}` : parseError);
      const smart = await callClaude("voiceCommand", voiceRequest, {
        format: { type: "json_schema", schema: VOICE_COMMAND_SCHEMA },
        tier: "SMART",
        route: ROUTES.escalation,
      });
      if (smart.ok) {
        try {
          const retry = extractStructuredJson<Record<string, unknown>>(smart.message);
          if (isUsableCommand(retry)) parsed = retry;
        } catch (e) {
          parseError = e instanceof Error ? e.message : parseError;
        }
      }
    }
    if (!parsed) {
      const message = parseError;
      console.error("[api/voice] Structured response parsing failed:", message);
      await addVoiceLog({ text, response: message, action: "error", ok: false });
      return NextResponse.json({
        ok: false,
        error: message,
        response: "Sorry I did not understand that command. Please try again.",
      }, { status: 422 });
    }

    const cmd = parsed;
    const action = cmd.action as string;
    // Quick-add titles are cleaned deterministically ("I have a dentists
    // appointment" → "Dentists appointment"), and a request with no time in it
    // stays untimed: the model sometimes invents one (a 9 PM dentist).
    const rawTitle = (cmd.title as string | undefined) ?? "";
    const title = action === "add_task" || action === "add_recurring_task" ? cleanTitle(rawTitle) : rawTitle;
    const response = (cmd.response as string | undefined) ?? "";
    const time = hasTimeWords(text) ? ((cmd.time as string | undefined) ?? "") : "";

    console.log("[api/voice] Parsed — action:", action);

    // ── Recurring task ─────────────────────────────────────────────────────────
    if (action === "add_recurring_task") {
      if (!title.trim()) {
        await addVoiceLog({ text, response: "No title provided", action, ok: false });
        return NextResponse.json({ ok: false, error: "No title in AI response" }, { status: 422 });
      }

      const rawFreq = cmd.frequency as string | undefined;
      const freq = rawFreq === "daily" || rawFreq === "weekly" || rawFreq === "monthly" || rawFreq === "yearly"
        ? rawFreq : "weekly";
      const startDate = (cmd.startDate as string | undefined) ?? today;
      const rawEndDate = cmd.endDate as string | null | undefined;
      const endDate = typeof rawEndDate === "string" ? rawEndDate : undefined;
      const rawDow = cmd.daysOfWeek;
      const daysOfWeek = Array.isArray(rawDow) ? (rawDow as number[]) : undefined;

      console.log("[api/voice] add_recurring_task — freq:", freq, "| start:", startDate, "| end:", endDate, "| daysOfWeek:", daysOfWeek);

      // Master fix B1: a recurring task is a preview too.
      if (drafting) {
        return await respondWithDraft(
          {
            source: opts.source ?? "typed",
            requestText: text,
            summary: `Add recurring '${title}'`,
            intent: "add_task",
            ops: [
              taskOp({
                title,
                date: /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : today,
                time,
                notes: `Recurring task: "${text}"`,
                repeat: { frequency: freq, daysOfWeek, endDate },
              }),
            ],
            assumptions: [
              ...(startDate === today ? ["Starts today"] : []),
              ...(!endDate ? ["Repeats until you remove it"] : []),
            ],
          },
          { text, today, route: "recurring" }
        );
      }

      const recurringTasks = await addRecurringTask(
        {
          title,
          date: startDate,
          time,
          completed: false,
          calendarId: null,
          notes: `Recurring task added by voice: "${text}"`,
        },
        { frequency: freq, daysOfWeek, endDate }
      );

      const record = await recordAction("add_recurring_task", `Added ${recurringTasks.length} recurring "${title}" instances`, {
        addedTaskIds: recurringTasks.map((t) => t.id),
      });

      const confirmMsg = `${response} (${recurringTasks.length} instances created)`;
      await addVoiceLog({ text, response: confirmMsg, action, ok: true });
      console.log("[api/voice] add_recurring_task success — instances:", recurringTasks.length);

      return NextResponse.json({
        ok: true,
        action,
        count: recurringTasks.length,
        response: `${response} Created ${recurringTasks.length} instances.`,
        actionId: record.id,
        state: await getAppState(),
      });
    }

    // ── Plan ──────────────────────────────────────────────────────────────────
    // VOICE_COMMAND_SCHEMA cannot carry a tasks array, so the model can only signal
    // plan intent here. Hand off to the plan generator (lib/ai/plan.ts) instead
    // of creating a plan with no tasks.
    if (action === "create_plan" && !opts.forceTask) {
      console.log("[api/voice] create_plan from standard path — delegating to plan generator");
      return handleVoiceText(text, { ...opts, forcePlan: true });
    }

    // ── Clear all tasks ────────────────────────────────────────────────────────
    // The model's word is never enough to clear everything: only an explicit
    // full-clear phrase does (checked above, and again here).
    if (action === "delete_all_tasks") {
      if (isFullClearRequest(text)) return (await handleBulkDelete(deleteMeta)) ?? (await askWhich(text, ASK_WHICH, "scope", []));
      console.log("[api/voice] delete_all_tasks from the model without an explicit clear phrase — asking");
      return await askWhich(text, ASK_WHICH, "scope", []);
    }

    // ── Get calendars ──────────────────────────────────────────────────────────
    if (action === "get_calendars") {
      // Only when the student asked about calendars: "my SAT tasks" (an
      // answer to "Which tasks?") once came back as this list (A1).
      if (!asksForCalendars(text)) {
        console.log("[api/voice] get_calendars without a calendar question — asking instead");
        return await askBack(text, `I'm not sure what you'd like me to do with that, so nothing changed. Try something like "delete my SAT tasks" or "what's due this week".`);
      }
      const calendars = await getCalendars();
      const msg = `You have ${calendars.length} calendars: ${calendars.map((c) => c.name).join(", ")}`;
      await addVoiceLog({ text, response: msg, action, ok: true });
      console.log("[api/voice] get_calendars success — count:", calendars.length);
      return NextResponse.json({
        ok: true,
        action: "get_calendars",
        calendars,
        response: msg,
        state: await getAppState(),
      });
    }

    // ── Move tasks between calendars ───────────────────────────────────────────
    if (action === "move_tasks") {
      const targetCalendarId = (cmd.targetCalendarId as string | undefined) ?? (cmd.calendarId as string | undefined);
      // move_tasks reuses the schema's existing "title"/"startDate"/"endDate" fields as its
      // filter — see the VOICE_COMMAND_SCHEMA comment above for why there are no dedicated
      // filterTitle/filterDateStart/filterDateEnd fields.
      const filterTitle = cmd.title as string | undefined;
      const filterDateStart = cmd.startDate as string | undefined;
      const filterDateEnd = cmd.endDate as string | undefined;
      const filter: { title?: string; calendarId?: string; dateRange?: { start: string; end: string } } = {};
      if (filterTitle) filter.title = filterTitle;
      if (filterDateStart && filterDateEnd) filter.dateRange = { start: filterDateStart, end: filterDateEnd };

      if (!targetCalendarId) {
        await addVoiceLog({ text, response: "No target calendar specified", action, ok: false });
        return NextResponse.json({ ok: false, error: "No target calendar specified" }, { status: 422 });
      }

      const calendars = await getCalendars();
      const targetGroup = parseCalendarGroup(targetCalendarId);
      const targetCalendar = calendars.find((c) => c.id === targetGroup);

      if (!targetCalendar) {
        const err = `Calendar "${targetCalendarId}" not found. Available: ${calendars.map((c) => c.name).join(", ")}`;
        await addVoiceLog({ text, response: err, action, ok: false });
        return NextResponse.json({ ok: false, error: err }, { status: 422 });
      }

      const matching = await getTasksMatchingFilter(filter);
      if (matching.length === 0) {
        const msg = "No matching tasks to move.";
        await addVoiceLog({ text, response: msg, action, ok: true });
        return NextResponse.json({ ok: true, action: "move_tasks", moved: 0, response: msg, state: await getAppState() });
      }

      // Any move that changes existing tasks' calendars requires explicit confirmation,
      // regardless of how many tasks match — moving is a change to something that already
      // exists on the calendar, not new content, so it's held to the same bar as delete/reschedule.
      const pending = await addPendingConfirmation(
        "move_tasks",
        `Move ${matching.length} task${matching.length !== 1 ? "s" : ""} to your ${targetCalendar.name} calendar?`,
        { filter, targetCalendarId: targetCalendar.id, targetCalendarName: targetCalendar.name }
      );
      await addVoiceLog({ text, response: "Awaiting confirmation to move tasks", action: "confirm_required", ok: true });
      return NextResponse.json({
        ok: true,
        action: "confirm_required",
        pending: { id: pending.id, kind: pending.kind, message: pending.message },
        response: pending.message,
      });
    }

    // ── Single task ────────────────────────────────────────────────────────────
    // A capture naming one relative day ("tomorrow", "tonight", "friday") is
    // pinned to the student's local calendar, whatever date the model returned.
    const aiDate = typeof cmd.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cmd.date) ? cmd.date : undefined;
    const hintedDate = singleRelativeDay(text, tz);
    const date = hintedDate ?? aiDate ?? today;
    if (hintedDate && aiDate && aiDate !== hintedDate) {
      console.log("[api/voice] model date", aiDate, "corrected to local", hintedDate, "(" + tz + ")");
    }

    if (action === "add_task") {
      if (!title.trim()) {
        await addVoiceLog({ text, response: "No title provided", action, ok: false });
        return NextResponse.json({ ok: false, error: "No title in AI response" }, { status: 422 });
      }
      const notes = (cmd.notes as string | undefined)?.trim() || undefined;
      const startAction = (cmd.startAction as string | undefined)?.trim() || undefined;
      const rawResources = Array.isArray(cmd.resources)
        ? (cmd.resources as unknown[]).filter(
            (r): r is { label: string; url: string } =>
              !!r && typeof r === "object" && typeof (r as Record<string, unknown>).label === "string" && typeof (r as Record<string, unknown>).url === "string"
          )
        : undefined;
      const resources = rawResources && rawResources.length > 0 ? rawResources : undefined;
      const calendarId = await resolveCalendarId(typeof cmd.calendarId === "string" ? cmd.calendarId : undefined, title);
      // When it happens: exactly what the student said, and the spacing brain
      // (lib/spacing.ts) fills in whatever they didn't — the lightest day with
      // room before any deadline, at an open time after school. The model's
      // date/time only count when the student actually said one; models fill
      // both in regardless.
      const aiDeadline = typeof cmd.endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cmd.endDate) ? cmd.endDate : null;
      const saidDay = hintedDate ?? (aiDate && mentionsDay(text) && !(aiDeadline && mentionsDeadline(text)) ? aiDate : null);
      const aiTime = typeof cmd.time === "string" && /^\d{1,2}:\d{2}$/.test(cmd.time) ? cmd.time : null;
      const saidTime = aiTime && mentionsTime(text) ? aiTime : null;
      const placed = await placeNewTask({ date: saidDay, time: saidTime, deadline: aiDeadline, notes }).catch((e) => {
        console.warn("[api/voice] spacing failed, using the model's time:", e instanceof Error ? e.message : e);
        return { date, time, note: undefined };
      });
      // Only a time the student said counts as fixed: placed.time may be Tangent's pick.
      const { kind: commitment } = await classifyWithFallback({ title, hasFixedTime: Boolean(saidTime), source: "capture", projectId: opts.projectId });
      if (drafting) {
        return await respondWithDraft(
          {
            source: opts.source ?? "typed",
            requestText: text,
            summary: "Add a task",
            intent: "add_task",
            ops: [taskOp({ title, date: placed.date, time: placed.time, calendarId, notes, startAction, resources, commitment }, opts.projectId ? { plan_id: opts.projectId } : {})],
            assumptions: [
              ...(!saidTime ? ["No time given, so Tangent picked an open time"] : []),
              ...(!saidDay ? ["No day given, so Tangent picked the lightest day with room"] : []),
              ...(placed.note ? [placed.note] : []),
            ],
          },
          { text, today, route: "standard" }
        );
      }
      // The title is the title. Every surface renders task.time next to it
      // (TaskRow, the Today hero, the calendar day panel), so folding the time
      // into the title printed it twice: "Study math (15:00)  3:00 PM".
      const task = await addTask({ title, date: placed.date, time: placed.time, completed: false, commitment, calendarId, notes, startAction, resources, ...(opts.projectId ? { planId: opts.projectId } : {}) });
      if (task.wasDuplicate) {
        const dupResponse = `Skipped 1 duplicate (already have "${task.title}" around ${task.time}).`;
        console.log("[api/voice] add_task skipped duplicate:", task.id);
        await addVoiceLog({ text, response: dupResponse, action, ok: true });
        return NextResponse.json({ ok: true, action, task, response: dupResponse, state: await getAppState() });
      }
      const addRecord = await recordAction("add_task", `Added "${task.title}"`, { addedTaskIds: [task.id] });
      console.log("[api/voice] add_task success:", task.id);
      // Say when it landed: the model's own sentence may name a time the brain changed.
      const placedResponse = `Added ${task.title} for ${friendlyWhen(task.date, task.time, today)}.${placed.note ? ` ${placed.note}` : ""}`;
      await addVoiceLog({ text, response: placedResponse, action, ok: true });
      return NextResponse.json({ ok: true, action, task, response: placedResponse, actionId: addRecord.id, state: await getAppState() });
    }

    if (action === "complete_task") {
      const found = await findTaskByTitle(title);
      if (!found) return await askBack(text, `I couldn't find a task called "${title}", so nothing changed.`);
      const task = await completeTask(found.id);
      const completeRecord = await recordAction("complete_task", `Completed "${found.title}"`, { completedTaskId: found.id });
      console.log("[api/voice] complete_task success:", found.id);
      await addVoiceLog({ text, response, action, ok: true });
      return NextResponse.json({ ok: true, action, task, response, actionId: completeRecord.id, state: await getAppState() });
    }

    if (action === "delete_task") {
      // Several tasks fit and none is named exactly: ask which (A1), never pick one.
      const all = await getAllTasks();
      const exact = all.filter((t) => t.title.trim().toLowerCase() === title.trim().toLowerCase());
      const fits = exact.length === 1 ? exact : taskCandidates(all, title);
      if (fits.length > 1) {
        return await askWhich(text, `More than one task fits "${title}": ${titleList(fits.map((t) => t.title))}. Which one should I delete?`, "task", fits);
      }
      const found = fits[0] ?? (await findTaskByTitle(title));
      if (!found) return await askBack(text, `I couldn't find a task called "${title}", so I didn't delete anything.`);
      // Deleting a task that already exists on the calendar is a destructive change to
      // existing content, not new creation — always confirm before it happens.
      const pending = await confirmSingleDelete(found);
      await addVoiceLog({ text, response: "Awaiting confirmation to delete task", action: "confirm_required", ok: true });
      return NextResponse.json({
        ok: true,
        action: "confirm_required",
        pending: { id: pending.id, kind: pending.kind, message: pending.message },
        response: pending.message,
      });
    }

    console.log("[api/voice] Unknown action from AI:", action);
    await addVoiceLog({ text, response: `Unknown action: ${action}`, action: action ?? "unknown", ok: false });
    return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 422 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    console.error("[api/voice] Unhandled error:", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
