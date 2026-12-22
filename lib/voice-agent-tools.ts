// lib/voice-agent-tools.ts
//
// A genuine multi-turn Anthropic tool-use loop, additive to the existing
// single-shot JSON voice pipeline in app/api/voice/route.ts. It is only
// invoked for commands that look like they need Gmail, Canvas or calendar data
// (see needsAgentTools below). It reuses the existing store functions
// (addTask / addPlan / updateTask) for the "act" side so behavior matches
// the create_plan / add_task cases already in app/api/voice/route.ts.
import { fixHalf } from "@/lib/clock";
import { inferCalendarGroup, parseCalendarGroup } from "@/lib/calendars";
import { placeNewTask } from "@/lib/spacing";
import { addTask, addPlan, updateTask, getCalendars, moveTasksToCalendar, getTasksMatchingFilter, recordAction, getAllTasks, getTasksByDate, addPendingConfirmation, getUserTimezone } from "@/lib/store";
import type { Task, TaskKind } from "@/lib/types";
import { getRecentEmails, getEmailById } from "@/lib/gmail";
import { addDaysYMD, getUserToday, promptDateContext } from "@/lib/time";
import { getUpcomingEvents, getEventsForDate } from "@/lib/calendar";
import { currentUserIsOwner } from "@/lib/request-context";
import { resolvePlanTitle } from "@/lib/plan-title";
import { perfCount, perfSpan } from "@/lib/perf";
import { callClaude } from "@/lib/ai/call";
import { studentFactsText } from "@/lib/ai/student-context";
import { busyText } from "@/lib/student/busy-lines";
import { cacheLastMessage, layeredSystem } from "@/lib/ai/cache";
import type Anthropic from "@anthropic-ai/sdk";
import { cleanTitle } from "@/lib/quick-add";
import { taskOp } from "@/lib/pipeline/draft";
import type { ChangeOp } from "@/lib/pipeline/changeset";
import { toolReadSucceeded } from "@/lib/source-read";
import { AGENT_CUTOFF_REPLY, AGENT_RETRY_MAX_TOKENS, afterAgentTurn, fitToolResult } from "@/lib/ai/agent-cutoff";

const MAX_TOOL_TURNS = 8;

export { agentToolsFor, needsAgentTools, needsDataTools, ownWords } from "@/lib/agent-route";

const TOOLS = [
  {
    name: "get_recent_emails",
    description:
      "Read recent emails from the user's Gmail inbox including sender, subject, date, and content",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        max_results: { type: "number", description: "How many recent emails to fetch, default 10" },
        query: {
          type: "string",
          description: "Optional Gmail search query like 'is:unread' or 'from:professor'",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_canvas_deadlines",
    description:
      "Read the student's Canvas assignments and due dates, synced from their Canvas calendar feed into TANGENT tasks. Includes overdue unfinished ones.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        days_ahead: { type: "number", description: "How many days ahead to look, default 14" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_my_tasks",
    description:
      "Read the user's own TANGENT tasks (their internal schedule/to-do list) — always available, does not depend on Google Calendar being connected. Use this for questions about what the user has on their schedule/plate unless they specifically ask about their Google Calendar.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Optional single date YYYY-MM-DD to filter to. Omit to get all tasks." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_upcoming_events",
    description: "Read upcoming events from the user's connected Google Calendar (a separate, optional integration from their TANGENT tasks — prefer get_my_tasks unless the user specifically asks about Google Calendar).",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        days_ahead: { type: "number", description: "How many days ahead to look, default 7" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_events_for_date",
    description: "Get all events for a specific date from the user's connected Google Calendar (prefer get_my_tasks for the user's own TANGENT tasks unless they specifically ask about Google Calendar).",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Date in YYYY-MM-DD format" },
      },
      required: ["date"],
      additionalProperties: false,
    },
  },
  {
    name: "get_calendars",
    description: "Get the list of all calendars the user has with their ids and names",
    strict: true,
    input_schema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "move_tasks",
    description: "Move tasks matching a description or date range to a different calendar",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        targetCalendarId: {
          type: "string",
          description: "The calendar to move tasks to: cal_school or cal_other",
        },
        filter: {
          type: "object",
          description: "Filter to match which tasks to move",
          properties: {
            title: { type: "string", description: "Keyword to match in task titles" },
            dateRange: {
              type: "object",
              properties: {
                start: { type: "string", description: "Start date YYYY-MM-DD" },
                end: { type: "string", description: "End date YYYY-MM-DD" },
              },
              additionalProperties: false,
            },
          },
          additionalProperties: false,
        },
      },
      required: ["targetCalendarId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_task",
    description: "Add a single task to the user's calendar",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD only if the student named a day; otherwise empty string — Tangent picks the lightest day" },
        time: { type: "string", description: "HH:MM 24-hour only if the student named a time; otherwise empty string — Tangent picks an open time" },
        calendarId: { type: "string", description: "The calendar to file this task under: cal_school or cal_other" },
        notes: { type: "string" },
        startAction: { type: "string", description: "One specific concrete action under 20 words, starting with a verb" },
        resources: {
          type: "array",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              url: { type: "string" },
            },
            required: ["label", "url"],
            additionalProperties: false,
          },
        },
      },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    name: "create_plan",
    description: "Create a multi-task plan (e.g. a study plan) spread across several days on the calendar",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short name for the whole plan, 2-6 words, specific to the goal" },
        tasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              date: { type: "string", description: "YYYY-MM-DD" },
              time: { type: "string", description: "HH:MM 24-hour" },
              calendarId: { type: "string", description: "The calendar to file this task under: cal_school or cal_other" },
              notes: { type: "string" },
              startAction: { type: "string", description: "One specific concrete action under 20 words, starting with a verb" },
              resources: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    label: { type: "string" },
                    url: { type: "string" },
                  },
                  required: ["label", "url"],
                  additionalProperties: false,
                },
              },
            },
            required: ["title", "date"],
            additionalProperties: false,
          },
        },
      },
      required: ["title", "tasks"],
      additionalProperties: false,
    },
  },
];

type AnthropicContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };

type AnthropicMessage = {
  role: "user" | "assistant";
  content: string | AnthropicContentBlock[] | { type: "tool_result"; tool_use_id: string; content: string }[];
};

const SIDE_EC_KEYWORDS = /\b(sport|sports|soccer|basketball|football|baseball|tennis|swim|swimming|track|volleyball|hockey|golf|wrestling|gym|workout|fitness|hobby|hobbies|art|drawing|painting|music|guitar|piano|photograph(?:y)?|cooking|baking|gaming|dance|dancing|yoga|climbing|skiing|surfing|hiking)\b/i;

/** Keyword-based (non-AI) kind default for AI-generated plans — academic-ec unless
 *  the topic clearly matches a side-EC pattern (sports, hobby keywords). */
function inferPlanKind(topic: string): TaskKind {
  return SIDE_EC_KEYWORDS.test(topic) ? "side-ec" : "academic-ec";
}

/** School or No school (lib/calendars.ts) for a calendar the AI named, falling
 *  back to the task's own words when it named neither. */
async function resolveCalendarId(input: string | undefined, title = ""): Promise<string> {
  return parseCalendarGroup(input) ?? inferCalendarGroup(title || input || "");
}

/** Distinguishes "Google Calendar isn't configured on this server" (a missing-credential
 *  setup problem the developer needs to fix, not a transient failure) from any other
 *  error, so the system prompt can tell the model to explain it plainly instead of
 *  vaguely saying it "can't connect". */
function googleCalendarErrorPayload(e: unknown): { error: string; detail: string } {
  const message = e instanceof Error ? e.message : "Google Calendar request failed";
  if (message.startsWith("Missing GOOGLE_")) {
    return {
      error: "google_calendar_not_connected",
      detail: "Google Calendar is not connected on this server (missing GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/GOOGLE_REFRESH_TOKEN). This is a one-time setup step the developer needs to complete — it is not the user's fault and not something they can fix by asking again.",
    };
  }
  return { error: "google_calendar_error", detail: message };
}

function summarize(payload: unknown): string {
  const json = JSON.stringify(payload);
  return json.length > 200 ? json.slice(0, 200) + "…" : json;
}

const GOOGLE_TOOLS = new Set(["get_recent_emails", "get_upcoming_events", "get_events_for_date"]);

const GOOGLE_COMING_SOON = {
  error: "google_not_connected",
  detail:
    "Google connection coming soon. Gmail and Google Calendar aren't available for this account yet. Tell the student plainly that connecting their own Google account is coming soon — it is not something they can fix by asking again.",
};

type ToolExecResult = {
  data: unknown;
  action?: string;
  task?: Task;
  plan?: { id: string; title: string; taskCount: number; color: string };
  count?: number;
  actionId?: string;
  pending?: { id: string; kind: string; message: string };
};

/** The told-the-model reply for a drafted write (master fix B1). */
const DRAFTED = "Drafted for the student's preview card. Nothing is saved until they confirm, so don't say it was added.";

/** The same title on the same day is already in this request's draft. */
function isDuplicateDraft(draft: ChangeOp[], title: string, date: string): boolean {
  const key = title.trim().toLowerCase();
  return draft.some((op) => op.op === "add_task" && op.title.trim().toLowerCase() === key && op.date === date);
}

/** Titles drafted so far in this request, for get_my_tasks. */
function draftedTitles(draft?: ChangeOp[]): { title: string; date: string | null }[] {
  return (draft ?? []).flatMap((op) => (op.op === "add_task" ? [{ title: op.title, date: op.date ?? null }] : []));
}

/** `draft`: Pipeline V2 with a preview. add_task, create_plan and move_tasks
 *  push ChangeSet ops here instead of writing; the caller shows them. */
async function executeTool(name: string, input: Record<string, unknown>, requestText: string, draft?: ChangeOp[]): Promise<ToolExecResult> {
  const today = getUserToday(await getUserTimezone());

  // Gmail / Google Calendar run on the owner's credentials, so only the owner
  // may use them until each student can connect their own Google account.
  if (GOOGLE_TOOLS.has(name) && !currentUserIsOwner()) {
    return { data: GOOGLE_COMING_SOON };
  }

  switch (name) {
    case "get_calendars": {
      const calendars = await getCalendars();
      return { data: { calendars } };
    }

    case "move_tasks": {
      const targetCalendarId = typeof input.targetCalendarId === "string" ? input.targetCalendarId : "";
      if (!targetCalendarId) return { data: { error: "Missing targetCalendarId" } };
      const calendars = await getCalendars();
      const targetGroup = parseCalendarGroup(targetCalendarId);
      const targetCalendar = calendars.find((c) => c.id === targetGroup);
      if (!targetCalendar) {
        return { data: { error: `Calendar "${targetCalendarId}" not found. Available: ${calendars.map((c) => c.name).join(", ")}` } };
      }
      const rawFilter = (input.filter as Record<string, unknown> | undefined) ?? {};
      const filter: { title?: string; calendarId?: string; dateRange?: { start: string; end: string } } = {};
      if (typeof rawFilter.title === "string") filter.title = rawFilter.title;
      if (typeof rawFilter.calendarId === "string") filter.calendarId = rawFilter.calendarId;
      const rawDateRange = rawFilter.dateRange as Record<string, unknown> | undefined;
      if (rawDateRange && typeof rawDateRange.start === "string" && typeof rawDateRange.end === "string") {
        filter.dateRange = { start: rawDateRange.start, end: rawDateRange.end };
      }

      const matching = await getTasksMatchingFilter(filter);
      if (matching.length === 0) {
        return { data: { ok: true, moved: 0, targetCalendar: targetCalendar.name } };
      }
      if (draft) {
        for (const t of matching.slice(0, 200)) draft.push({ op: "update_task", task_id: t.id, calendarId: targetCalendar.id });
        return { data: { ok: true, drafted: true, tasks: matching.length, targetCalendar: targetCalendar.name, note: DRAFTED } };
      }

      // Moving tasks that already exist on the calendar is a change to existing content,
      // not new creation — always confirm before it happens, regardless of count. See the
      // matching gate in lib/voice-handler.ts's move_tasks handling for the same rule.
      const pending = await addPendingConfirmation(
        "move_tasks",
        `Move ${matching.length} task${matching.length !== 1 ? "s" : ""} to your ${targetCalendar.name} calendar?`,
        { filter, targetCalendarId: targetCalendar.id, targetCalendarName: targetCalendar.name }
      );
      return {
        data: { confirmRequired: true, message: pending.message },
        pending: { id: pending.id, kind: pending.kind, message: pending.message },
      };
    }

    case "get_recent_emails": {
      const maxResults = typeof input.max_results === "number" ? input.max_results : 10;
      const query = typeof input.query === "string" ? input.query : undefined;
      const emails = await getRecentEmails(maxResults, query);
      // Cap body length per email so the tool result stays small.
      const trimmed = emails.map((e) => ({ ...e, body: e.body.slice(0, 1500) }));
      return { data: { emails: trimmed } };
    }

    case "get_canvas_deadlines": {
      // Canvas data comes only from the student's .ics feed (tasks with source "canvas").
      const daysAhead = typeof input.days_ahead === "number" ? Math.max(0, Math.min(input.days_ahead, 120)) : 14;
      const end = addDaysYMD(today, daysAhead);
      const canvasTasks = (await getAllTasks()).filter((t) => t.source === "canvas");
      if (canvasTasks.length === 0) {
        return { data: { connected: false, note: "No Canvas items yet. The student can connect their Canvas calendar feed in Settings → Integrations." } };
      }
      const pick = (t: Task) => ({ id: t.id, title: t.title, due: t.date, time: t.time, completed: t.completed, notes: t.notes });
      return {
        data: {
          upcoming: canvasTasks.filter((t) => t.date >= today && t.date <= end).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time)).map(pick),
          overdue: canvasTasks.filter((t) => !t.completed && t.date < today).map(pick),
        },
      };
    }

    case "get_my_tasks": {
      const date = typeof input.date === "string" ? input.date : undefined;
      const tasks = date ? await getTasksByDate(date) : await getAllTasks();
      // Drafts from this request aren't saved yet; say so, or the agent reads
      // an empty list as "the add failed" and adds again.
      const drafted = draftedTitles(draft);
      return { data: drafted.length ? { tasks, draftedThisRequest: drafted, note: "draftedThisRequest are waiting on the student's preview card; they are not missing." } : { tasks } };
    }

    case "get_upcoming_events": {
      const daysAhead = typeof input.days_ahead === "number" ? input.days_ahead : 7;
      try {
        const events = await getUpcomingEvents(daysAhead);
        return { data: { events } };
      } catch (e) {
        return { data: googleCalendarErrorPayload(e) };
      }
    }

    case "get_events_for_date": {
      const date = typeof input.date === "string" ? input.date : "";
      if (!date) return { data: { error: "Missing date" } };
      try {
        const events = await getEventsForDate(date);
        return { data: { events } };
      } catch (e) {
        return { data: googleCalendarErrorPayload(e) };
      }
    }

    case "add_task": {
      const title = typeof input.title === "string" ? cleanTitle(input.title) : "";
      if (!title) return { data: { error: "Missing title" } };
      const notes = typeof input.notes === "string" ? input.notes.trim() || undefined : undefined;
      // Whatever the model left out, the spacing brain fills in (lib/spacing.ts)
      // instead of defaulting to today at 9 AM.
      const placed = await placeNewTask({
        date: typeof input.date === "string" ? input.date : null,
        time: typeof input.time === "string" ? fixHalf(requestText, input.time) : null,
        notes,
      }).catch(() => ({ date: today, time: "16:00" }));
      const { date, time } = placed;
      const startAction = typeof input.startAction === "string" ? input.startAction.trim() || undefined : undefined;
      const rawResources = Array.isArray(input.resources)
        ? (input.resources as unknown[]).filter(
            (r): r is { label: string; url: string } =>
              !!r && typeof r === "object" && typeof (r as Record<string, unknown>).label === "string" && typeof (r as Record<string, unknown>).url === "string"
          )
        : undefined;
      const resources = rawResources && rawResources.length > 0 ? rawResources : undefined;
      const calendarId = await resolveCalendarId(typeof input.calendarId === "string" ? input.calendarId : undefined, title);
      if (draft) {
        // Overnight 2 (eval voice-email-teacher): drafts aren't saved, so a
        // get_my_tasks check came back empty and the agent added the same
        // reminder 7 to 12 times. The same task twice in one request is one task.
        if (isDuplicateDraft(draft, title, date)) {
          return { data: { ok: true, drafted: true, alreadyDrafted: true, title, date, time, note: `${DRAFTED} It was already drafted in this request; don't add it again.` } };
        }
        draft.push(taskOp({ title, date, time, calendarId, notes, startAction, resources }));
        return { data: { ok: true, drafted: true, title, date, time, note: DRAFTED } };
      }
      // See the note in voice-handler: task.time is rendered on its own, so
      // the title must not repeat it.
      const task = await addTask({ title, date, time, completed: false, calendarId, notes, startAction, resources });
      if (task.wasDuplicate) {
        return { data: { ok: true, task, skipped: true, message: `Skipped 1 duplicate (already have "${task.title}" around ${task.time}).` }, action: "add_task", task };
      }
      const record = await recordAction("add_task", `Added "${task.title}"`, { addedTaskIds: [task.id] });
      return { data: { ok: true, task }, action: "add_task", task, actionId: record.id };
    }

    case "create_plan": {
      const planTitle = resolvePlanTitle(input.title, requestText);
      const rawTasks = Array.isArray(input.tasks) ? (input.tasks as Record<string, unknown>[]) : [];
      const taskIds: string[] = [];
      let skippedDuplicates = 0;
      const planKind = inferPlanKind(planTitle);
      // Drafting: a create_plan op, then its sessions (each plan its own ref).
      const ref = draft ? `p${draft.filter((o) => o.op === "create_plan").length + 1}` : "";
      if (draft) draft.push({ op: "create_plan", ref, title: planTitle.slice(0, 200) });
      for (const rt of rawTasks) {
        const taskTitle = typeof rt.title === "string" ? cleanTitle(rt.title) : "";
        if (!taskTitle) continue;
        const taskDate = typeof rt.date === "string" ? rt.date : today;
        const taskTime = typeof rt.time === "string" ? rt.time : "09:00";
        const taskStartAction = typeof rt.startAction === "string" ? rt.startAction.trim() || undefined : undefined;
        const rawTaskResources = Array.isArray(rt.resources)
          ? (rt.resources as unknown[]).filter(
              (r): r is { label: string; url: string } =>
                !!r && typeof r === "object" && typeof (r as Record<string, unknown>).label === "string" && typeof (r as Record<string, unknown>).url === "string"
            )
          : undefined;
        const taskResources = rawTaskResources && rawTaskResources.length > 0 ? rawTaskResources : undefined;
        const taskCalendarId = await resolveCalendarId(typeof rt.calendarId === "string" ? rt.calendarId : undefined, taskTitle);
        if (draft) {
          draft.push(
            taskOp(
              { title: taskTitle, date: taskDate, time: taskTime, kind: planKind, calendarId: taskCalendarId, notes: typeof rt.notes === "string" ? rt.notes : "", startAction: taskStartAction, resources: taskResources },
              { plan_ref: ref }
            )
          );
          continue;
        }
        const task = await addTask({
          title: taskTitle,
          date: taskDate,
          time: taskTime,
          kind: planKind,
          completed: false,
          calendarId: taskCalendarId,
          notes: typeof rt.notes === "string" ? rt.notes : "",
          startAction: taskStartAction,
          resources: taskResources,
        });
        // Duplicates return a pre-existing task's id — excluded so undo never
        // deletes a task the plan didn't actually create.
        if (task.wasDuplicate) {
          skippedDuplicates++;
          continue;
        }
        taskIds.push(task.id);
      }
      if (draft) {
        const sessions = draft.filter((o) => o.op === "add_task" && o.plan_ref === ref).length;
        return { data: { ok: true, drafted: true, title: planTitle, sessions, note: DRAFTED } };
      }
      const plan = await addPlan({ title: planTitle, description: "", taskIds, taskCount: taskIds.length });
      for (const id of taskIds) await updateTask(id, { planId: plan.id });
      const record = await recordAction("create_plan", `Created plan "${plan.title}" with ${taskIds.length} tasks`, {
        addedTaskIds: taskIds,
        addedPlanId: plan.id,
      });
      return {
        data: { ok: true, plan, taskCount: taskIds.length, skippedDuplicates },
        action: "create_plan",
        plan: { id: plan.id, title: plan.title, taskCount: taskIds.length, color: plan.color },
        count: taskIds.length,
        actionId: record.id,
      };
    }

    default:
      return { data: { error: `Unknown tool: ${name}` } };
  }
}

/** Agent prompt in cache order (lib/ai/cache.ts): tools and the playbook are the
 *  same for every student; their memory and calendars follow; the date is last. */
async function systemPrompt(tz: string, userContext?: string): Promise<Anthropic.TextBlockParam[]> {
  const calendars = await getCalendars();
  const calendarList = calendars.map((c) => `${c.id} (${c.name})`).join(", ");
  const context = `${userContext ? `USER CONTEXT (what you know about this user from past interactions):
${userContext}

Use this context to:
- Schedule tasks at times that match their preferences
- Reference their goals and commitments when relevant
- Personalize suggestions based on their patterns
- Never ask for information you already know from context

` : ""}Current calendars: ${calendarList}`;
  return layeredSystem({ playbook: AGENT_PLAYBOOK, context, volatile: promptDateContext(tz) });
}

const AGENT_PLAYBOOK = `You are TANGENT's voice assistant. The student's local date and time are given at the very end; resolve every relative date against them.

The user gave a voice command that may require reading their Gmail, Canvas or calendar data before you can respond or act.

CALENDAR AWARENESS:
The student's current calendars are listed after these instructions.
Always assign tasks to the correct calendar based on content.
There are exactly two: cal_school (School) and cal_other (No school). cal_all is a view, never a target.
Schoolwork (classes, homework, assignments, tests, quizzes, studying, essays) → cal_school
Everything else (practices, clubs, extracurriculars, jobs, projects, gym, family, errands) → cal_other
If the student says school or no school, follow that.
Include calendarId in every add_task and create_plan tool call.
For move_tasks operations match tasks by title keywords or date range.
Call get_calendars if you need to confirm what calendars exist before assigning a task.

Rules:
- Use get_recent_emails / get_canvas_deadlines to gather whatever real data you need BEFORE answering. Never guess or invent emails, assignments, or due dates. Canvas questions (assignments, due dates, homework) are answered from get_canvas_deadlines, which reads the student's synced Canvas feed; TANGENT cannot open Canvas course files.
- TANGENT has TWO separate, unrelated notions of "calendar": (1) the user's own TANGENT tasks — always available, read with get_my_tasks — and (2) an optional read-only Google Calendar integration — read with get_upcoming_events / get_events_for_date. For "what's on my schedule", "what do I have today/this week", or similar questions about the user's own plate, call get_my_tasks. Only call get_upcoming_events / get_events_for_date when the user specifically asks about their Google Calendar, or after get_my_tasks turns up nothing relevant and you want to check if it's on Google Calendar instead.
- If get_upcoming_events or get_events_for_date returns {"error":"google_calendar_not_connected", ...}, do NOT say something vague like "I can't connect to your calendar right now" or imply it's a temporary glitch. Say plainly that Google Calendar isn't connected/set up yet, and offer to check their TANGENT tasks instead (via get_my_tasks) if relevant.
- If the user wants something added to their calendar (a single task, or a multi-day plan built around real due dates), call add_task or create_plan with the real data you gathered.
- If the user is just asking a question (e.g. "summarize my unread emails"), do not call add_task or create_plan — just answer in plain text using the data you fetched.
- Your final reply (once you are done calling tools) must be plain natural language only — no JSON, no markdown, no code fences. Keep it under 60 words unless the user asked for a detailed summary.

NOTES FORMAT — whenever you call add_task or create_plan, each task's "notes" field must follow this exact structure:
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
Pass task resources as the separate "resources" array field on add_task / create_plan tasks — never embed URLs in notes.
Each resource must be an object with these exact fields: {"label": "Khan Academy — Derivatives Introduction", "url": "https://www.khanacademy.org/exact/path/here"}
Never include a site if you are not certain the specific page exists and is relevant.

STARTACTION — generate a "startAction" field for every task alongside title, date, time, notes, and resources.
The startAction must be one specific concrete thing the user can do in the first 2 minutes to begin this task.
It must reference something real — a specific resource linked in the resources array, a specific page number, a specific action, or a specific tool to open.
It must be under 20 words.
It must start with a verb — Watch, Read, Open, Write, Complete, Solve, Review, Draft.
Never say "Start by" or "Begin with" — just give the direct action.`;

export type ToolLoopResult = {
  response: string;
  action: string;
  task?: Task;
  plan?: { id: string; title: string; taskCount: number; color: string };
  count?: number;
  actionId?: string;
  /** Friendly labels (e.g. "Gmail", "Canvas") for which real data sources this
   *  turn actually read, so the UI can show that the agent path fired. */
  sourcesChecked?: string[];
  /** Set when a tool call in the loop hit a confirm-gated action (e.g. move_tasks)
   *  — the loop stops immediately and the caller must surface a confirm/cancel prompt
   *  rather than letting the LLM take further turns on top of an unresolved change. */
  pending?: { id: string; kind: string; message: string };
  /** Draft mode: the writes the loop proposed, for a preview card (master fix B1). */
  drafted?: ChangeOp[];
};

/** Maps a data-read tool name to the friendly source label shown in the UI.
 *  Action tools (add_task, create_plan, move_tasks, get_calendars) are
 *  excluded — this is only for "we went and read your real data" moments. */
function sourceLabelForTool(name: string): string | null {
  switch (name) {
    case "get_recent_emails":
      return "Gmail";
    case "get_canvas_deadlines":
      return "Canvas";
    case "get_my_tasks":
      return "your tasks";
    case "get_upcoming_events":
    case "get_events_for_date":
      return "your calendar";
    default:
      return null;
  }
}

/** Runs a genuine multi-turn Claude tool-use loop: fetch real data, then act on it. */
/** `requestText` is the student's own words (without appended chat context),
 *  used to name a plan when the model gives no usable title. */
export async function runVoiceAgentToolLoop(userText: string, requestText = userText, opts: { draft?: boolean } = {}): Promise<ToolLoopResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Missing ANTHROPIC_API_KEY");

  const tz = await getUserTimezone();
  // Bug bash K4: the agent plans and moves things, so it sees their week's
  // commitments up front, not only when a tool happens to list them.
  const [facts, allTasks] = await Promise.all([studentFactsText("voice"), getAllTasks().catch(() => [] as Task[])]);
  const today = getUserToday(tz);
  const userContext = [facts, busyText(allTasks, today, addDaysYMD(today, 6))].filter(Boolean).join("\n\n");
  const messages: AnthropicMessage[] = [{ role: "user", content: userText }];

  let finalText = "";
  let lastAction = "assistant_reply";
  let lastTask: Task | undefined;
  let lastPlan: ToolLoopResult["plan"];
  let lastCount: number | undefined;
  let lastActionId: string | undefined;
  const sourcesChecked = new Set<string>();
  const draft: ChangeOp[] | undefined = opts.draft ? [] : undefined;

  // Built once: every turn re-sends the same prefix, and turn N+1 reads turn N's
  // cached prompt (breakpoint on the newest message) instead of paying for it again.
  const system = await systemPrompt(tz, userContext);
  const startedAt = Date.now();
  let retriedCutoff = false;
  for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
    perfCount("tool-loop turns");
    const ask = (max_tokens?: number) =>
      callClaude("agent", {
        system,
        tools: TOOLS as unknown as Anthropic.Tool[],
        messages: cacheLastMessage(messages as unknown as Anthropic.MessageParam[]),
        ...(max_tokens ? { max_tokens } : {}),
      });
    let res = await ask();
    if (!res.ok) throw new Error(`Anthropic error ${res.status}: ${res.error}`);

    let data = res.message as unknown as { content: AnthropicContentBlock[]; stop_reason: string };
    // A turn cut off at the token cap (often mid tool call): retry once with
    // more room, or say plainly that nothing was added (lib/ai/agent-cutoff.ts).
    let cut = afterAgentTurn(data.stop_reason, retriedCutoff, Date.now() - startedAt);
    if (cut === "retry") {
      retriedCutoff = true;
      perfCount("agent max_tokens retry");
      console.warn("[voice-agent-tools] Turn hit max_tokens; retrying with", AGENT_RETRY_MAX_TOKENS);
      res = await ask(AGENT_RETRY_MAX_TOKENS);
      if (!res.ok) throw new Error(`Anthropic error ${res.status}: ${res.error}`);
      data = res.message as unknown as { content: AnthropicContentBlock[]; stop_reason: string };
      cut = afterAgentTurn(data.stop_reason, retriedCutoff, Date.now() - startedAt);
    }
    if (cut === "give_up") {
      console.warn("[voice-agent-tools] Turn hit max_tokens again; nothing drafted from it");
      finalText = AGENT_CUTOFF_REPLY;
      break;
    }
    messages.push({ role: "assistant", content: data.content });

    const toolUseBlocks = data.content.filter((b): b is Extract<AnthropicContentBlock, { type: "tool_use" }> => b.type === "tool_use");
    const textBlocks = data.content.filter((b): b is Extract<AnthropicContentBlock, { type: "text" }> => b.type === "text");
    if (textBlocks.length > 0) finalText = textBlocks.map((b) => b.text).join("\n").trim();

    if (toolUseBlocks.length === 0 || data.stop_reason !== "tool_use") {
      break;
    }

    const toolResults: { type: "tool_result"; tool_use_id: string; content: string }[] = [];
    for (const block of toolUseBlocks) {
      console.log(`[voice-agent-tools] Calling tool: ${block.name}`);
      const sourceLabel = sourceLabelForTool(block.name);
      let resultPayload: unknown;
      try {
        const exec = await perfSpan(`tool ${block.name}`, () => executeTool(block.name, block.input, requestText, draft));
        resultPayload = exec.data;
        // Only a source that really returned data counts (overnight C02).
        if (sourceLabel && toolReadSucceeded(exec.data)) sourcesChecked.add(sourceLabel);
        if (exec.action) lastAction = exec.action;
        if (exec.task) lastTask = exec.task;
        if (exec.plan) lastPlan = exec.plan;
        if (exec.count !== undefined) lastCount = exec.count;
        if (exec.actionId) lastActionId = exec.actionId;
        console.log(`[voice-agent-tools] Tool result (${block.name}):`, summarize(resultPayload));
        if (exec.pending) {
          return {
            response: exec.pending.message,
            action: "confirm_required",
            sourcesChecked: sourcesChecked.size > 0 ? Array.from(sourcesChecked) : undefined,
            pending: exec.pending,
          };
        }
      } catch (e) {
        resultPayload = { error: e instanceof Error ? e.message : "Tool failed" };
        console.error(`[voice-agent-tools] Tool error (${block.name}):`, resultPayload);
      }
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: fitToolResult(JSON.stringify(resultPayload) ?? "null"),
      });
    }
    messages.push({ role: "user", content: toolResults });
  }

  return {
    response: finalText || "Done!",
    action: lastAction,
    task: lastTask,
    plan: lastPlan,
    count: lastCount,
    actionId: lastActionId,
    sourcesChecked: sourcesChecked.size > 0 ? Array.from(sourcesChecked) : undefined,
    ...(draft && draft.length > 0 ? { drafted: draft } : {}),
  };
}
