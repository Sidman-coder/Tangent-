import "server-only";
import { getRequestContext, requestMemo, forgetMemo, factsUsedThisRequest } from "./request-context";
import { isCanvasEventConflict } from "./canvas-repair";
import { DEFAULT_TIMEZONE, isValidTimezone } from "./dates";
import { addDaysYMD, expandRecurrence, getUserToday, weekRange } from "./time";
import { noSchoolDay, schoolBlockOff } from "./holidays";
import { preferencesFrom } from "./onboarding";
import type { OnboardingPreferences, OnboardingSubmission, PreferencesPatch, SchoolHours } from "./onboarding";
import { ONBOARDING_SLOT_PREFIX, onboardingFacts, onboardingSlots } from "./onboarding-facts";
import { slotValue } from "./context/slots";
import { SCHOOL_SERIES_WEEKS, planSchoolReplace, schoolHoursFromTasks, schoolSeriesIds } from "./school-block";
import { commitmentFromSchool, commitmentTasks, commitmentsFromTasks, isCommitmentTask, type Commitment } from "./commitments";
import { CALENDARS, calendarGroupOf } from "./calendars";
import { DEFAULT_CAPACITY, type Capacity } from "./load";
import { changesPlan, factCategory, factFromAnswer, isStale, pickGrillQuestions, rankQueue, type GrillItem, type GrillStatus } from "./grill-queue";
import { canvasHomeUrl } from "./canvas-home-url";
import { decryptFeedUrl, encryptFeedUrl, maskCanvasFeedUrl as maskFeedUrl } from "./canvas-feed-security";
import type {
  Task,
  Plan,
  RecurringConfig,
  CalendarDef,
  CalendarEvent,
  UserProfile,
  AppState,
  VoiceLogEntry,
  ContextEntry,
  UserContext,
  Notification,
  ActionKind,
  ActionRecord,
  ActionSnapshot,
  PendingConfirmation,
  BriefConfig,
  CanvasFeedConfig,
  CanvasFeedStatus,
  PendingBriefBatch,
  ChatMessage,
  ChatMessageRefs,
  ChatSession,
  Path,
  PathNode,
  TangentStatus,
  BatchUndoStep,
  PlanKind,
} from "./types";
import { commitmentOf } from "./task-kind";
import { shiftedEndDate } from "./task-span";
import { createColumnMemo, schemaErrorKind, warnSchemaOnce } from "./schema-compat";
import { AREA_TITLE, areasFor, missingAreas, schoolToBackfill, type AreaSignals } from "./school-work";
import { dedupeFacts, factCategoryFor, factKey, factView, isFactCategory, isFactSource, prepareFact, type FactView } from "./student/facts";
import { sameFact, saysMore } from "./student/same-fact";
import { isStudentSlot } from "./context/goal-slots";
import { isGlobalSlotKey } from "./context/slots";
import { parseNotificationPrefs, type NotificationPrefs } from "./settings/notification-prefs";
import { EXPORT_TABLES, redactExportRow } from "./settings/data-export";
import { assignProjectColor, projectSeries, type SeriesKey } from "./task-colors";
import { parseChangeSet } from "./pipeline/changeset";
import { undoStepsWith } from "./pipeline/undo-core";
import type { ChangeSet, ChangeSetStatus } from "./pipeline/changeset";
import { canTransition, decisionColumns, isOutcome, type DecisionInput, type Outcome } from "./pipeline/decisions";
import { aliasFor } from "./pipeline/match";
import { createAdminClient } from "./supabase/admin";
import { canContinueGeneral, sameScope, scopeOfSession, type ChatScope } from "./chat/scope";

export type { ChatMessage, ChatSession } from "./types";

// Every function here acts for the student in the current request context
// (see lib/request-context.ts) and throws if there is none. Queries filter by
// user_id explicitly on top of Row Level Security, so the service-role client
// used by cron jobs is scoped the same way.

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids from the client or the AI that aren't UUIDs can't exist in the
 *  database, so they're treated as "not found" instead of a query error. */
function isUuid(id: unknown): id is string {
  return typeof id === "string" && UUID_RE.test(id);
}

function ctx() {
  const { db, userId } = getRequestContext();
  return { db, userId };
}

/** Postgres returns "…+00:00"; the UI compares ISO strings, so normalise to "…Z". */
function iso(ts: string): string {
  return new Date(ts).toISOString();
}

function fail(where: string, error: { message: string; code?: string }): never {
  // Keep the Postgres/PostgREST code so server logs can say what failed
  // (lib/server-log.ts) without the request's content.
  throw Object.assign(new Error(`[store] ${where}: ${error.message}`), error.code ? { code: error.code } : {});
}

/** Supabase caps a response at 1000 rows; page through larger result sets. */
const PAGE = 1000;
async function selectAll<T>(
  where: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) fail(where, error);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

// ─── Task rows ────────────────────────────────────────────────────────────────

type TaskRow = {
  id: string;
  title: string;
  date: string;
  time: string;
  completed: boolean;
  kind: Task["kind"] | null;
  calendar_id: string | null;
  plan_id: string | null;
  notes: string | null;
  recurring: RecurringConfig | null;
  resources: Task["resources"] | null;
  start_action: string | null;
  source: Task["source"] | null;
  external_id: string | null;
  path_node_id: string | null;
  /** Absent until migration 20261105000000 has run. */
  commitment_type?: Task["commitment"] | null;
  overdue_dismissed_at?: string | null;
  /** Absent until migration 20261105060000 has run. */
  completed_at?: string | null;
  /** Absent until migration 20261114010000 has run. */
  duration_min?: number | null;
  end_date?: string | null;
  /** Absent until migration 20261128010000 has run. */
  all_day?: boolean | null;
};
const BASE_TASK_COLUMNS =
  "id, title, date, time, completed, kind, calendar_id, plan_id, notes, recurring, resources, start_action, source, external_id, path_node_id";

// New code ships before its migration runs. A column named here that the
// database doesn't have yet is left out of reads and writes until a re-check
// finds it, and the app reads the missing value through the same rules
// (commitmentOf in lib/task-kind.ts).
const OPTIONAL_TASK_COLUMNS = ["commitment_type", "overdue_dismissed_at", "completed_at", "duration_min", "end_date", "all_day"] as const;
const missingTaskColumns = createColumnMemo();

function taskColumns(): string {
  const present = OPTIONAL_TASK_COLUMNS.filter((c) => !missingTaskColumns.isMissing(c));
  return present.length ? `${BASE_TASK_COLUMNS}, ${present.join(", ")}` : BASE_TASK_COLUMNS;
}

function withoutMissingColumns(row: Record<string, unknown>): Record<string, unknown> {
  const kept = { ...row };
  for (const c of OPTIONAL_TASK_COLUMNS) if (missingTaskColumns.isMissing(c)) delete kept[c];
  return kept;
}

/** True when the error names an optional column, now remembered as missing.
 *  Still true when a parallel request already remembered it, so this request
 *  retries without the column too instead of failing. */
function noteMissingTaskColumn(error: { code?: string; message?: string }): boolean {
  if (schemaErrorKind(error) !== "missing_column") return false;
  const named = OPTIONAL_TASK_COLUMNS.filter((c) => error.message?.includes(c));
  for (const c of named) {
    if (missingTaskColumns.isMissing(c)) continue;
    missingTaskColumns.markMissing(c);
    warnSchemaOnce(`tasks.${c}`, `tasks.${c} is missing; apply the migrations in docs/MANUAL-STEPS.md`);
  }
  return named.length > 0;
}

/** Runs a tasks query, again without any optional column the database turns out
 *  not to have. `run` must build its query afresh, from taskColumns() and
 *  withoutMissingColumns(), every time it's called. */
async function taskQuery<R extends { error: { code?: string; message: string } | null }>(run: () => PromiseLike<R>): Promise<R> {
  let result = await run();
  for (let i = 0; i < OPTIONAL_TASK_COLUMNS.length && result.error && noteMissingTaskColumn(result.error); i++) {
    result = await run();
  }
  return result;
}

function taskFromRow(r: TaskRow): Task {
  const t: Task = { id: r.id, title: r.title, date: r.date, time: r.time, completed: r.completed };
  if (r.kind) t.kind = r.kind;
  if (r.plan_id !== null) t.planId = r.plan_id;
  if (r.notes !== null) t.notes = r.notes;
  if (r.recurring) t.recurring = r.recurring;
  if (r.resources) t.resources = r.resources;
  if (r.start_action !== null) t.startAction = r.start_action;
  if (r.source) t.source = r.source;
  if (r.external_id !== null) t.externalId = r.external_id;
  if (r.path_node_id !== null) t.pathNodeId = r.path_node_id;
  if (r.commitment_type) t.commitment = r.commitment_type;
  if (r.overdue_dismissed_at) t.overdueDismissedAt = r.overdue_dismissed_at;
  if (r.completed_at) t.completedAt = r.completed_at;
  if (typeof r.duration_min === "number") t.durationMin = r.duration_min;
  if (r.end_date && r.end_date > r.date) t.endDate = r.end_date;
  if (typeof r.all_day === "boolean") t.allDay = r.all_day;
  // Old ids (Personal/Work/Study/custom) become School or No school here, so
  // nothing above the store sees them (lib/calendars.ts).
  t.calendarId = calendarGroupOf({ ...t, calendarId: r.calendar_id ?? undefined });
  return t;
}

/** Maps a Task patch to column values. A key that is present but undefined
 *  clears the column, matching the old Object.assign behaviour. pathNodeId is
 *  deliberately absent: only addPathTask sets the link (and restoreTasks puts
 *  it back), so no ordinary edit, copy or AI-written task can change it. */
function taskPatchToRow(patch: Partial<Omit<Task, "id">>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const has = (k: keyof Task) => Object.prototype.hasOwnProperty.call(patch, k);
  if (has("title") && patch.title != null) row.title = patch.title;
  if (has("date") && patch.date != null) row.date = patch.date;
  if (has("time")) row.time = patch.time ?? "";
  if (has("completed") && patch.completed != null) {
    row.completed = patch.completed;
    // Every path to Done (Today, task detail, calendar, AI changes) and every
    // Undo or reopen comes through here.
    row.completed_at = patch.completed ? new Date().toISOString() : null;
  }
  if (has("kind")) row.kind = patch.kind ?? null;
  if (has("calendarId")) row.calendar_id = patch.calendarId ?? null;
  if (has("planId")) row.plan_id = isUuid(patch.planId) ? patch.planId : null;
  if (has("notes")) row.notes = patch.notes ?? null;
  if (has("recurring")) row.recurring = patch.recurring ?? null;
  if (has("resources")) row.resources = patch.resources ?? null;
  if (has("startAction")) row.start_action = patch.startAction ?? null;
  if (has("source")) row.source = patch.source ?? null;
  if (has("externalId")) row.external_id = patch.externalId ?? null;
  if (has("commitment")) row.commitment_type = patch.commitment ?? null;
  if (has("overdueDismissedAt")) row.overdue_dismissed_at = patch.overdueDismissedAt ?? null;
  if (has("durationMin")) row.duration_min = patch.durationMin ?? null;
  if (has("endDate")) row.end_date = patch.endDate ?? null;
  if (has("allDay")) row.all_day = patch.allDay === true;
  return row;
}

function newTaskRow(userId: string, task: Omit<Task, "id">): Record<string, unknown> {
  // Every new task gets a kind here, so voice, AI, Canvas, calendar import and
  // manual adds can't miss it. Capture may have already asked Haiku (lib/task-kind-ai.ts).
  const commitment = commitmentOf({ ...task, id: "", time: task.time ?? "" } as Task);
  return { user_id: userId, completed: false, ...taskPatchToRow({ ...task, time: task.time ?? "", commitment }) };
}

async function selectTasks(where: string, filter?: (q: any) => any): Promise<Task[]> {
  const { db, userId } = ctx();
  const rows = await selectAll<TaskRow>(where, (from, to) =>
    taskQuery(() => {
      let q = db.from("tasks").select(taskColumns()).eq("user_id", userId);
      if (filter) q = filter(q);
      return q.order("date").order("time").order("created_at").order("id").range(from, to);
    }) as PromiseLike<{ data: TaskRow[] | null; error: { message: string } | null }>
  );
  // Bug bash K18: a School block saved before the holiday rule on Thanksgiving
  // or over winter break isn't school; it never shows and the planner never sees it.
  return rows.map(taskFromRow).filter((t) => !schoolBlockOff(t));
}

async function getTask(id: string): Promise<Task | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const { data, error } = await taskQuery(() => db.from("tasks").select(taskColumns()).eq("user_id", userId).eq("id", id).maybeSingle());
  if (error) fail("getTask", error);
  return data ? taskFromRow(data as unknown as TaskRow) : null;
}

/** Deletes tasks by id (chunked) and returns how many were removed. */
async function deleteTaskIds(where: string, ids: string[]): Promise<number> {
  const { db, userId } = ctx();
  const valid = ids.filter(isUuid);
  let removed = 0;
  for (let i = 0; i < valid.length; i += 200) {
    const { data, error } = await db
      .from("tasks")
      .delete()
      .eq("user_id", userId)
      .in("id", valid.slice(i, i + 200))
      .select("id");
    if (error) fail(where, error);
    removed += data?.length ?? 0;
  }
  return removed;
}

/** Re-inserts full task objects (undo of a delete) with their original ids.
 *  A task whose plan or Path node no longer exists comes back without that
 *  link. So does an open path step whose node has since been given another
 *  open step: the database allows one open step per node. */
async function restoreTasks(tasks: Task[]): Promise<void> {
  const { db, userId } = ctx();
  const valid = tasks.filter((t) => isUuid(t.id));
  if (valid.length === 0) return;
  const planIds = Array.from(new Set(valid.map((t) => t.planId).filter(isUuid)));
  let livePlans = new Set<string>();
  if (planIds.length) {
    const { data, error } = await db.from("plans").select("id").eq("user_id", userId).in("id", planIds);
    if (error) fail("restoreTasks", error);
    livePlans = new Set((data ?? []).map((p: { id: string }) => p.id));
  }
  const nodeIds = Array.from(new Set(valid.map((t) => t.pathNodeId).filter(isUuid)));
  let liveNodes = new Set<string>();
  const takenNodes = new Set<string>();
  if (nodeIds.length) {
    const [nodes, open] = await Promise.all([
      db.from("path_nodes").select("id").eq("user_id", userId).in("id", nodeIds),
      db.from("tasks").select("path_node_id").eq("user_id", userId).eq("completed", false).in("path_node_id", nodeIds),
    ]);
    if (nodes.error) fail("restoreTasks", nodes.error);
    if (open.error) fail("restoreTasks", open.error);
    liveNodes = new Set((nodes.data ?? []).map((n: { id: string }) => n.id));
    for (const r of (open.data ?? []) as { path_node_id: string }[]) takenNodes.add(r.path_node_id);
  }
  const pathNodeFor = (t: Omit<Task, "id">): string | null => {
    if (!t.pathNodeId || !liveNodes.has(t.pathNodeId)) return null;
    if (t.completed) return t.pathNodeId;
    if (takenNodes.has(t.pathNodeId)) return null;
    takenNodes.add(t.pathNodeId);
    return t.pathNodeId;
  };
  const rows = valid.map(({ id, ...rest }) => ({
    ...newTaskRow(userId, rest),
    id,
    completed: !!rest.completed,
    plan_id: rest.planId && livePlans.has(rest.planId) ? rest.planId : null,
    path_node_id: pathNodeFor(rest),
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await taskQuery(() =>
      db.from("tasks").upsert(chunk.map(withoutMissingColumns), { onConflict: "id", ignoreDuplicates: true })
    );
    if (error) fail("restoreTasks", error);
  }
}

// ─── Task functions ───────────────────────────────────────────────────────────

export async function getAllTasks(): Promise<Task[]> {
  return selectTasks("getAllTasks");
}

export async function getTasksByDate(date: string): Promise<Task[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  return selectTasks("getTasksByDate", (q) => q.eq("date", date));
}

export async function getTasksByWeek(refDate?: string): Promise<Task[]> {
  const ref = refDate && /^\d{4}-\d{2}-\d{2}$/.test(refDate) ? refDate : getUserToday(await getUserTimezone());
  const { start, end } = weekRange(ref);
  return selectTasks("getTasksByWeek", (q) => q.gte("date", start).lte("date", end));
}

function titleTokenOverlap(a: string, b: string): number {
  const tokenize = (s: string) => Array.from(new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)));
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const tbSet = new Set(tb);
  const intersection = ta.filter((t) => tbSet.has(t)).length;
  const union = new Set(ta.concat(tb)).size;
  return union === 0 ? 0 : intersection / union;
}

function timeDiffMinutes(a: string, b: string): number {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  if ([ah, am, bh, bm].some((n) => Number.isNaN(n))) return Infinity;
  return Math.abs(ah * 60 + am - (bh * 60 + bm));
}

/** A non-completed task on the same date, within 30 minutes, whose title
 *  overlaps ≥80% (lowercased token Jaccard) with the given task — used by
 *  addTask to silently skip inserting near-identical duplicates. */
function findDuplicateIn(candidates: Task[], task: Omit<Task, "id">): Task | undefined {
  return candidates.find(
    (t) =>
      !t.completed &&
      t.date === task.date &&
      timeDiffMinutes(t.time, task.time) <= 30 &&
      titleTokenOverlap(t.title, task.title) >= 0.8
  );
}

/** Titles of the given tasks that addTask would skip as duplicates of the
 *  student's open tasks today. Read-only; the preview shows it before confirm. */
export async function likelyDuplicateTitles(tasks: ReadonlyArray<Omit<Task, "id">>): Promise<string[]> {
  if (tasks.length === 0) return [];
  const open = (await getAllTasks()).filter((t) => !t.completed);
  return tasks.filter((t) => findDuplicateIn(open, t)).map((t) => t.title);
}

export async function addTask(task: Omit<Task, "id">): Promise<Task & { wasDuplicate?: boolean }> {
  const { db, userId } = ctx();
  const sameDay = await selectTasks("addTask", (q) => q.eq("date", task.date).eq("completed", false));
  const duplicate = findDuplicateIn(sameDay, task);
  if (duplicate) {
    console.log("[store] addTask: skipped duplicate of", duplicate.id);
    return { ...duplicate, wasDuplicate: true };
  }
  const row = newTaskRow(userId, task);
  const { data, error } = await taskQuery(() => db.from("tasks").insert(withoutMissingColumns(row)).select(taskColumns()).single());
  if (error && isCanvasEventConflict(error) && task.externalId) {
    // Bug bash K3: another sync (another server instance) added this event a
    // moment ago; the unique index stopped the second copy. Hand back that one.
    const [existing] = await selectTasks("addTask conflict", (q) => q.eq("external_id", task.externalId).eq("date", task.date));
    if (existing) return { ...existing, wasDuplicate: true };
  }
  if (error) fail("addTask", error);
  const created = taskFromRow(data as unknown as TaskRow);
  console.log("[store] addTask:", created.id, created.kind);
  return created;
}

type DbError = { code?: string; message: string };

/** The partial unique index that allows one open step per Path node. */
function isActivePathStepConflict(error: DbError): boolean {
  return error.code === "23505" && error.message.includes("tasks_path_node_active_idx");
}

/** Creates the scheduled first step of a Path node, linked to it. Unlike
 *  addTask there is no near-duplicate matching: the student picked this exact
 *  step and time, so handing back some other similar task would be wrong. The
 *  database allows one open step per node; if one already exists (a double
 *  click, another tab) this returns "already_scheduled" instead of throwing. */
export async function addPathTask(
  task: Omit<Task, "id" | "pathNodeId" | "pathOrigin">,
  pathNodeId: string
): Promise<{ task: Task } | { error: "already_scheduled" | "no_node" }> {
  if (!isUuid(pathNodeId)) return { error: "no_node" };
  const { db, userId } = ctx();
  const row = { ...newTaskRow(userId, task), path_node_id: pathNodeId };
  const { data, error } = await taskQuery(() =>
    db.from("tasks").insert(withoutMissingColumns(row)).select(taskColumns()).single()
  );
  if (error) {
    if (isActivePathStepConflict(error)) return { error: "already_scheduled" };
    // Foreign key: the node is gone (or was never this student's).
    if ((error as DbError).code === "23503") return { error: "no_node" };
    fail("addPathTask", error);
  }
  const created = taskFromRow(data as unknown as TaskRow);
  console.log("[store] addPathTask:", created.id, "node", pathNodeId);
  return { task: created };
}

/** Every task that came from the given Path nodes, completed ones included.
 *  A node's scheduled state on the Path view is derived from these. */
export async function getPathNodeTasks(nodeIds: string[]): Promise<Task[]> {
  const ids = nodeIds.filter(isUuid);
  const out: Task[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    out.push(...(await selectTasks("getPathNodeTasks", (q) => q.in("path_node_id", chunk))));
  }
  return out;
}

/** Tasks dated within [start, end], for finding open times. */
export async function getTasksBetween(start: string, end: string): Promise<Task[]> {
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  if (!ymd.test(start) || !ymd.test(end)) return [];
  return selectTasks("getTasksBetween", (q) => q.gte("date", start).lte("date", end));
}

export async function completeTask(id: string): Promise<Task | null> {
  const task = await updateTask(id, { completed: true });
  if (!task) console.log("[store] completeTask: not found", id);
  return task;
}

export async function deleteTask(id: string): Promise<boolean> {
  const removed = await deleteTaskIds("deleteTask", [id]);
  if (!removed) console.log("[store] deleteTask: not found", id);
  return removed > 0;
}

/** Deletes these tasks (the student's own only). Returns how many were removed. */
export async function deleteTasks(ids: string[]): Promise<number> {
  return deleteTaskIds("deleteTasks", ids);
}

export async function clearAllTasks(): Promise<void> {
  const { db, userId } = ctx();
  const { error, count } = await db.from("tasks").delete({ count: "exact" }).eq("user_id", userId);
  if (error) fail("clearAllTasks", error);
  console.log("[store] clearAllTasks — removed", count ?? 0, "tasks");
}

export async function toggleTask(id: string): Promise<Task | null> {
  const task = await getTask(id);
  if (!task) {
    console.log("[store] toggleTask: not found", id);
    return null;
  }
  return updateTask(id, { completed: !task.completed });
}

export async function updateTask(id: string, patch: Partial<Omit<Task, "id">>): Promise<Task | null> {
  if (!isUuid(id)) return null;
  // Round 5A 4.3: a range task moved by any path (calendar, AI, Today, undo)
  // keeps its length in days, and its end never lands before its start.
  if (patch.date != null && !Object.prototype.hasOwnProperty.call(patch, "endDate") && !missingTaskColumns.isMissing("end_date")) {
    const current = await getTask(id);
    if (current?.endDate && current.date !== patch.date) patch = { ...patch, endDate: shiftedEndDate(current, patch.date) };
  }
  const row = taskPatchToRow(patch);
  if (Object.keys(row).length === 0) return getTask(id);
  const { db, userId } = ctx();
  const run = (r: Record<string, unknown>) =>
    taskQuery(() => {
      const kept = withoutMissingColumns(r);
      // Only an optional column was changing and the database doesn't have it yet.
      if (Object.keys(kept).length === 0) return db.from("tasks").select(taskColumns()).eq("user_id", userId).eq("id", id).maybeSingle();
      return db.from("tasks").update(kept).eq("user_id", userId).eq("id", id).select(taskColumns()).maybeSingle();
    });
  let { data, error } = await run(row);
  // Reopening an old path step while its node already has another open step
  // would break the one-open-step rule. The reopened task stays, as an
  // ordinary task without the link.
  if (error && isActivePathStepConflict(error)) {
    console.log("[store] updateTask: reopened path step unlinked, node already has an open step", id);
    ({ data, error } = await run({ ...row, path_node_id: null }));
  }
  if (error) fail("updateTask", error);
  if (!data) {
    console.log("[store] updateTask: not found", id);
    return null;
  }
  return taskFromRow(data as unknown as TaskRow);
}

/** One set of values written to several of the student's tasks (a whole series
 *  edited or undone together). Returns how many changed. */
export async function updateTasksByIds(ids: string[], patch: Partial<Omit<Task, "id">>): Promise<number> {
  const valid = ids.filter(isUuid);
  const row = taskPatchToRow(patch);
  if (valid.length === 0 || Object.keys(row).length === 0) return 0;
  const { db, userId } = ctx();
  let changed = 0;
  for (let i = 0; i < valid.length; i += 200) {
    const chunk = valid.slice(i, i + 200);
    const { data, error } = await taskQuery(() => {
      const kept = withoutMissingColumns(row);
      if (Object.keys(kept).length === 0) return db.from("tasks").select("id").eq("user_id", userId).in("id", []);
      return db.from("tasks").update(kept).eq("user_id", userId).in("id", chunk).select("id");
    });
    if (error) fail("updateTasksByIds", error);
    changed += data?.length ?? 0;
  }
  return changed;
}

/** Every task in the same repeating series, this one included. */
export async function getSeriesTasks(task: Pick<Task, "recurring">): Promise<Task[]> {
  const parentId = task.recurring?.parentId;
  if (!parentId) return [];
  return selectTasks("getSeriesTasks", (q) => q.eq("recurring_parent_id", parentId));
}

// ─── Recurring task functions ─────────────────────────────────────────────────

export async function addRecurringTask(
  task: Omit<Task, "id">,
  recurring: {
    frequency: "daily" | "weekly" | "monthly" | "yearly";
    daysOfWeek?: number[];
    endDate?: string;
    occurrences?: number;
  }
): Promise<Task[]> {
  const { db, userId } = ctx();
  const parentId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  // Bug bash K18: School blocks skip no-school days.
  const dates = expandRecurrence(task.date, recurring).filter((d) => task.kind !== "school" || !noSchoolDay(d));
  console.log("[store] addRecurringTask start — parentId:", parentId, "| freq:", recurring.frequency, "| from:", task.date, "| instances:", dates.length);
  if (dates.length === 0) return [];

  // One read for duplicate checks across the whole series, then a bulk insert.
  const existing = await selectTasks("addRecurringTask", (q) =>
    q.gte("date", dates[0]).lte("date", dates[dates.length - 1]).eq("completed", false)
  );
  // Weekly with no day picked means the day the series starts on (see
  // expandRecurrence). Store that day so the task reads "Every Monday".
  const daysOfWeek =
    recurring.frequency === "weekly" && !recurring.daysOfWeek?.length
      ? [new Date(`${task.date}T12:00:00Z`).getUTCDay()]
      : recurring.daysOfWeek;
  const rec: RecurringConfig = {
    enabled: true,
    frequency: recurring.frequency,
    daysOfWeek,
    endDate: recurring.endDate,
    parentId,
  };
  const results: (Task & { wasDuplicate?: boolean })[] = [];
  const toInsert: { index: number; row: Record<string, unknown> }[] = [];
  for (const date of dates) {
    const instance = { ...task, date, recurring: rec };
    const duplicate = findDuplicateIn(existing, instance);
    if (duplicate) {
      results.push({ ...duplicate, wasDuplicate: true });
    } else {
      toInsert.push({ index: results.length, row: newTaskRow(userId, instance) });
      results.push(null as unknown as Task);
    }
  }
  for (let i = 0; i < toInsert.length; i += 500) {
    const chunk = toInsert.slice(i, i + 500);
    const { data, error } = await taskQuery(() =>
      db.from("tasks").insert(chunk.map((c) => withoutMissingColumns(c.row))).select(taskColumns())
    );
    if (error) fail("addRecurringTask", error);
    // Inserted rows come back in insert order.
    (data as unknown as TaskRow[]).forEach((r, k) => {
      results[chunk[k].index] = taskFromRow(r);
    });
  }

  console.log("[store] addRecurringTask done — created:", toInsert.length, "of", results.length, "instances for parentId:", parentId);
  return results;
}

export async function deleteRecurringTask(taskId: string, deleteAll: boolean): Promise<number> {
  const task = await getTask(taskId);
  if (!task) {
    console.log("[store] deleteRecurringTask: task not found", taskId);
    return 0;
  }
  if (deleteAll && task.recurring?.parentId) {
    const { db, userId } = ctx();
    const { data, error } = await db
      .from("tasks")
      .delete()
      .eq("user_id", userId)
      .eq("recurring_parent_id", task.recurring.parentId)
      .select("id");
    if (error) fail("deleteRecurringTask", error);
    console.log("[store] deleteRecurringTask all — parentId:", task.recurring.parentId, "| removed:", data?.length ?? 0);
    return data?.length ?? 0;
  }
  return deleteTaskIds("deleteRecurringTask", [taskId]);
}

export async function updateRecurringTask(
  taskId: string,
  patch: Partial<Omit<Task, "id" | "recurring">>,
  updateAll: boolean
): Promise<number> {
  const task = await getTask(taskId);
  if (!task) {
    console.log("[store] updateRecurringTask: task not found", taskId);
    return 0;
  }
  if (updateAll && task.recurring?.parentId) {
    const row = taskPatchToRow(patch);
    if (Object.keys(row).length === 0) return 0;
    const { db, userId } = ctx();
    const { data, error } = await db
      .from("tasks")
      .update(row)
      .eq("user_id", userId)
      .eq("recurring_parent_id", task.recurring.parentId)
      .select("id");
    if (error) fail("updateRecurringTask", error);
    console.log("[store] updateRecurringTask all — parentId:", task.recurring.parentId, "| updated:", data?.length ?? 0);
    return data?.length ?? 0;
  }
  return (await updateTask(taskId, patch)) ? 1 : 0;
}

export async function getRecurringTasks(): Promise<Record<string, Task[]>> {
  const groups: Record<string, Task[]> = {};
  for (const t of await selectTasks("getRecurringTasks", (q) => q.not("recurring_parent_id", "is", null))) {
    if (t.recurring?.enabled && t.recurring.parentId) {
      (groups[t.recurring.parentId] ??= []).push(t);
    }
  }
  return groups;
}

// ─── Voice log functions ──────────────────────────────────────────────────────

const MAX_VOICE_LOGS = 100;

export async function getAllVoiceLogs(): Promise<VoiceLogEntry[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("voice_logs")
    .select("at, text, response, action, ok")
    .eq("user_id", userId)
    .order("id", { ascending: false })
    .limit(MAX_VOICE_LOGS);
  if (error) fail("getAllVoiceLogs", error);
  return (data ?? []).map((r: VoiceLogEntry) => ({ ...r, at: iso(r.at) }));
}

export async function addVoiceLog(entry: Omit<VoiceLogEntry, "at">): Promise<void> {
  const { db, userId } = ctx();
  const { error } = await db
    .from("voice_logs")
    .insert({ user_id: userId, text: entry.text, response: entry.response, action: entry.action, ok: entry.ok });
  if (error) fail("addVoiceLog", error);
  await updateProfile("addVoiceLog", { last_voice_command: entry.text, last_voice_response: entry.response });

  const { data: old, error: oldError } = await db
    .from("voice_logs")
    .select("id")
    .eq("user_id", userId)
    .order("id", { ascending: false })
    .range(MAX_VOICE_LOGS, MAX_VOICE_LOGS + PAGE - 1);
  if (oldError) fail("addVoiceLog", oldError);
  const oldIds = (old ?? []).map((r: { id: number }) => r.id);
  if (oldIds.length) {
    const { error: delError } = await db.from("voice_logs").delete().eq("user_id", userId).in("id", oldIds);
    if (delError) fail("addVoiceLog", delError);
  }
  console.log("[store] addVoiceLog action:", entry.action, "| ok:", entry.ok);
}

// ─── Calendar functions ───────────────────────────────────────────────────────

const DEFAULT_CALENDAR_ORDER = ["cal_all", "cal_personal", "cal_work", "cal_study"];

export async function getAllCalendars(): Promise<CalendarDef[]> {
  return requestMemo("calendars", readCalendars);
}

// Fixed: All, School, No school (lib/calendars.ts). The calendars table is no
// longer read; its rows are left in place for older tasks' ids.
async function readCalendars(): Promise<CalendarDef[]> {
  return CALENDARS.map((c) => ({ ...c }));
}

/** Alias of getAllCalendars — used by calendar-intelligence code (voice-handler, voice-agent-tools). */
export async function getCalendars(): Promise<CalendarDef[]> {
  return getAllCalendars();
}

export async function getTasksByCalendar(calendarId: string): Promise<Task[]> {
  return (await getAllTasks()).filter((t) => (t.calendarId ?? "cal_all") === calendarId);
}

type TaskFilter = { title?: string; calendarId?: string; dateRange?: { start: string; end: string } };

function matchesFilter(t: Task, filter: TaskFilter): boolean {
  const hasFilter = !!(filter.title || filter.calendarId || filter.dateRange);
  let matches = !hasFilter;
  if (filter.title) {
    const keyword = filter.title.trim().toLowerCase();
    if (keyword && t.title.toLowerCase().includes(keyword)) matches = true;
  }
  if (filter.calendarId) {
    if ((t.calendarId ?? "cal_all") === filter.calendarId) matches = true;
  }
  if (filter.dateRange) {
    if (t.date >= filter.dateRange.start && t.date <= filter.dateRange.end) matches = true;
  }
  return matches;
}

/** Moves all tasks matching the given filter to a different calendar. Returns the count moved. */
export async function moveTasksToCalendar(filter: TaskFilter, targetCalendarId: string): Promise<number> {
  const ids = (await getTasksMatchingFilter(filter)).map((t) => t.id);
  const { db, userId } = ctx();
  let moved = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from("tasks")
      .update({ calendar_id: targetCalendarId })
      .eq("user_id", userId)
      .in("id", ids.slice(i, i + 200))
      .select("id");
    if (error) fail("moveTasksToCalendar", error);
    moved += data?.length ?? 0;
  }
  console.log("[store] moveTasksToCalendar:", JSON.stringify(filter), "->", targetCalendarId, "| moved:", moved);
  return moved;
}

/** Dry-run version of moveTasksToCalendar's matching logic — used to preview
 *  affected tasks (for confirm-tier gating and undo snapshots) before mutating. */
export async function getTasksMatchingFilter(filter: TaskFilter): Promise<Task[]> {
  return (await getAllTasks()).filter((t) => matchesFilter(t, filter));
}

// ─── Event functions ──────────────────────────────────────────────────────────
// Standalone events were never shown in the UI and have no table; kept so the
// AppState shape doesn't change.

export async function addEvent(event: Omit<CalendarEvent, "id">): Promise<CalendarEvent> {
  return { id: uid("ev"), ...event };
}

// ─── Profile (user, weekly plan, onboarding, timezone) ────────────────────────

type ProfileRow = {
  display_name: string;
  email: string;
  is_high_school: boolean | null;
  onboarded_at: string | null;
  timezone: string;
  weekly_plan: string[];
  last_voice_command: string | null;
  last_voice_response: string | null;
  context_summary: string;
  context_interactions: number;
  context_updated_at: string;
  // Onboarding answers (migration 20260929000000). Absent on a database the
  // migration hasn't reached yet; see getProfileRow.
  help_focus?: string | null;
  slip_point?: string | null;
  day_view?: string | null;
  working_toward?: string | null;
  starting_intent?: string | null;
  week_start?: number;
};

const LEGACY_PROFILE_COLUMNS =
  "display_name, email, is_high_school, onboarded_at, timezone, weekly_plan, last_voice_command, last_voice_response, context_summary, context_interactions, context_updated_at";
const PROFILE_COLUMNS = `${LEGACY_PROFILE_COLUMNS}, help_focus, slip_point, day_view, working_toward, starting_intent`;
const missingWeekStart = createColumnMemo();

/** Postgres "undefined_column": the onboarding migration isn't applied yet. */
function isMissingColumn(error: { code?: string; message: string }): boolean {
  return error.code === "42703" || /column .* does not exist/i.test(error.message);
}

async function getProfileRow(where: string): Promise<ProfileRow> {
  const { db, userId } = ctx();
  const query = (columns: string) => db.from("profiles").select(columns).eq("user_id", userId).maybeSingle().overrideTypes<ProfileRow, { merge: false }>();
  const includeWeekStart = !missingWeekStart.isMissing("week_start");
  let { data, error } = await query(includeWeekStart ? `${PROFILE_COLUMNS}, week_start` : PROFILE_COLUMNS);
  if (includeWeekStart && schemaErrorKind(error) === "missing_column") {
    ({ data, error } = await query(PROFILE_COLUMNS));
    if (!error) {
      missingWeekStart.markMissing("week_start");
      warnSchemaOnce("profiles.week_start", "profiles.week_start is missing; using Sunday as the first day of the week");
    }
  }
  // The migration must ship before this code, but if it hasn't, reading the
  // profile should not take the whole app down: answers read as unanswered
  // (default behavior) and only saving them fails.
  if (error && isMissingColumn(error)) {
    console.warn("[store] profiles is missing the onboarding columns; apply migration 20260929000000");
    ({ data, error } = await db.from("profiles").select(LEGACY_PROFILE_COLUMNS).eq("user_id", userId).maybeSingle());
  }
  if (error) fail(where, error);
  if (!data) throw new Error(`[store] ${where}: no profile for this student`);
  return data;
}

async function updateProfile(where: string, row: Record<string, unknown>): Promise<void> {
  const { db, userId } = ctx();
  const { error } = await db.from("profiles").update(row).eq("user_id", userId);
  if (error) fail(where, error);
  if ("timezone" in row) forgetMemo("timezone");
}

// ─── Daily capacity (spacing brain) ─────────────────────────────────────────
// Read on its own, not in PROFILE_COLUMNS: until migration
// 20261010000000_profile_daily_capacity is applied the columns don't exist, and
// a missing column must not take the whole profile down with it.

/** The student's saved capacity, or null if never answered (or the columns
 *  aren't there yet). */
export async function getCapacity(): Promise<Capacity | null> {
  return requestMemo("capacity", async () => {
    const { db, userId } = ctx();
    const { data, error } = await db
      .from("profiles")
      .select("capacity_weekday_min, capacity_weekend_min")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as { capacity_weekday_min: number | null; capacity_weekend_min: number | null };
    if (row.capacity_weekday_min === null && row.capacity_weekend_min === null) return null;
    return {
      weekday: row.capacity_weekday_min ?? DEFAULT_CAPACITY.weekday,
      weekend: row.capacity_weekend_min ?? DEFAULT_CAPACITY.weekend,
    };
  });
}

/** Saves capacity; false when the columns don't exist yet (not applied). */
export async function setCapacity(cap: Capacity): Promise<boolean> {
  const { db, userId } = ctx();
  const { error } = await db
    .from("profiles")
    .update({ capacity_weekday_min: Math.round(cap.weekday), capacity_weekend_min: Math.round(cap.weekend) })
    .eq("user_id", userId);
  forgetMemo("capacity");
  if (error) {
    console.warn("[store] setCapacity:", error.message);
    return false;
  }
  return true;
}

/** Updates profile columns that a newer migration adds; false (and no error)
 *  when a column isn't there yet. Columns are tried one at a time so one
 *  missing column doesn't block the others. */
async function updateProfileOptional(where: string, row: Record<string, unknown>): Promise<boolean> {
  const { db, userId } = ctx();
  let all = true;
  for (const [column, value] of Object.entries(row)) {
    const { error } = await db.from("profiles").update({ [column]: value }).eq("user_id", userId);
    if (!error) continue;
    if (schemaErrorKind(error) === "missing_column") {
      warnSchemaOnce(`profiles.${column}`, `profiles.${column} is missing; apply the latest migrations`);
      all = false;
      continue;
    }
    fail(where, error);
  }
  return all;
}

/** First day of the week: 0 Sunday, 1 Monday, 6 Saturday. */
export async function setWeekStart(day: 0 | 1 | 6): Promise<boolean> {
  return updateProfileOptional("setWeekStart", { week_start: day });
}

/** Nudge times and quiet hours (migration 20261105050000); empty when the
 *  column isn't there yet. */
export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const { db, userId } = ctx();
  const { data, error } = await db.from("profiles").select("notification_prefs").eq("user_id", userId).maybeSingle();
  if (error || !data) return {};
  return parseNotificationPrefs((data as { notification_prefs?: unknown }).notification_prefs);
}

export async function setNotificationPrefs(prefs: NotificationPrefs): Promise<boolean> {
  // The proactive check's last run is the server's, never the settings form's.
  const { proactiveAt } = await getNotificationPrefs();
  const next = { ...parseNotificationPrefs(prefs), proactiveAt };
  if (!proactiveAt) delete next.proactiveAt;
  return updateProfileOptional("setNotificationPrefs", { notification_prefs: next });
}

/** Overnight 2, Phase 4: note that the proactive check ran (4-hour gate). */
export async function markProactiveRun(at: Date): Promise<boolean> {
  const prefs = await getNotificationPrefs();
  return updateProfileOptional("markProactiveRun", { notification_prefs: { ...prefs, proactiveAt: at.toISOString() } });
}

/** Every row the student owns, for "Export my data". Secrets are dropped
 *  (redactExportRow); a table the database doesn't have yet is skipped. */
export async function exportUserData(): Promise<Record<string, Record<string, unknown>[]>> {
  const { db, userId } = ctx();
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const table of EXPORT_TABLES) {
    const { data, error } = await db.from(table).select("*").eq("user_id", userId).limit(5000);
    if (error) {
      if (schemaErrorKind(error) === "missing_table") continue;
      fail(`exportUserData ${table}`, error);
    }
    out[table] = ((data ?? []) as Record<string, unknown>[]).map((row) => redactExportRow(table, row));
  }
  return out;
}

function userFromRow(r: ProfileRow): UserProfile {
  return {
    displayName: r.display_name,
    email: r.email,
    isHighSchool: r.is_high_school,
    onboardedAt: r.onboarded_at ? iso(r.onboarded_at) : null,
    timezone: isValidTimezone(r.timezone) ? r.timezone : DEFAULT_TIMEZONE,
    weekStart: r.week_start === 1 || r.week_start === 6 ? r.week_start : 0,
    ...preferencesFrom({
      helpFocus: r.help_focus,
      slipPoint: r.slip_point,
      dayView: r.day_view,
      workingToward: r.working_toward,
      startingIntent: r.starting_intent,
    }),
  };
}

function preferencesToRow(prefs: Partial<OnboardingPreferences>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if ("helpFocus" in prefs) row.help_focus = prefs.helpFocus ?? null;
  if ("slipPoint" in prefs) row.slip_point = prefs.slipPoint ?? null;
  if ("dayView" in prefs) row.day_view = prefs.dayView ?? null;
  if ("workingToward" in prefs) row.working_toward = prefs.workingToward ?? null;
  if ("startingIntent" in prefs) row.starting_intent = prefs.startingIntent ?? null;
  return row;
}

/** Saves the editable profile fields. The email comes from the sign-in account
 *  and is not editable here (cron jobs check it against the allowlist). */
export async function updateUser(patch: Partial<UserProfile>): Promise<void> {
  const row: Record<string, unknown> = {};
  if (typeof patch.displayName === "string") row.display_name = patch.displayName.trim().slice(0, 100);
  if (patch.timezone !== undefined && isValidTimezone(patch.timezone)) row.timezone = patch.timezone;
  if (Object.keys(row).length) await updateProfile("updateUser", row);
}

export async function setWeeklyPlan(items: string[]): Promise<void> {
  await updateProfile("setWeeklyPlan", { weekly_plan: items.filter((i) => typeof i === "string") });
}

/** Marks onboarding done and saves every answer (Round 4 Phase 6): the
 *  commitments as busy blocks on the calendar, each answer as a fact the
 *  student said, the planner's work-time and focus slots, school-night
 *  capacity, and the older profile preferences. Safe to run any number of
 *  times (Redo setup): commitments and onboarding facts are replaced, never
 *  added to. */
export async function completeOnboarding(answers: OnboardingSubmission): Promise<UserProfile> {
  const timezone = isValidTimezone(answers.timezone) ? answers.timezone : DEFAULT_TIMEZONE;
  const a = answers.answers;
  // Commitments first: if they fail, onboarding stays open and can be retried.
  if (a.commitments) await replaceCommitments(a.commitments, timezone);
  const facts = await saveOnboardingFacts(a);
  const slots = onboardingSlots(a);
  if (slots.preferredWorkTimes || slots.focusLength) {
    try {
      // Loaded here, not at the top: the context store uses "@/" imports that
      // the plain-node tests importing this file can't resolve.
      const { saveContextSlots } = await import("./context/store");
      await saveContextSlots(null, {
        ...(slots.preferredWorkTimes ? { preferredWorkTimes: slotValue(slots.preferredWorkTimes, "answer") } : {}),
        ...(slots.focusLength ? { focusLength: slotValue(slots.focusLength, "answer") } : {}),
      });
    } catch (err) {
      console.warn("[store] completeOnboarding — slots not saved:", err instanceof Error ? err.message : "unknown");
    }
  }
  if (a.schoolNightHours) {
    const weekday = Number(a.schoolNightHours) * 60;
    await setCapacity({ weekday, weekend: Math.min(720, Math.round(weekday * 1.6)) });
  }
  const row: Record<string, unknown> = {
    onboarded_at: new Date().toISOString(),
    timezone,
    ...preferencesToRow(answers.preferences),
  };
  if (typeof answers.displayName === "string" && answers.displayName.trim()) row.display_name = answers.displayName.trim().slice(0, 100);
  await updateProfile("completeOnboarding", row);
  console.log(
    "[store] completeOnboarding — timezone:",
    timezone,
    "| commitments:",
    a.commitments ? a.commitments.length : "unchanged",
    "| facts:",
    facts
  );
  return userFromRow(await getProfileRow("completeOnboarding"));
}

/** Replaces the facts an earlier setup saved with this one's. Best effort:
 *  facts never block finishing onboarding. Returns how many were kept. */
async function saveOnboardingFacts(answers: OnboardingSubmission["answers"]): Promise<number> {
  const facts = onboardingFacts(answers);
  const { db, userId } = ctx();
  try {
    if (!missingFactColumns.isMissing("facts")) {
      const { error } = await db
        .from("context_entries")
        .delete()
        .eq("user_id", userId)
        .is("project_id", null)
        .or(`slot_key.like.${ONBOARDING_SLOT_PREFIX}%,slot_key.in.(preferredWorkTimes,focusLength)`);
      if (error) noteMissingFactColumns(error);
    }
    let kept = 0;
    for (const f of facts) {
      const saved = await addContextEntry({
        category: f.category,
        fact: f.fact,
        source: "manual",
        factSource: "said",
        factCategory: f.factCategory,
        slotKey: f.slotKey,
      });
      if (saved) kept++;
    }
    return kept;
  } catch (err) {
    console.warn("[store] completeOnboarding — facts not saved:", err instanceof Error ? err.message : "unknown");
    return 0;
  }
}

/** Changes some onboarding answers without re-running setup (Settings, and
 *  clearing the starting intent once the student has used or dismissed it). */
export async function updatePreferences(patch: PreferencesPatch): Promise<UserProfile> {
  const row = preferencesToRow(patch);
  if (Object.keys(row).length) await updateProfile("updatePreferences", row);
  return userFromRow(await getProfileRow("updatePreferences"));
}

/** Leaves exactly one onboarding School series describing `hours`, or none
 *  when the student skipped school hours. Every earlier onboarding series is
 *  removed first, which is what makes repeated setup idempotent. Canvas
 *  items, one-off "school" tasks and anything else are never touched. */
export async function replaceSchoolBlock(hours: SchoolHours | null, timezone: string): Promise<void> {
  const { db, userId } = ctx();
  const recurring = await selectTasks("replaceSchoolBlock", (q) =>
    q.not("recurring_parent_id", "is", null).eq("kind", "school")
  );
  const today = getUserToday(timezone);
  const plan = planSchoolReplace(recurring, hours, today, addDaysYMD(today, SCHOOL_SERIES_WEEKS * 7));
  const stale = plan.deleteSeries;
  if (stale.length) {
    const { data, error } = await db
      .from("tasks")
      .delete()
      .eq("user_id", userId)
      .in("recurring_parent_id", stale)
      .select("id");
    if (error) fail("replaceSchoolBlock", error);
    console.log("[store] replaceSchoolBlock — removed series:", stale.length, "| rows:", data?.length ?? 0);
  }
  if (plan.add) await addRecurringTask(plan.add.task, plan.add.recurring);
}

// ─── Commitments ("When are you already busy?") ─────────────────────────────
// No table of their own: the recurring busy blocks on the calendar are the
// record, and each series id says which commitment and repeat it came from
// (lib/commitments.ts). Saving replaces every series, so the editor in
// onboarding and Settings → Schedule can't stack duplicates.

/** The student's commitments, read back from their busy blocks. A School
 *  block saved before commitments existed shows up as a School commitment. */
export async function getCommitments(): Promise<Commitment[]> {
  const series = await selectTasks("getCommitments", (q) => q.like("recurring_parent_id", "cmt_%"));
  const list = commitmentsFromTasks(series.filter(isCommitmentTask));
  if (list.length) return list;
  const school = await selectTasks("getCommitments school", (q) => q.not("recurring_parent_id", "is", null).eq("kind", "school"));
  const hours = schoolHoursFromTasks(school);
  return hours ? [commitmentFromSchool(hours)] : [];
}

/** Replaces every commitment series (and any older onboarding School series)
 *  with `list`, starting today. Past rows of a removed series go too, as
 *  "delete all" on a recurring task already does. */
export async function replaceCommitments(list: Commitment[], timezone: string): Promise<number> {
  const { db, userId } = ctx();
  const [series, school] = await Promise.all([
    selectTasks("replaceCommitments", (q) => q.like("recurring_parent_id", "cmt_%")),
    selectTasks("replaceCommitments school", (q) => q.not("recurring_parent_id", "is", null).eq("kind", "school")),
  ]);
  const stale = Array.from(
    new Set([...series.filter(isCommitmentTask).map((t) => t.recurring!.parentId!), ...schoolSeriesIds(school)])
  );
  for (let i = 0; i < stale.length; i += 100) {
    const { error } = await db
      .from("tasks")
      .delete()
      .eq("user_id", userId)
      .in("recurring_parent_id", stale.slice(i, i + 100));
    if (error) fail("replaceCommitments", error);
  }
  const today = getUserToday(timezone);
  const rows = commitmentTasks(list, today, Date.now().toString(36)).map((t) => newTaskRow(userId, t));
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await taskQuery(() => db.from("tasks").insert(chunk.map(withoutMissingColumns)).select("id"));
    if (error) fail("replaceCommitments", error);
  }
  console.log("[store] replaceCommitments — removed series:", stale.length, "| commitments:", list.length, "| rows:", rows.length);
  // Round 5A Phase 3: a school or work commitment gives that area a project.
  await ensureAreaProjects({ commitmentKinds: list.map((c) => c.kind) });
  return rows.length;
}

/** "Restart onboarding": the first-run flow shows again on next load. */
export async function restartOnboarding(): Promise<void> {
  await updateProfile("restartOnboarding", { onboarded_at: null });
  console.log("[store] restartOnboarding");
}

// ─── Plan functions ───────────────────────────────────────────────────────────

type PlanRow = {
  id: string;
  title: string;
  description: string;
  task_ids: string[];
  task_count: number;
  color: string;
  created_at: string;
  kind?: string | null;
  /** Only once migration 20261114020000 has run (plans are read with `*`). */
  last_opened_at?: string | null;
};

function planFromRow(r: PlanRow): Plan {
  const plan: Plan = {
    id: r.id,
    title: r.title,
    description: r.description,
    taskIds: [...(r.task_ids ?? [])],
    // A key into the series palette. Old rows hold a hex until the migration runs.
    color: projectSeries(r.color, r.id),
    createdAt: r.created_at,
    taskCount: r.task_count,
    ...(r.kind === "school" || r.kind === "work" ? { kind: r.kind } : {}),
  };
  if (r.last_opened_at) plan.lastOpenedAt = iso(r.last_opened_at);
  return plan;
}

export async function getAllPlans(): Promise<Plan[]> {
  const { db, userId } = ctx();
  const rows = await selectAll<PlanRow>("getAllPlans", (from, to) =>
    db.from("plans").select("*").eq("user_id", userId).order("created_at").order("id").range(from, to)
  );
  return rows.map(planFromRow);
}

const missingPlanKind = createColumnMemo();

/** Bug bash K18: the student said there's no school on `date`. Takes that
 *  day's School blocks off (only repeating School blocks, never a test or an
 *  assignment) and returns how many. */
export async function clearSchoolDay(date: string): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 0;
  const day = await selectTasks("clearSchoolDay", (q) => q.eq("date", date));
  const ids = day.filter((t) => t.kind === "school" && !!t.recurring?.parentId).map((t) => t.id);
  return ids.length ? deleteTaskIds("clearSchoolDay", ids) : 0;
}

/** Round 5A Phase 3: creates the School and/or Work project the student has
 *  told Tangent about (lib/school-work.ts areasFor), once each. Never throws:
 *  an area project is a nicety, so the caller's save always stands. Does
 *  nothing before migration 20261114000000_plan_kind runs. */
export async function ensureAreaProjects(signals: AreaSignals): Promise<PlanKind[]> {
  const wanted = areasFor(signals);
  if (wanted.length === 0 || missingPlanKind.isMissing("kind")) return [];
  try {
    const { db, userId } = ctx();
    const { data, error } = await db.from("plans").select("id, kind, color").eq("user_id", userId);
    if (error) {
      if (schemaErrorKind(error) === "missing_column") {
        missingPlanKind.markMissing("kind");
        warnSchemaOnce("plans.kind", "plans.kind is missing; apply the migrations in docs/MANUAL-STEPS.md");
        return [];
      }
      fail("ensureAreaProjects", error);
    }
    const existing = (data ?? []) as { id: string; kind: PlanKind | null; color: string | null }[];
    const toMake = missingAreas(wanted, existing);
    const used: SeriesKey[] = existing.map((p) => projectSeries(p.color, p.id));
    const made: PlanKind[] = [];
    for (const kind of toMake) {
      const color = assignProjectColor(used);
      used.push(color);
      const { error: insertError } = await db
        .from("plans")
        .insert({ user_id: userId, title: AREA_TITLE[kind], description: "", task_ids: [], task_count: 0, color, kind });
      // 23505: a parallel request made it first. That's the goal anyway.
      if (insertError && insertError.code !== "23505") fail("ensureAreaProjects", insertError);
      if (!insertError) made.push(kind);
    }
    if (made.length) console.log("[store] ensureAreaProjects — created:", made.join(", "));
    return made;
  } catch (e) {
    console.warn("[store] ensureAreaProjects failed:", e instanceof Error ? e.message : e);
    return [];
  }
}

export async function addPlan(plan: Omit<Plan, "id" | "createdAt" | "color">): Promise<Plan> {
  const { db, userId } = ctx();
  const { data: existing, error: colorError } = await db
    .from("plans")
    .select("id, color")
    .eq("user_id", userId)
    .order("created_at")
    .order("id");
  if (colorError) fail("addPlan", colorError);
  const usedColors: SeriesKey[] = ((existing ?? []) as { id: string; color: string | null }[]).map((p) =>
    projectSeries(p.color, p.id)
  );
  const { data, error } = await db
    .from("plans")
    .insert({
      user_id: userId,
      title: plan.title,
      description: plan.description ?? "",
      task_ids: plan.taskIds.filter(isUuid),
      task_count: plan.taskCount,
      color: assignProjectColor(usedColors),
    })
    .select("*")
    .single();
  if (error) fail("addPlan", error);
  const newPlan = planFromRow(data as PlanRow);
  console.log("[store] addPlan:", newPlan.id, "tasks:", newPlan.taskIds.length);
  return newPlan;
}

/** Creates a plan and its tasks together: one duplicate-check read over the
 *  plan's date range, the plan row, ONE bulk insert of the tasks with plan_id
 *  already set, then the plan's task list. Replaces addTask ×N + addPlan +
 *  updateTask ×N. Tasks that duplicate an existing open task are skipped (the
 *  same rule as addTask) and reported, so undo never deletes a pre-existing task.
 *  The optional hooks report each row as soon as it exists, so a caller that
 *  rolls back (lib/pipeline/apply-core.ts) can undo them even if a later step
 *  in here fails. */
export async function addPlanWithTasks(
  plan: { title: string; description?: string },
  tasks: Omit<Task, "id" | "planId">[],
  hooks: { onPlanCreated?: (planId: string) => void; onTasksInserted?: (tasks: Task[]) => void } = {}
): Promise<{ plan: Plan; tasks: Task[]; skippedDuplicates: number }> {
  const { db, userId } = ctx();
  const dates = tasks.map((t) => t.date).sort();
  const existing = dates.length
    ? await selectTasks("addPlanWithTasks", (q) => q.gte("date", dates[0]).lte("date", dates[dates.length - 1]).eq("completed", false))
    : [];
  const fresh: Omit<Task, "id" | "planId">[] = [];
  let skippedDuplicates = 0;
  for (const t of tasks) {
    // Also dedupe within the plan itself.
    if (findDuplicateIn(existing, t) || findDuplicateIn(fresh as Task[], t)) skippedDuplicates++;
    else fresh.push(t);
  }

  const created = await addPlan({ title: plan.title, description: plan.description ?? "", taskIds: [], taskCount: 0 });
  hooks.onPlanCreated?.(created.id);
  const inserted: Task[] = [];
  for (let i = 0; i < fresh.length; i += 500) {
    const rows = fresh.slice(i, i + 500).map((t) => newTaskRow(userId, { ...t, planId: created.id }));
    const { data, error } = await taskQuery(() => db.from("tasks").insert(rows.map(withoutMissingColumns)).select(taskColumns()));
    if (error) {
      // A failed insert writes nothing; don't leave an empty plan behind.
      await deletePlan(created.id).catch(() => {});
      fail("addPlanWithTasks", error);
    }
    const batch = (data as unknown as TaskRow[]).map(taskFromRow);
    inserted.push(...batch);
    hooks.onTasksInserted?.(batch);
  }
  const taskIds = inserted.map((t) => t.id);
  const { error: linkError } = await db
    .from("plans")
    .update({ task_ids: taskIds, task_count: taskIds.length })
    .eq("user_id", userId)
    .eq("id", created.id);
  if (linkError) fail("addPlanWithTasks", linkError);
  console.log("[store] addPlanWithTasks:", created.id, "tasks:", taskIds.length, "| duplicates skipped:", skippedDuplicates);
  await attachFlowFacts(created.id, created.title).catch(() => undefined);
  return { plan: { ...created, taskIds, taskCount: taskIds.length }, tasks: inserted, skippedDuplicates };
}

/** Adds steps to an existing project: one bulk insert with plan_id set, the
 *  same duplicate rule as addPlanWithTasks, then the plan's task list. */
export async function addTasksToPlan(
  planId: string,
  tasks: Omit<Task, "id" | "planId">[]
): Promise<{ tasks: Task[]; skippedDuplicates: number }> {
  const { db, userId } = ctx();
  const { data: planRow, error: planError } = await db.from("plans").select("*").eq("user_id", userId).eq("id", planId).maybeSingle();
  if (planError) fail("addTasksToPlan", planError);
  if (!planRow) throw new Error("[store] addTasksToPlan: no such project");
  const dates = tasks.map((t) => t.date).sort();
  const existing = dates.length
    ? await selectTasks("addTasksToPlan", (q) => q.gte("date", dates[0]).lte("date", dates[dates.length - 1]).eq("completed", false))
    : [];
  const fresh: Omit<Task, "id" | "planId">[] = [];
  let skippedDuplicates = 0;
  for (const t of tasks) {
    if (findDuplicateIn(existing, t) || findDuplicateIn(fresh as Task[], t)) skippedDuplicates++;
    else fresh.push(t);
  }
  const inserted: Task[] = [];
  if (fresh.length > 0) {
    const rows = fresh.map((t) => newTaskRow(userId, { ...t, planId }));
    const { data, error } = await taskQuery(() => db.from("tasks").insert(rows.map(withoutMissingColumns)).select(taskColumns()));
    if (error) fail("addTasksToPlan", error);
    inserted.push(...(data as unknown as TaskRow[]).map(taskFromRow));
  }
  const plan = planFromRow(planRow as PlanRow);
  const taskIds = [...plan.taskIds, ...inserted.map((t) => t.id)];
  const { error: linkError } = await db
    .from("plans")
    .update({ task_ids: taskIds, task_count: taskIds.length })
    .eq("user_id", userId)
    .eq("id", planId);
  if (linkError) fail("addTasksToPlan", linkError);
  return { tasks: inserted, skippedDuplicates };
}

export async function getPlanById(planId: string): Promise<Plan | null> {
  if (!isUuid(planId)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db.from("plans").select("*").eq("user_id", userId).eq("id", planId).maybeSingle();
  if (error) fail("getPlanById", error);
  return data ? planFromRow(data as PlanRow) : null;
}

// ─── Plan nicknames (Pipeline V2, B3) ───────────────────────────────────────
// The student's own words for a plan ("eye see eff prep" → ICF Prep), saved
// when they confirm or tap a match, so the next request is sure at once.
// Owner-only RLS; at most PLAN_ALIAS_CAP per plan (also a trigger).

export const PLAN_ALIAS_CAP = 10;
let warnedNoAliases = false;

/** Saved nicknames by plan id. Empty (and a single warning) when the table
 *  isn't there yet, so matching works before the migration is applied. */
export async function getPlanAliases(): Promise<Map<string, string[]>> {
  const { db, userId } = ctx();
  const out = new Map<string, string[]>();
  const { data, error } = await db.from("plan_aliases").select("plan_id, alias_normalized").eq("user_id", userId).limit(1000);
  if (error) {
    if (!warnedNoAliases) console.warn("[store] getPlanAliases: skipped:", error.message);
    warnedNoAliases = true;
    return out;
  }
  for (const r of (data ?? []) as { plan_id: string; alias_normalized: string }[]) {
    out.set(r.plan_id, [...(out.get(r.plan_id) ?? []), r.alias_normalized]);
  }
  return out;
}

/** Saves the student's words as a nickname for their plan. Skips words that
 *  are only filler or the plan's own title, a nickname already saved, and a
 *  plan at the cap. Never throws: a nickname is a convenience. */
export async function savePlanAlias(planId: string, words: string): Promise<boolean> {
  try {
    if (!isUuid(planId)) return false;
    const alias = aliasFor(words);
    if (!alias || alias.length > 120) return false;
    const plan = await getPlanById(planId);
    if (!plan || aliasFor(plan.title) === alias) return false;
    const { db, userId } = ctx();
    const { count, error: countError } = await db
      .from("plan_aliases")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("plan_id", planId);
    if (countError || (count ?? 0) >= PLAN_ALIAS_CAP) return false;
    const { error } = await db.from("plan_aliases").insert({ user_id: userId, plan_id: planId, alias_normalized: alias });
    if (error && (error as DbError).code !== "23505") console.warn("[store] savePlanAlias:", error.message);
    return !error;
  } catch (e) {
    console.warn("[store] savePlanAlias:", e instanceof Error ? e.message : e);
    return false;
  }
}

// ─── AI decision records (Pipeline V2, B9) ──────────────────────────────────
// One ai_decisions row per intake request: what Tangent understood and how it
// ended (lib/pipeline/decisions.ts). Students can read and delete their rows
// (RLS); only the server writes them, so inserts and updates use the
// service-role client with user_id set explicitly. Deleting a row never
// touches calendar data. Never throws: the record must not break a request.

/**
 * The pipeline's only use of the service-role client: ai_decisions writes
 * (students may read and delete their own rows, but not write them) and the
 * retention purge. user_id always comes from the request context (withUser's
 * signed-in student, or runAsUser for cron), never from a request body.
 * plan_aliases, change_sets and events use the session client.
 */
const decisionsAdmin = {
  forStudent() {
    const { userId } = ctx();
    const db = createAdminClient();
    return { userId, table: () => db.from("ai_decisions") };
  },
  purge: () => createAdminClient().rpc("purge_old_ai_decisions"),
};

let warnedNoDecisions = false;
function warnDecisions(where: string, e: unknown) {
  if (warnedNoDecisions) return;
  warnedNoDecisions = true;
  const message = e instanceof Error ? e.message : (e as { message?: string } | null)?.message ?? String(e);
  console.warn(`[store] ${where}: decision not recorded:`, message);
}

/** Deletes every student's decision rows older than RETENTION_DAYS (the
 *  migration's purge_old_ai_decisions). Daily, from /api/cron/proactive.
 *  Needs no request context. Returns rows removed, or null if it couldn't. */
export async function purgeOldDecisions(): Promise<number | null> {
  try {
    const { data, error } = await decisionsAdmin.purge();
    if (error) {
      warnDecisions("purgeOldDecisions", error);
      return null;
    }
    return typeof data === "number" ? data : 0;
  } catch (e) {
    warnDecisions("purgeOldDecisions", e);
    return null;
  }
}

const missingFactsUsed = createColumnMemo();

/**
 * Saves which facts shaped this change set or decision (Round 4,
 * 20261110020000_facts_used.sql): a list of {id, text}, never the prompt.
 * Its own update after the row is written, so a missing column only loses
 * this line. Best effort, never throws.
 */
export async function attachFactsUsed(table: "change_sets" | "ai_decisions", id: string, facts = factsUsedThisRequest()): Promise<void> {
  if (!facts.length || !isUuid(id) || missingFactsUsed.isMissing(table)) return;
  try {
    const { db, userId } = ctx();
    const value = facts.slice(0, 15).map((f) => ({ id: f.id, text: f.text.slice(0, 200) }));
    // Students can't write ai_decisions themselves (see decisionsAdmin).
    const client = table === "ai_decisions" ? createAdminClient() : db;
    const { error } = await client.from(table).update({ facts_used: value }).eq("user_id", userId).eq("id", id);
    if (!error) return;
    if (schemaErrorKind(error) === "missing_column") {
      missingFactsUsed.markMissing(table);
      warnSchemaOnce(`${table}.facts_used`, `${table}.facts_used missing; apply 20261110020000_facts_used.sql (docs/MANUAL-STEPS.md). Plans work without "Used: …" until then.`);
      return;
    }
    console.warn(`[store] attachFactsUsed(${table}):`, error.code ?? "unknown");
  } catch {
    // A nicety; the change itself is saved.
  }
}

/** One confirmed plan change and the facts it used (Round 5B: the map links
 *  facts to the projects that used them). `planTitle` is the new plan's
 *  title for an add_plan change set, whose id isn't stored on the row. */
export type FactUsage = { planId: string | null; planTitle: string | null; factIds: string[] };

/**
 * The student's confirmed change sets that recorded facts_used, newest first
 * (at most 200). Empty when the column is missing (the migration hasn't run)
 * or on any error: the map just draws no usage lines.
 */
export async function listFactUsage(): Promise<FactUsage[]> {
  if (missingFactsUsed.isMissing("change_sets")) return [];
  try {
    const { db, userId } = ctx();
    const { data, error } = await db
      .from("change_sets")
      .select("target_plan_id, ops, facts_used")
      .eq("user_id", userId)
      .eq("status", "confirmed")
      .not("facts_used", "is", null)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      if (schemaErrorKind(error) === "missing_column") missingFactsUsed.markMissing("change_sets");
      return [];
    }
    const out: FactUsage[] = [];
    for (const row of (data ?? []) as { target_plan_id: string | null; ops: unknown; facts_used: unknown }[]) {
      const factIds = (Array.isArray(row.facts_used) ? row.facts_used : [])
        .map((f) => (f && typeof f === "object" ? String((f as { id?: unknown }).id ?? "") : ""))
        .filter(Boolean);
      if (!factIds.length) continue;
      const addPlan = (Array.isArray(row.ops) ? row.ops : []).find((o) => o && typeof o === "object" && (o as { op?: unknown }).op === "add_plan") as
        | { title?: unknown }
        | undefined;
      out.push({ planId: row.target_plan_id ?? null, planTitle: typeof addPlan?.title === "string" ? addPlan.title : null, factIds });
    }
    return out;
  } catch {
    return [];
  }
}

/** Inserts the request's decision row; its id, or null if it couldn't. */
export async function recordDecision(input: DecisionInput): Promise<string | null> {
  try {
    const { userId, table } = decisionsAdmin.forStudent();
    // user_id goes last: nothing in the input can name another student.
    const { data, error } = await table()
      .insert({ ...decisionColumns(input), user_id: userId })
      .select("id")
      .single();
    if (error) {
      warnDecisions("recordDecision", error);
      return null;
    }
    const id = (data as { id: string }).id;
    await attachFactsUsed("ai_decisions", id);
    return id;
  } catch (e) {
    warnDecisions("recordDecision", e);
    return null;
  }
}

/**
 * Moves the student's decision row (found by its id, ChangeSet or undo entry)
 * to `outcome` when OUTCOME_TRANSITIONS allows it; otherwise leaves it. The
 * update is conditional on the outcome read, so racing writers can't skip a
 * step. `link` fills in the ChangeSet, undo entry or chosen plan.
 */
export async function setDecisionOutcome(
  where: { id?: string | null; changeSetId?: string | null; actionId?: string | null },
  outcome: Outcome,
  link: { changeSetId?: string | null; actionId?: string | null; chosenPlanId?: string | null } = {}
): Promise<boolean> {
  try {
    const key: [string, string] | null = isUuid(where.id)
      ? ["id", where.id]
      : isUuid(where.changeSetId)
        ? ["change_set_id", where.changeSetId]
        : isUuid(where.actionId)
          ? ["action_id", where.actionId]
          : null;
    if (!key) return false;
    const { userId, table } = decisionsAdmin.forStudent();
    const { data: row, error } = await table()
      .select("id, outcome")
      .eq("user_id", userId)
      .eq(key[0], key[1])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      warnDecisions("setDecisionOutcome", error);
      return false;
    }
    const found = row as { id: string; outcome: unknown } | null;
    if (!found || !isOutcome(found.outcome) || !canTransition(found.outcome, outcome)) return false;
    const patch: Record<string, unknown> = { outcome, updated_at: new Date().toISOString() };
    if (isUuid(link.changeSetId)) patch.change_set_id = link.changeSetId;
    if (isUuid(link.actionId)) patch.action_id = link.actionId;
    if (isUuid(link.chosenPlanId)) patch.chosen_plan_id = link.chosenPlanId;
    const { data: moved, error: updateError } = await table()
      .update(patch)
      .eq("user_id", userId)
      .eq("id", found.id)
      .eq("outcome", found.outcome)
      .select("id");
    if (updateError) warnDecisions("setDecisionOutcome", updateError);
    return (moved?.length ?? 0) > 0;
  } catch (e) {
    warnDecisions("setDecisionOutcome", e);
    return false;
  }
}

// Settings › AI Activity (step 3B) reads and deletes decision rows as the
// student (session client: RLS plus an explicit user_id filter). Deleting a
// row only ever touches ai_decisions, never tasks, plans, projects or
// change_sets.

const DECISION_COLUMNS =
  "id, created_at, updated_at, source, request_text, route, intent, confidence, via, plan_match, chosen_plan_id, pending_question, change_set_id, action_id, models, outcome";

export type DecisionRecord = {
  id: string;
  createdAt: string;
  updatedAt: string;
  source: "typed" | "voice";
  requestText: string;
  route: string;
  intent: string | null;
  confidence: number | null;
  via: string;
  planMatch: { decision?: string; candidates?: { id: string; score: number }[] } | null;
  chosenPlanId: string | null;
  pendingQuestion: { action?: string; kind?: string; candidates?: number } | null;
  changeSetId: string | null;
  actionId: string | null;
  models: string[];
  outcome: string;
};

type DecisionRow = {
  id: string;
  created_at: string;
  updated_at: string;
  source: "typed" | "voice";
  request_text: string | null;
  route: string;
  intent: string | null;
  confidence: number | null;
  via: string;
  plan_match: DecisionRecord["planMatch"];
  chosen_plan_id: string | null;
  pending_question: DecisionRecord["pendingQuestion"];
  change_set_id: string | null;
  action_id: string | null;
  models: unknown;
  outcome: string;
};

function decisionFromRow(r: DecisionRow): DecisionRecord {
  return {
    id: r.id,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    source: r.source,
    requestText: r.request_text ?? "",
    route: r.route,
    intent: r.intent,
    confidence: r.confidence,
    via: r.via,
    planMatch: r.plan_match,
    chosenPlanId: r.chosen_plan_id,
    pendingQuestion: r.pending_question,
    changeSetId: r.change_set_id,
    actionId: r.action_id,
    models: Array.isArray(r.models) ? r.models.filter((m): m is string => typeof m === "string") : [],
    outcome: r.outcome,
  };
}

/** The student's decision rows since `sinceIso`, newest first (at most 1000).
 *  `pattern` is an ILIKE pattern on the request text. Empty when the table
 *  isn't there yet (migration not applied). */
export async function listDecisions(sinceIso: string, pattern?: string): Promise<DecisionRecord[]> {
  const { db, userId } = ctx();
  let q = db.from("ai_decisions").select(DECISION_COLUMNS).eq("user_id", userId).gte("created_at", sinceIso);
  if (pattern) q = q.ilike("request_text", pattern);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(PAGE);
  if (error) {
    warnDecisions("listDecisions", error);
    return [];
  }
  return ((data ?? []) as DecisionRow[]).map(decisionFromRow);
}

/** Deletes one of the student's decision rows. True when it was theirs and is gone. */
export async function deleteDecision(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db.from("ai_decisions").delete().eq("user_id", userId).eq("id", id).select("id");
  if (error) fail("deleteDecision", error);
  return (data?.length ?? 0) > 0;
}

/** Deletes all of the student's decision rows. Returns how many. */
export async function clearDecisions(): Promise<number> {
  const { db, userId } = ctx();
  const { data, error } = await db.from("ai_decisions").delete().eq("user_id", userId).select("id");
  if (error) fail("clearDecisions", error);
  return data?.length ?? 0;
}

/** The student's own ai_usage rows in [fromIso, toIso] (owner columns). */
export async function getUsageBetween(
  fromIso: string,
  toIso: string
): Promise<{ createdAt: string; model: string; inputTokens: number; outputTokens: number; costUsd: number }[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("ai_usage")
    .select("created_at, model, input_tokens, output_tokens, est_cost_usd")
    .eq("user_id", userId)
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .limit(PAGE);
  if (error) {
    console.warn("[store] getUsageBetween:", error.message);
    return [];
  }
  return (
    (data ?? []) as { created_at: string; model: string; input_tokens: number | null; output_tokens: number | null; est_cost_usd: number | string | null }[]
  ).map((r) => ({
    createdAt: iso(r.created_at),
    model: r.model,
    inputTokens: r.input_tokens ?? 0,
    outputTokens: r.output_tokens ?? 0,
    costUsd: Number(r.est_cost_usd ?? 0),
  }));
}

/** Duplicates skipped when each of these ChangeSets was confirmed (the
 *  changeset_confirmed event's duplicates_skipped). */
export async function getSkippedDuplicates(changeSetIds: string[]): Promise<Map<string, number>> {
  const ids = changeSetIds.filter(isUuid);
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("events")
    .select("change_set_id, props")
    .eq("user_id", userId)
    .eq("type", "changeset_confirmed")
    .in("change_set_id", ids.slice(0, 100));
  if (error) {
    console.warn("[store] getSkippedDuplicates:", error.message);
    return out;
  }
  for (const r of (data ?? []) as { change_set_id: string | null; props: Record<string, unknown> | null }[]) {
    const n = r.props?.duplicates_skipped;
    if (r.change_set_id && typeof n === "number") out.set(r.change_set_id, n);
  }
  return out;
}

/** Puts a deleted plan back with its original id, title, colour and task list
 *  (undo of a delete_plan op). Its tasks are relinked by the caller. */
async function restorePlanRow(plan: Plan): Promise<void> {
  if (!isUuid(plan.id)) return;
  const { db, userId } = ctx();
  const { error } = await db.from("plans").upsert(
    {
      id: plan.id,
      user_id: userId,
      title: plan.title,
      description: plan.description ?? "",
      task_ids: plan.taskIds.filter(isUuid),
      task_count: plan.taskCount,
      color: plan.color,
      created_at: plan.createdAt,
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (error) fail("restorePlanRow", error);
}

/** Deletes the plans in `planIds` that no task links to any more (a confirmed
 *  delete that emptied them, A2) and returns them for the undo snapshot. A
 *  plan that gained a task since the confirmation was shown stays. */
export async function deleteEmptiedPlans(planIds: readonly string[]): Promise<Plan[]> {
  const ids = planIds.filter(isUuid);
  if (ids.length === 0) return [];
  const { db, userId } = ctx();
  const [plans, linked] = await Promise.all([
    db.from("plans").select("*").eq("user_id", userId).in("id", ids),
    db.from("tasks").select("plan_id").eq("user_id", userId).in("plan_id", ids),
  ]);
  if (plans.error) fail("deleteEmptiedPlans", plans.error);
  if (linked.error) fail("deleteEmptiedPlans", linked.error);
  const stillUsed = new Set((linked.data ?? []).map((r: { plan_id: string }) => r.plan_id));
  const removed: Plan[] = [];
  for (const row of (plans.data ?? []) as PlanRow[]) {
    if (stillUsed.has(row.id)) continue;
    if (await deletePlan(row.id)) removed.push(planFromRow(row));
  }
  return removed;
}

export async function deletePlan(planId: string): Promise<boolean> {
  if (!isUuid(planId)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db.from("plans").delete().eq("user_id", userId).eq("id", planId).select("id");
  if (error) fail("deletePlan", error);
  if (!data?.length) return false;
  console.log("[store] deletePlan:", planId);
  return true;
}

/** Changes a plan's title, description or task list. A Project is a plan with
 *  a home page (app/(app)/projects), where its title and goal (the plan's
 *  description) are edited; Pipeline V2 (lib/pipeline/apply.ts) also uses it
 *  and to put a plan back on undo. A blank title is ignored. */
export async function updatePlan(
  planId: string,
  patch: { title?: string; description?: string; taskIds?: string[]; taskCount?: number; color?: string }
): Promise<Plan | null> {
  if (!isUuid(planId)) return null;
  const row: Record<string, unknown> = {};
  if (patch.title != null && patch.title.trim()) row.title = patch.title.trim().slice(0, 120);
  if (patch.description != null) row.description = patch.description.trim().slice(0, 1000);
  if (patch.taskIds) row.task_ids = patch.taskIds.filter(isUuid);
  if (patch.taskCount != null) row.task_count = patch.taskCount;
  if (patch.color != null) row.color = patch.color;
  const { db, userId } = ctx();
  const query = db.from("plans");
  const { data, error } = await (Object.keys(row).length
    ? query.update(row).eq("user_id", userId).eq("id", planId).select("*").maybeSingle()
    : query.select("*").eq("user_id", userId).eq("id", planId).maybeSingle());
  if (error) fail("updatePlan", error);
  return data ? planFromRow(data as PlanRow) : null;
}

// ─── Task chat functions ──────────────────────────────────────────────────────

const MAX_MESSAGES = 200;
const MAX_CHATS = 50;

type MessageRow = {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  action_id?: string | null;
  change_set_id?: string | null;
};

function messageFromRow(r: MessageRow): ChatMessage {
  return {
    role: r.role,
    content: r.content,
    timestamp: iso(r.created_at),
    ...(r.action_id ? { actionId: r.action_id } : {}),
    ...(r.change_set_id ? { changeSetId: r.change_set_id } : {}),
  };
}

/** chat_messages.action_id / change_set_id come from migration 20261011000000;
 *  until it is applied, chats load and save without them (no Undo after reload). */
let warnedMessageRefsMissing = false;
function messageRefsMissing(error: { code?: string; message: string }): boolean {
  const missing = isMissingColumn(error) || error.code === "PGRST204" || /action_id|change_set_id/.test(error.message);
  if (missing && !warnedMessageRefsMissing) {
    console.warn("[store] chat_messages is missing action_id/change_set_id; apply migration 20261011000000");
    warnedMessageRefsMissing = true;
  }
  return missing;
}

/** Deletes the oldest rows of a message thread beyond the cap. */
async function trimThread(table: "chat_messages", column: "session_id", key: string) {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from(table)
    .select("id")
    .eq("user_id", userId)
    .eq(column, key)
    .order("id", { ascending: false })
    .range(MAX_MESSAGES, MAX_MESSAGES + PAGE - 1);
  if (error) fail(`trim ${table}`, error);
  const ids = (data ?? []).map((r: { id: number }) => r.id);
  if (ids.length === 0) return;
  const { error: delError } = await db.from(table).delete().eq("user_id", userId).in("id", ids);
  if (delError) fail(`trim ${table}`, delError);
}

// ─── Chat session functions ───────────────────────────────────────────────────

type SessionRow = {
  id: string;
  title: string;
  task_ids: string[];
  plan_id: string | null;
  color: string | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  // Round 2 Phase D (chat_scope migration); absent before it runs.
  scope?: "general" | "task" | "project" | null;
  task_id?: string | null;
  summary?: string | null;
};

const SESSION_COLUMNS_V1 = "id, title, task_ids, plan_id, color, pinned, created_at, updated_at";
const SESSION_COLUMNS_V2 = `${SESSION_COLUMNS_V1}, scope, task_id, summary`;
const missingChatScope = createColumnMemo();
const CHAT_SCOPE_KEY = "chat_sessions.scope";
const chatScopeReady = () => !missingChatScope.isMissing(CHAT_SCOPE_KEY);
type SessionDbError = { code?: string; message: string } | null;

/** Runs a chat_sessions query with the scope columns, and again without them
 *  when the chat_scope migration hasn't run yet. */
async function withSessionColumns(
  run: (columns: string) => PromiseLike<{ data: unknown; error: SessionDbError }>
): Promise<{ data: unknown; error: SessionDbError }> {
  if (!chatScopeReady()) return run(SESSION_COLUMNS_V1);
  const first = await run(SESSION_COLUMNS_V2);
  if (schemaErrorKind(first.error) === "missing_column") {
    missingChatScope.markMissing(CHAT_SCOPE_KEY);
    warnSchemaOnce(CHAT_SCOPE_KEY, "chat_sessions.scope is missing; run 20261105040000_chat_scope.sql. Chat scope is inferred meanwhile.");
    return run(SESSION_COLUMNS_V1);
  }
  return first;
}

const scopeInput = (r: Pick<SessionRow, "scope" | "task_id" | "plan_id" | "task_ids">) => ({
  scope: r.scope ?? undefined,
  taskId: r.task_id,
  planId: r.plan_id ?? undefined,
  taskIds: r.task_ids ?? undefined,
});

function sessionFromRow(r: SessionRow, messages: ChatMessage[]): ChatSession {
  const s: ChatSession = {
    id: r.id,
    title: r.title,
    messages,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    pinned: r.pinned,
  };
  if (r.task_ids?.length) s.taskIds = [...r.task_ids];
  if (r.plan_id) s.planId = r.plan_id;
  if (r.color) s.color = r.color;
  if (r.scope) s.scope = r.scope;
  if (r.task_id) s.taskId = r.task_id;
  if (r.summary) s.summary = r.summary;
  return s;
}

async function getSessionRow(sessionId: string): Promise<SessionRow | null> {
  if (!isUuid(sessionId)) return null;
  const { db, userId } = ctx();
  const { data, error } = await withSessionColumns((columns) =>
    db.from("chat_sessions").select(columns).eq("user_id", userId).eq("id", sessionId).maybeSingle()
  );
  if (error) fail("getChatSession", error);
  return (data as SessionRow | null) ?? null;
}

async function updateSessionRow(where: string, sessionId: string, row: Record<string, unknown>): Promise<SessionRow | null> {
  if (!isUuid(sessionId)) return null;
  const { db, userId } = ctx();
  const { data, error } = await withSessionColumns((columns) =>
    db.from("chat_sessions").update(row).eq("user_id", userId).eq("id", sessionId).select(columns).maybeSingle()
  );
  if (error) fail(where, error);
  return (data as SessionRow | null) ?? null;
}

async function sessionMessages(sessionIds: string[]): Promise<Map<string, ChatMessage[]>> {
  const bySession = new Map<string, ChatMessage[]>();
  if (sessionIds.length === 0) return bySession;
  const { db, userId } = ctx();
  type Row = MessageRow & { session_id: string };
  const read = (columns: string) =>
    selectAll<Row>("chat messages", (from, to) =>
      db
        .from("chat_messages")
        .select(columns)
        .eq("user_id", userId)
        .in("session_id", sessionIds)
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>
    );
  let rows: Row[];
  try {
    rows = await read("id, session_id, role, content, created_at, action_id, change_set_id");
  } catch (e) {
    if (!messageRefsMissing({ message: e instanceof Error ? e.message : String(e) })) throw e;
    rows = await read("id, session_id, role, content, created_at");
  }
  for (const r of rows) {
    const list = bySession.get(r.session_id) ?? [];
    list.push(messageFromRow(r));
    bySession.set(r.session_id, list);
  }
  return bySession;
}

/** Most recently used chat first, each with its messages (the library searches
 *  them). Task and project threads don't count toward MAX_CHATS, so the list
 *  reads up to twice that. */
export async function getAllChatSessions(): Promise<ChatSession[]> {
  const { db, userId } = ctx();
  const { data, error } = await withSessionColumns((columns) =>
    db
      .from("chat_sessions")
      .select(columns)
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .order("id")
      .limit(MAX_CHATS * 2)
  );
  if (error) fail("getAllChatSessions", error);
  const rows = (data ?? []) as SessionRow[];
  const messages = await sessionMessages(rows.map((r) => r.id));
  return rows.map((r) => sessionFromRow(r, messages.get(r.id) ?? []));
}

export async function createChatSession(title?: string, scope: ChatScope = { type: "general" }): Promise<ChatSession> {
  const { db, userId } = ctx();
  const base: Record<string, unknown> = {
    user_id: userId,
    title: title ?? `Chat ${new Date().toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`,
  };
  // Before the migration a scoped thread is marked the old way (plan_id, or
  // task_ids with one task), which scopeOfSession reads back.
  if (scope.type === "project") base.plan_id = scope.projectId;
  if (scope.type === "task") base.task_ids = [scope.taskId];
  const { data, error } = await withSessionColumns((columns) => {
    const row =
      columns === SESSION_COLUMNS_V2 ? { ...base, scope: scope.type, task_id: scope.type === "task" ? scope.taskId : null } : base;
    return db.from("chat_sessions").insert(row).select(columns).single();
  });
  if (error) fail("createChatSession", error);
  const session = sessionFromRow(data as SessionRow, []);
  await trimGeneralChats();
  console.log("[store] createChatSession:", session.id, scope.type);
  return session;
}

/** Keeps the newest MAX_CHATS general chats; their messages cascade. Task and
 *  project threads are never trimmed: they live as long as their task or project. */
async function trimGeneralChats(): Promise<void> {
  const { db, userId } = ctx();
  const { data, error } = await withSessionColumns((columns) =>
    db
      .from("chat_sessions")
      .select(columns === SESSION_COLUMNS_V2 ? "id, plan_id, task_ids, scope, task_id" : "id, plan_id, task_ids")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(PAGE)
  );
  if (error) fail("createChatSession", error);
  const rows = (data ?? []) as unknown as (Pick<SessionRow, "id" | "plan_id" | "task_ids" | "scope" | "task_id">)[];
  const oldIds = rows
    .filter((r) => scopeOfSession(scopeInput(r)).type === "general")
    .slice(MAX_CHATS)
    .map((r) => r.id);
  if (oldIds.length) {
    const { error: delError } = await db.from("chat_sessions").delete().eq("user_id", userId).in("id", oldIds);
    if (delError) fail("createChatSession", delError);
  }
}

/**
 * The one continuing thread for a task or project, or the last general chat
 * used within two hours. Null when there is none yet (the first message
 * creates it with getOrCreateScopedChatSession). After the migration, a
 * project with no tagged thread adopts its newest linked chat (how the old
 * project chat found its thread).
 */
export async function findScopedChatSession(scope: ChatScope): Promise<ChatSession | null> {
  if (scope.type === "task" && !isUuid(scope.taskId)) return null;
  if (scope.type === "project" && !isUuid(scope.projectId)) return null;
  const { db, userId } = ctx();
  const { data, error } = await withSessionColumns((columns) => {
    let q = db.from("chat_sessions").select(columns).eq("user_id", userId);
    if (scope.type === "project") q = q.eq("plan_id", scope.projectId);
    else if (scope.type === "task" && columns === SESSION_COLUMNS_V2) q = q.or(`task_id.eq.${scope.taskId},task_ids.cs.{${scope.taskId}}`);
    else if (scope.type === "task") q = q.contains("task_ids", [scope.taskId]);
    return q.order("updated_at", { ascending: false }).order("id").limit(20);
  });
  if (error) fail("findScopedChatSession", error);
  const rows = (data ?? []) as unknown as SessionRow[];
  let row: SessionRow | null = rows.find((r) => sameScope(scopeOfSession(scopeInput(r)), scope)) ?? null;
  if (scope.type === "project" && !row) row = rows[0] ?? null;
  if (scope.type === "project" && row && chatScopeReady() && row.scope !== "project") {
    row = (await updateSessionRow("findScopedChatSession", row.id, { scope: "project" })) ?? row;
  }
  if (scope.type === "task" && row && chatScopeReady() && row.scope !== "task") {
    row = (await updateSessionRow("findScopedChatSession", row.id, { scope: "task", task_id: scope.taskId })) ?? row;
  }
  if (scope.type === "general" && row && !canContinueGeneral(iso(row.updated_at), new Date())) row = null;
  if (!row) return null;
  const messages = await sessionMessages([row.id]);
  return sessionFromRow(row, messages.get(row.id) ?? []);
}

/** Finds the scope's thread or starts it. A new task thread copies that task's
 *  old task_chat_messages, so earlier task chats carry over (the old rows stay). */
export async function getOrCreateScopedChatSession(scope: ChatScope, title?: string): Promise<ChatSession> {
  if (scope.type !== "general") {
    const existing = await findScopedChatSession(scope);
    if (existing) return existing;
  }
  const session = await createChatSession(title, scope);
  if (scope.type === "task") {
    const copied = await copyTaskChatMessages(session.id, scope.taskId);
    if (copied) return (await getChatSession(session.id)) ?? session;
  }
  return session;
}

async function copyTaskChatMessages(sessionId: string, taskId: string): Promise<number> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("task_chat_messages")
    .select("role, content, created_at")
    .eq("user_id", userId)
    .eq("task_id", taskId)
    .order("id")
    .limit(200);
  if (error) {
    if (schemaErrorKind(error)) return 0;
    fail("copyTaskChatMessages", error);
  }
  const rows = (data ?? []) as { role: string; content: string; created_at: string }[];
  if (!rows.length) return 0;
  const { error: insertError } = await db
    .from("chat_messages")
    .insert(rows.map((r) => ({ user_id: userId, session_id: sessionId, role: r.role, content: r.content, created_at: r.created_at })));
  if (insertError) fail("copyTaskChatMessages", insertError);
  return rows.length;
}

/** Saves the thread's running summary. A no-op before the migration. */
export async function setChatSessionSummary(sessionId: string, summary: string): Promise<boolean> {
  if (!chatScopeReady() || !isUuid(sessionId)) return false;
  const { db, userId } = ctx();
  const { error } = await db.from("chat_sessions").update({ summary: summary.slice(0, 1200) }).eq("user_id", userId).eq("id", sessionId);
  if (error) {
    if (schemaErrorKind(error) === "missing_column") {
      missingChatScope.markMissing(CHAT_SCOPE_KEY);
      return false;
    }
    fail("setChatSessionSummary", error);
  }
  return true;
}

export async function getChatSession(sessionId: string): Promise<ChatSession | null> {
  const row = await getSessionRow(sessionId);
  if (!row) return null;
  const messages = await sessionMessages([row.id]);
  return sessionFromRow(row, messages.get(row.id) ?? []);
}

export async function addChatSessionMessage(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
  refs: ChatMessageRefs = {}
): Promise<ChatMessage | null> {
  const row = await updateSessionRow("addChatSessionMessage", sessionId, { updated_at: new Date().toISOString() });
  if (!row) return null;
  const { db, userId } = ctx();
  const base = { user_id: userId, session_id: sessionId, role, content };
  const withRefs = role === "assistant" && !!(refs.actionId || refs.changeSetId);
  let { data, error } = withRefs
    ? await db
        .from("chat_messages")
        .insert({ ...base, action_id: refs.actionId ?? null, change_set_id: refs.changeSetId ?? null })
        .select("id, role, content, created_at, action_id, change_set_id")
        .single()
    : await db.from("chat_messages").insert(base).select("id, role, content, created_at").single();
  if (error && withRefs && messageRefsMissing(error)) {
    ({ data, error } = await db.from("chat_messages").insert(base).select("id, role, content, created_at").single());
  }
  if (error) fail("addChatSessionMessage", error);
  await trimThread("chat_messages", "session_id", sessionId);
  return messageFromRow(data as MessageRow);
}

/** Pipeline V2 "Just talking": swaps the saved preview summary for the chat
 *  reply, so the turn keeps one assistant message. Only the session's newest
 *  message is changed, and only if it is that assistant text; returns false
 *  otherwise (nothing is written). */
export async function replaceLastAssistantMessage(sessionId: string, from: string, to: string): Promise<boolean> {
  const row = await getSessionRow(sessionId);
  if (!row) return false;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("chat_messages")
    .select("id, role, content")
    .eq("user_id", userId)
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fail("replaceLastAssistantMessage", error);
  const last = data as { id: string; role: string; content: string } | null;
  if (!last || last.role !== "assistant" || last.content !== from) return false;
  const { data: updated, error: updateError } = await db
    .from("chat_messages")
    .update({ content: to })
    .eq("user_id", userId)
    .eq("id", last.id)
    .eq("content", from)
    .select("id");
  if (updateError) fail("replaceLastAssistantMessage", updateError);
  return (updated?.length ?? 0) > 0;
}

/**
 * Master fix Phase 4 (Retry / Edit): removes the session's last exchange, the
 * newest user message (which must be `request`) and any replies after it, so
 * the resent message doesn't leave the old one behind. Refuses (false) when a
 * reply after it made a calendar change: that turn stays, with its Undo.
 */
export async function dropLastExchange(sessionId: string, request: string): Promise<boolean> {
  if (!(await getSessionRow(sessionId))) return false;
  const { db, userId } = ctx();
  type Row = { id: number; role: string; content: string; action_id?: string | null };
  const recent = (columns: string) =>
    db
      .from("chat_messages")
      .select(columns)
      .eq("user_id", userId)
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(6);
  let res = (await recent("id, role, content, action_id")) as unknown as { data: Row[] | null; error: { code?: string; message: string } | null };
  if (res.error && messageRefsMissing(res.error)) {
    res = (await recent("id, role, content")) as unknown as typeof res;
  }
  if (res.error) fail("dropLastExchange", res.error);
  const rows = res.data ?? [];
  const userAt = rows.findIndex((r) => r.role === "user");
  if (userAt < 0 || rows[userAt].content.trim() !== request.trim()) return false;
  const drop = rows.slice(0, userAt + 1);
  if (drop.some((r) => r.action_id)) return false;
  const { error } = await db
    .from("chat_messages")
    .delete()
    .eq("user_id", userId)
    .in(
      "id",
      drop.map((r) => r.id)
    );
  if (error) fail("dropLastExchange", error);
  return true;
}

/**
 * Attaches the change an earlier assistant message led to: the newest one in
 * this session previewing `changeSetId` (a card confirmed later), or else the
 * newest with exactly `content` (a plan drafted from the chat). Returns false
 * when there is no such message or the columns don't exist yet.
 */
export async function attachChatMessageRefs(
  sessionId: string,
  match: { changeSetId?: string; content?: string },
  refs: ChatMessageRefs
): Promise<boolean> {
  if (!refs.actionId && !refs.changeSetId) return false;
  if (!match.changeSetId && !match.content) return false;
  if (!(await getSessionRow(sessionId))) return false;
  const { db, userId } = ctx();
  let query = db.from("chat_messages").select("id").eq("user_id", userId).eq("session_id", sessionId).eq("role", "assistant");
  query = match.changeSetId ? query.eq("change_set_id", match.changeSetId) : query.eq("content", match.content as string);
  const { data, error } = await query.order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    if (messageRefsMissing(error)) return false;
    fail("attachChatMessageRefs", error);
  }
  const target = data as { id: number } | null;
  if (!target) return false;
  const patch: Record<string, string> = {};
  if (refs.actionId) patch.action_id = refs.actionId;
  if (refs.changeSetId) patch.change_set_id = refs.changeSetId;
  const { error: updateError } = await db.from("chat_messages").update(patch).eq("user_id", userId).eq("id", target.id);
  if (updateError) {
    if (messageRefsMissing(updateError)) return false;
    fail("attachChatMessageRefs", updateError);
  }
  return true;
}

export async function renameChatSession(sessionId: string, title: string): Promise<boolean> {
  if (!title.trim()) return !!(await getSessionRow(sessionId));
  return !!(await updateSessionRow("renameChatSession", sessionId, { title: title.trim(), updated_at: new Date().toISOString() }));
}

/** Sets a chat's user-chosen highlight color (null clears it) and/or pin state. */
export async function styleChatSession(
  sessionId: string,
  style: { color?: string | null; pinned?: boolean }
): Promise<ChatSession | null> {
  const row: Record<string, unknown> = {};
  if (style.color !== undefined) row.color = style.color;
  if (style.pinned !== undefined) row.pinned = style.pinned;
  if (Object.keys(row).length === 0) return getChatSession(sessionId);
  if (!(await updateSessionRow("styleChatSession", sessionId, row))) return null;
  return getChatSession(sessionId);
}

/** Links a chat to the tasks/plan an action touched (read from the action's
 *  undo snapshot), or to explicit ids. Links accumulate across the chat. */
export async function linkChatSession(
  sessionId: string,
  link: { actionId?: string; taskIds?: string[]; planId?: string | null }
): Promise<ChatSession | null> {
  const current = await getSessionRow(sessionId);
  if (!current) return null;
  const taskIds = new Set(current.task_ids ?? []);
  let planId = current.plan_id;

  if (link.actionId) {
    const snap = (await findActionRecord(link.actionId))?.snapshot;
    if (snap) {
      if (snap.addedPlanId) planId = snap.addedPlanId;
      for (const id of snap.addedTaskIds ?? []) taskIds.add(id);
      if (snap.completedTaskId) taskIds.add(snap.completedTaskId);
      if (snap.rescheduled) taskIds.add(snap.rescheduled.taskId);
      for (const m of snap.moves ?? []) taskIds.add(m.taskId);
    }
  }
  for (const id of link.taskIds ?? []) taskIds.add(id);
  if (link.planId) planId = link.planId;

  const row = await updateSessionRow("linkChatSession", sessionId, {
    task_ids: Array.from(taskIds).filter(isUuid),
    plan_id: isUuid(planId) ? planId : null,
  });
  if (!row) return null;
  return getChatSession(sessionId);
}

export async function deleteChatSession(sessionId: string): Promise<boolean> {
  if (!isUuid(sessionId)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db.from("chat_sessions").delete().eq("user_id", userId).eq("id", sessionId).select("id");
  if (error) fail("deleteChatSession", error);
  if (!data?.length) return false;
  console.log("[store] deleteChatSession:", sessionId);
  return true;
}

/** How many chats the student has (Round 5A 1.6: the count on "Delete all my chats"). */
export async function countChatSessions(): Promise<number> {
  const { db, userId } = ctx();
  const { count, error } = await db.from("chat_sessions").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (error) fail("countChatSessions", error);
  return count ?? 0;
}

/** Deletes every chat the student has: `chat_messages` first, then `chat_sessions`
 *  (Round 5A 1.6). There is no undo. Returns how many chats went. */
export async function deleteAllChats(): Promise<number> {
  const { db, userId } = ctx();
  const { error: msgError } = await db.from("chat_messages").delete().eq("user_id", userId);
  if (msgError) fail("deleteAllChats (messages)", msgError);
  const { data, error } = await db.from("chat_sessions").delete().eq("user_id", userId).select("id");
  if (error) fail("deleteAllChats (sessions)", error);
  const removed = data?.length ?? 0;
  console.log("[store] deleteAllChats — removed", removed, "chats");
  return removed;
}

// ─── Full state helpers ───────────────────────────────────────────────────────

export async function getAppState(): Promise<AppState> {
  const [tasks, calendars, plans, profile, capacity] = await Promise.all([
    getAllTasks(),
    getAllCalendars(),
    getAllPlans(),
    getProfileRow("getAppState"),
    getCapacity(),
  ]);
  await attachPathOrigins(tasks);
  // Bug bash K17: School blocks or Canvas items mean a School project, made
  // here on load rather than by whichever chat message mentions class first.
  const madeSchool = schoolToBackfill(tasks, plans) && (await ensureAreaProjects({ canvasConnected: true })).includes("school");
  return {
    tasks,
    calendars,
    events: [],
    user: { ...userFromRow(profile), schoolHours: schoolHoursFromTasks(tasks), capacity },
    weeklyPlan: [...(profile.weekly_plan ?? [])],
    lastVoiceCommand: profile.last_voice_command,
    lastVoiceResponse: profile.last_voice_response,
    plans: madeSchool ? await getAllPlans() : plans,
  };
}

/** Adds "From your X path" display data to tasks linked to a Path node. One
 *  round trip, and none at all when no task is linked. */
async function attachPathOrigins(tasks: Task[]): Promise<void> {
  const nodeIds = Array.from(new Set(tasks.map((t) => t.pathNodeId).filter(isUuid)));
  if (nodeIds.length === 0) return;
  const { db, userId } = ctx();
  const [nodes, paths] = await Promise.all([
    db.from("path_nodes").select("id, title, path_id").eq("user_id", userId).in("id", nodeIds),
    db.from("paths").select("id, title").eq("user_id", userId),
  ]);
  if (nodes.error) fail("attachPathOrigins", nodes.error);
  if (paths.error) fail("attachPathOrigins", paths.error);
  const pathTitle = new Map(((paths.data ?? []) as { id: string; title: string }[]).map((p) => [p.id, p.title]));
  const origins = new Map<string, NonNullable<Task["pathOrigin"]>>();
  for (const n of (nodes.data ?? []) as { id: string; title: string; path_id: string }[]) {
    const title = pathTitle.get(n.path_id);
    if (title) origins.set(n.id, { pathId: n.path_id, pathTitle: title, nodeTitle: n.title });
  }
  for (const t of tasks) {
    const origin = t.pathNodeId ? origins.get(t.pathNodeId) : undefined;
    if (origin) t.pathOrigin = origin;
  }
}

export async function getState(): Promise<AppState> {
  return getAppState();
}

/** Saves the profile parts of a client-sent state. Tasks, plans and calendars
 *  are only changed through their own endpoints, so a stale client can't
 *  overwrite them. Onboarding has its own endpoint (/api/onboarding). */
export async function replaceState(next: Partial<AppState>): Promise<void> {
  if (next.user) await updateUser({ displayName: next.user.displayName });
  if (Array.isArray(next.weeklyPlan)) await setWeeklyPlan(next.weeklyPlan);
}

// ─── User context functions ───────────────────────────────────────────────────

type ContextRow = {
  id: string;
  category: ContextEntry["category"];
  fact: string;
  source: ContextEntry["source"];
  created_at: string;
  // Round 4 (20261110000000_student_facts.sql); absent before it runs.
  fact_category?: string | null;
  fact_source?: string | null;
  confidence?: number | null;
  last_confirmed_at?: string | null;
  project_id?: string | null;
  used_count?: number | null;
  display_text?: string | null;
  slot_key?: string | null;
};

const BASE_CONTEXT_COLUMNS = "id, category, fact, source, created_at";
const FACT_COLUMNS = "fact_category, fact_source, confidence, last_confirmed_at, project_id, used_count, display_text, slot_key";
// All eight columns arrive in one migration, so one flag covers them.
const missingFactColumns = createColumnMemo();

function contextColumns(): string {
  return missingFactColumns.isMissing("facts") ? BASE_CONTEXT_COLUMNS : `${BASE_CONTEXT_COLUMNS}, ${FACT_COLUMNS}`;
}

/** True when the error is the student-model columns not being there yet, so the
 *  caller should retry with the base columns. True every time, not just the first:
 *  two requests can fail on the same missing column at once, and the second one
 *  arrives after the first has already remembered it. */
function noteMissingFactColumns(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error || schemaErrorKind(error) !== "missing_column") return false;
  if (!missingFactColumns.isMissing("facts")) {
    missingFactColumns.markMissing("facts");
    warnSchemaOnce("context_entries.facts", "context_entries student-model columns are missing; apply 20261110000000_student_facts.sql (docs/MANUAL-STEPS.md)");
  }
  return true;
}

type ContextView = { entry: ContextEntry; view: FactView; row: ContextRow };

function contextFromRow(r: ContextRow): ContextView {
  const factSource = isFactSource(r.fact_source) ? r.fact_source : null;
  const view = factView({ fact: r.fact, displayText: r.display_text ?? null, factSource });
  const entry: ContextEntry = { id: r.id, timestamp: iso(r.created_at), category: r.category, fact: view.display || r.fact, source: r.source };
  if (view.display && view.display !== r.fact) entry.original = r.fact;
  entry.factCategory = isFactCategory(r.fact_category) ? r.fact_category : factCategoryFor(r.category, r.fact);
  if (factSource) entry.factSource = factSource;
  if (typeof r.confidence === "number") entry.confidence = r.confidence;
  if (r.last_confirmed_at !== undefined) entry.lastConfirmedAt = r.last_confirmed_at ? iso(r.last_confirmed_at) : null;
  if (r.project_id !== undefined) entry.projectId = r.project_id;
  if (typeof r.used_count === "number") entry.usedCount = r.used_count;
  if (r.slot_key !== undefined) entry.slotKey = r.slot_key;
  if (view.unconfirmed) entry.unconfirmed = true;
  return { entry, view, row: r };
}

/** The code and message of an error fail() threw, for schemaErrorKind. */
function schemaCause(e: unknown): { code?: string; message?: string } {
  const err = e as { code?: string; message?: string };
  return { code: err?.code, message: err?.message };
}

async function readContextRows(where: string): Promise<ContextRow[]> {
  const { db, userId } = ctx();
  const read = () =>
    selectAll<ContextRow>(where, (from, to) =>
      db.from("context_entries").select(contextColumns()).eq("user_id", userId).order("created_at").order("id").range(from, to) as unknown as PromiseLike<{
        data: ContextRow[] | null;
        error: { message: string; code?: string } | null;
      }>,
    );
  try {
    return await read();
  } catch (e) {
    if (noteMissingFactColumns(schemaCause(e))) return read();
    throw e;
  }
}

/** Every remembered fact as Tangent shows it, hidden ones (vague, empty or
 *  sensitive) left out. Saves the cleaned-up wording the first time it's
 *  shown, keeping the student's original words. */
export async function getUserContext(): Promise<UserContext> {
  const [rows, profile] = await Promise.all([readContextRows("getUserContext"), getProfileRow("getUserContext")]);
  const views = rows.map(contextFromRow);
  void tidyFacts(views).catch(() => undefined);
  return {
    entries: dedupeFacts(views.filter((v) => !v.view.hidden).map((v) => v.entry)),
    compressedSummary: profile.context_summary ?? "",
    lastUpdated: iso(profile.context_updated_at),
    totalInteractions: profile.context_interactions ?? 0,
  };
}

const tidiedThisProcess = new Set<string>();

/**
 * The one-time display cleanup, a little at a time: saves display_text for
 * facts that read better in the second person, and turns vague ones into a
 * follow-up question in the queue. The stored `fact` is never changed. Once
 * per student per server process; best effort.
 */
async function tidyFacts(views: ContextView[]): Promise<void> {
  if (missingFactColumns.isMissing("facts")) return;
  const { db, userId } = ctx();
  if (tidiedThisProcess.has(userId)) return;
  tidiedThisProcess.add(userId);
  // Rows with no saved wording, and rows whose saved wording still reads in the first person.
  const toClean = views.filter((v) => v.view.needsCleanup && "display_text" in v.row).slice(0, 25);
  for (const v of toClean) {
    const { error } = await db.from("context_entries").update({ display_text: v.view.display }).eq("user_id", userId).eq("id", v.entry.id);
    if (error) {
      noteMissingFactColumns(error);
      return;
    }
  }
  await queueFollowUps(views.filter((v) => v.view.followUp).map((v) => v.view.followUp as string));
}

/** Puts follow-up questions in the queue, skipping any already there. Best
 *  effort: a missing grill_questions table just means "ask another time". */
async function queueFollowUps(questions: string[]): Promise<void> {
  const wanted = Array.from(new Set(questions.map((q) => q.trim()).filter(Boolean))).slice(0, 3);
  if (!wanted.length) return;
  const { db, userId } = ctx();
  const { data: existing, error } = await db.from("grill_questions").select("question").eq("user_id", userId).eq("kind", "followup");
  if (error) return;
  const asked = new Set((existing ?? []).map((r: { question: string }) => r.question));
  const fresh = wanted.filter((q) => !asked.has(q));
  if (!fresh.length) return;
  const { error: insertError } = await db
    .from("grill_questions")
    .insert(fresh.map((question) => ({ user_id: userId, project_id: null, question, kind: "followup", choices: [], priority: 1 })));
  if (insertError) console.warn("[store] could not queue follow-up questions:", insertError.code ?? "unknown");
}

export type NewContextEntry = Omit<ContextEntry, "id" | "timestamp" | "original" | "usedCount" | "lastConfirmedAt" | "unconfirmed">;

/**
 * Remembers a fact. Sensitive details are never kept, and vague or empty ones
 * are dropped: both return null. A fact Tangent already knows is confirmed
 * again rather than saved twice.
 */
export async function addContextEntry(entry: NewContextEntry): Promise<ContextEntry | null> {
  const prepared = prepareFact({
    category: entry.category,
    fact: entry.fact,
    source: entry.source,
    factSource: entry.factSource,
    factCategory: entry.factCategory,
    confidence: entry.confidence,
    projectId: entry.projectId,
    slotKey: entry.slotKey,
  });
  if (!prepared.ok) {
    if (prepared.reason === "sensitive") console.log("[store] Context entry not kept: sensitive");
    // A vague answer isn't saved; the question that would make it useful is.
    if (prepared.reason === "vague" && prepared.followUp) await queueFollowUps([prepared.followUp]).catch(() => undefined);
    return null;
  }
  const { db, userId } = ctx();
  const now = new Date().toISOString();
  const confirmed = prepared.factSource !== "guessed";
  const base = { user_id: userId, category: entry.category, fact: prepared.fact, source: entry.source };
  const extra = {
    fact_category: prepared.factCategory,
    fact_source: prepared.factSource,
    confidence: prepared.confidence,
    last_confirmed_at: confirmed ? now : null,
    project_id: entry.projectId && isUuid(entry.projectId) ? entry.projectId : null,
    display_text: prepared.display,
    slot_key: entry.slotKey && /^[a-zA-Z]{1,32}$/.test(entry.slotKey) ? entry.slotKey : null,
  };

  if (!missingFactColumns.isMissing("facts")) {
    // The same fact worded another way ("4 hours a week", "4 hrs a week.") is the same fact.
    const projectId = extra.project_id;
    const { data: known, error: sameError } = await db.from("context_entries").select(contextColumns()).eq("user_id", userId).order("created_at").limit(1000);
    if (sameError) noteMissingFactColumns(sameError);
    const rows = (known ?? []) as unknown as ContextRow[];
    const shown = (r: ContextRow) => r.display_text || r.fact;
    // Round 7b FIX 3: and so is a near-duplicate ("40 minutes on weeknights after
    // dinner", reworded): the stored fact is updated, never saved beside itself.
    const row =
      rows.find((r) => factKey(shown(r), r.project_id ?? null) === factKey(prepared.display, projectId)) ??
      rows.find((r) => (r.project_id ?? null) === projectId && sameFact(shown(r), prepared.display));
    if (!sameError && row) {
      if (confirmed) {
        // The wording that says more is kept; one they typed in Settings is never reworded.
        const reword = row.source !== "manual" && saysMore(prepared.display, shown(row)) ? { fact: prepared.fact, display_text: prepared.display } : {};
        await db
          .from("context_entries")
          .update({ ...reword, last_confirmed_at: now, fact_source: prepared.factSource, confidence: Math.max(row.confidence ?? 0, prepared.confidence) })
          .eq("user_id", userId)
          .eq("id", row.id);
        return contextFromRow({ ...row, ...reword }).entry;
      }
      return contextFromRow(row).entry;
    }
  }

  let result = await db
    .from("context_entries")
    .insert(missingFactColumns.isMissing("facts") ? base : { ...base, ...extra })
    .select(contextColumns())
    .single();
  if (result.error && noteMissingFactColumns(result.error)) {
    result = await db.from("context_entries").insert(base).select(contextColumns()).single();
  }
  if (result.error) fail("addContextEntry", result.error);
  const profile = await getProfileRow("addContextEntry");
  await updateProfile("addContextEntry", {
    context_interactions: (profile.context_interactions ?? 0) + 1,
    context_updated_at: now,
  });
  const full = contextFromRow(result.data as unknown as ContextRow).entry;
  console.log("[store] Context entry added:", full.category);
  return full;
}

/** The student said a guess is right (or confirmed a fact again). */
export async function confirmContextEntry(id: string): Promise<boolean> {
  if (!isUuid(id) || missingFactColumns.isMissing("facts")) return false;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("context_entries")
    .update({ fact_source: "said", confidence: 1, last_confirmed_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .select("id");
  if (error) {
    noteMissingFactColumns(error);
    return false;
  }
  return (data?.length ?? 0) > 0;
}

/** Counts that these facts shaped an AI answer. Best effort, never throws. */
export async function markFactsUsed(ids: string[]): Promise<void> {
  if (!ids.length || missingFactColumns.isMissing("facts")) return;
  try {
    const { db, userId } = ctx();
    const unique = Array.from(new Set(ids.filter(isUuid))).slice(0, 20);
    if (!unique.length) return;
    const { data, error } = await db.from("context_entries").select("id, used_count").eq("user_id", userId).in("id", unique);
    if (error) {
      noteMissingFactColumns(error);
      return;
    }
    await Promise.all(
      (data as { id: string; used_count: number | null }[]).map((r) =>
        db.from("context_entries").update({ used_count: (r.used_count ?? 0) + 1 }).eq("user_id", userId).eq("id", r.id),
      ),
    );
  } catch {
    // Counting is a nicety; the answer already went out.
  }
}

/**
 * What the student said while this project was being set up ("done by end of
 * term", "4 hrs a week") is saved before the project exists, so it has no
 * project_id. Once the project exists, those facts move onto it: they're about
 * the project, not about the student. Facts about the student (when they work
 * best, how long they focus, anything about them) stay where they are.
 * Best effort: a failure leaves the facts global, which is the old behaviour.
 */
export async function attachFlowFacts(planId: string, title: string): Promise<number> {
  if (!isUuid(planId) || missingFactColumns.isMissing("facts")) return 0;
  const { db, userId } = ctx();
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data, error } = await db
    .from("context_entries")
    .select("id, fact, display_text, slot_key, created_at")
    .eq("user_id", userId)
    .is("project_id", null)
    .gte("created_at", since)
    .limit(200);
  if (error) {
    noteMissingFactColumns(error);
    return 0;
  }
  type Row = { id: string; fact: string; display_text: string | null; slot_key: string | null; created_at: string };
  const mine = ((data ?? []) as Row[]).filter((r) => r.slot_key && !isStudentSlot(r.slot_key) && !isGlobalSlotKey(r.slot_key));
  if (!mine.length) return 0;
  const name = title.trim().toLowerCase();
  const named = name ? mine.filter((r) => `${r.fact} ${r.display_text ?? ""}`.toLowerCase().includes(name)) : [];
  // Some slot facts don't carry the title ("Due by end of term"); those were saved moments ago.
  const recent = Date.now() - 2 * 3600_000;
  const chosen = named.length ? named : mine.filter((r) => new Date(r.created_at).getTime() >= recent);
  if (!chosen.length) return 0;
  const { error: updateError } = await db
    .from("context_entries")
    .update({ project_id: planId })
    .eq("user_id", userId)
    .in("id", chosen.map((r) => r.id));
  if (updateError) {
    noteMissingFactColumns(updateError);
    return 0;
  }
  return chosen.length;
}

/** Removes one remembered fact (the student said it's wrong). */
export async function removeContextEntry(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db.from("context_entries").delete().eq("user_id", userId).eq("id", id).select("id");
  if (error) fail("removeContextEntry", error);
  return (data?.length ?? 0) > 0;
}

/** "Forget everything" in Settings: every remembered fact goes. Returns how
 *  many were removed. */
export async function clearContextEntries(): Promise<number> {
  const { db, userId } = ctx();
  const { data, error } = await db.from("context_entries").delete().eq("user_id", userId).select("id");
  if (error) fail("clearContextEntries", error);
  return data?.length ?? 0;
}

export async function getContextAsString(): Promise<string> {
  const c = await getUserContext();
  const entries = c.entries
    .slice(-50) // last 50 entries max
    .map((e) => `[${e.category}] ${e.fact}${e.unconfirmed ? " (a guess, not confirmed)" : ""}`)
    .join("\n");

  if (c.compressedSummary) {
    return `COMPRESSED HISTORY:\n${c.compressedSummary}\n\nRECENT:\n${entries}`;
  }
  return entries || "No user context yet.";
}

export async function setCompressedSummary(summary: string): Promise<void> {
  await updateProfile("setCompressedSummary", { context_summary: summary, context_updated_at: new Date().toISOString() });
  // Keep only the newest 10 entries after compression.
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("context_entries")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(10, 10 + PAGE - 1);
  if (error) fail("setCompressedSummary", error);
  const ids = (data ?? []).map((r: { id: string }) => r.id);
  if (ids.length) {
    const { error: delError } = await db.from("context_entries").delete().eq("user_id", userId).in("id", ids);
    if (delError) fail("setCompressedSummary", delError);
  }
  console.log("[store] Context compressed. Summary length:", summary.length);
}

// ─── Timezone ─────────────────────────────────────────────────────────────────

/** The student's IANA timezone (profiles.timezone), for "today" on the server. */
export async function getUserTimezone(): Promise<string> {
  return requestMemo("timezone", readTimezone);
}

async function readTimezone(): Promise<string> {
  const { db, userId } = ctx();
  const { data, error } = await db.from("profiles").select("timezone").eq("user_id", userId).maybeSingle();
  if (error) fail("getUserTimezone", error);
  return isValidTimezone(data?.timezone) ? data.timezone : DEFAULT_TIMEZONE;
}

// ─── Notification functions ───────────────────────────────────────────────────

const MAX_NOTIFICATIONS = 50;
const NOTIFICATION_COLUMNS = "id, type, title, body, action_label, action_data, read, dismissed, created_at";

type NotificationRow = {
  id: string;
  type: Notification["type"];
  title: string;
  body: string;
  action_label: string | null;
  action_data: Record<string, unknown> | null;
  read: boolean;
  dismissed: boolean;
  created_at: string;
};

function notificationFromRow(r: NotificationRow): Notification {
  const n: Notification = {
    id: r.id,
    timestamp: iso(r.created_at),
    type: r.type,
    title: r.title,
    body: r.body,
    read: r.read,
    dismissed: r.dismissed,
  };
  if (r.action_label) n.actionLabel = r.action_label;
  if (r.action_data) n.actionData = r.action_data;
  return n;
}

async function findLiveNotification(type: Notification["type"], taskId: string): Promise<Notification | null> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("user_id", userId)
    .eq("type", type)
    .eq("task_id", taskId)
    .eq("dismissed", false)
    .maybeSingle();
  if (error) fail("addNotification", error);
  return data ? notificationFromRow(data as NotificationRow) : null;
}

export async function getNotifications(): Promise<Notification[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("user_id", userId)
    .eq("dismissed", false)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(MAX_NOTIFICATIONS);
  if (error) fail("getNotifications", error);
  return ((data ?? []) as NotificationRow[]).map(notificationFromRow);
}

export async function addNotification(notif: Omit<Notification, "id" | "timestamp" | "read" | "dismissed">): Promise<Notification> {
  // Dedup by task + type: proactive checks run on every page load AND on a cron
  // schedule, so without this the same overdue/reschedule nudge for one task can
  // stack up every time either trigger fires while it's still unresolved. The
  // partial unique index notifications_live_dedup_idx makes this race-safe.
  const rawTaskId = notif.actionData?.taskId;
  const taskId = rawTaskId === undefined || rawTaskId === null || rawTaskId === "" ? null : String(rawTaskId);
  if (taskId) {
    const existing = await findLiveNotification(notif.type, taskId);
    if (existing) {
      console.log("[store] Notification deduped:", notif.type, taskId);
      return existing;
    }
  }

  // One per (task, type) per day — and one per type per day for alerts about
  // no single task — even after it was dismissed. The proactive check runs on
  // page loads, so without this a dismissed alert came back as a new row
  // (and a new popup) on the very next page.
  // Tangent's questions are exempt: each set is its own conversation.
  const { db, userId } = ctx();
  const isQuestions = (notif.actionData as { kind?: string } | undefined)?.kind === "questions";
  if (!isQuestions && notif.type !== "daily_brief") {
    let recent = db
      .from("notifications")
      .select(NOTIFICATION_COLUMNS)
      .eq("user_id", userId)
      .eq("type", notif.type)
      .gte("created_at", new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString())
      .order("created_at", { ascending: false })
      .limit(1);
    recent = taskId ? recent.eq("task_id", taskId) : recent.is("task_id", null);
    const { data: same, error: sameError } = await recent;
    if (sameError) fail("addNotification", sameError);
    if (same && same.length > 0) {
      console.log("[store] Notification deduped (today):", notif.type, taskId ?? "(no task)");
      return notificationFromRow(same[0] as NotificationRow);
    }
  }


  const { data, error } = await db
    .from("notifications")
    .insert({
      user_id: userId,
      type: notif.type,
      title: notif.title,
      body: notif.body,
      action_label: notif.actionLabel ?? null,
      action_data: notif.actionData ?? null,
    })
    .select(NOTIFICATION_COLUMNS)
    .single();
  if (error) {
    // Lost a race with a concurrent check that inserted the same live notification.
    if (error.code === "23505" && taskId) {
      const existing = await findLiveNotification(notif.type, taskId);
      if (existing) {
        console.log("[store] Notification deduped (concurrent):", notif.type, taskId);
        return existing;
      }
    }
    fail("addNotification", error);
  }
  const full = notificationFromRow(data as NotificationRow);

  // Keep the newest MAX_NOTIFICATIONS (dismissed ones included).
  const { data: old, error: oldError } = await db
    .from("notifications")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id")
    .range(MAX_NOTIFICATIONS, MAX_NOTIFICATIONS + PAGE - 1);
  if (oldError) fail("addNotification", oldError);
  const oldIds = (old ?? []).map((r: { id: string }) => r.id);
  if (oldIds.length) {
    const { error: delError } = await db.from("notifications").delete().eq("user_id", userId).in("id", oldIds);
    if (delError) fail("addNotification", delError);
  }

  console.log("[store] Notification added:", full.type);
  return full;
}

async function updateNotification(where: string, id: string, row: Record<string, unknown>): Promise<void> {
  if (!isUuid(id)) return;
  const { db, userId } = ctx();
  const { error } = await db.from("notifications").update(row).eq("user_id", userId).eq("id", id);
  if (error) fail(where, error);
}

export async function markNotificationRead(id: string): Promise<void> {
  await updateNotification("markNotificationRead", id, { read: true });
}

export async function dismissNotification(id: string): Promise<void> {
  await updateNotification("dismissNotification", id, { dismissed: true });
}

export async function dismissAllNotifications(): Promise<void> {
  const { db, userId } = ctx();
  const { error } = await db.from("notifications").update({ dismissed: true }).eq("user_id", userId).eq("dismissed", false);
  if (error) fail("dismissAllNotifications", error);
}

const MAX_POPUP_CLAIM = MAX_NOTIFICATIONS;
let warnedShownAtMissing = false;

/** Marks notifications as popped and returns the ids this call claimed —
 *  the ones that had never popped before (unread, live, own rows only). The
 *  single conditional UPDATE makes it race-safe across tabs and devices.
 *  Returns null when the shown_at migration hasn't been applied yet; the
 *  browser then falls back to its own per-user record. */
export async function claimNotificationPopups(ids: unknown[]): Promise<string[] | null> {
  const valid = Array.from(new Set(ids.filter(isUuid))).slice(0, MAX_POPUP_CLAIM);
  if (valid.length === 0) return [];
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("notifications")
    .update({ shown_at: new Date().toISOString() })
    .eq("user_id", userId)
    .in("id", valid)
    .is("shown_at", null)
    .eq("read", false)
    .eq("dismissed", false)
    .select("id");
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204" || /shown_at/.test(error.message)) {
      if (!warnedShownAtMissing) console.warn("[store] claimNotificationPopups: notifications.shown_at missing — apply migration 20260927010000; browser fallback in use");
      warnedShownAtMissing = true;
      return null;
    }
    fail("claimNotificationPopups", error);
  }
  return ((data ?? []) as { id: string }[]).map((r) => r.id);
}

export async function getUnreadNotificationCount(): Promise<number> {
  const { db, userId } = ctx();
  const { count, error } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false)
    .eq("dismissed", false);
  if (error) fail("getUnreadNotificationCount", error);
  return count ?? 0;
}

// ─── Action Receipts + Undo ────────────────────────────────────────────────

const MAX_ACTIONS = 50;
const MAX_PENDING = 20;
const ACTION_COLUMNS = "id, kind, summary, undoable, undone, snapshot, created_at";

type ActionRow = {
  id: string;
  kind: ActionKind;
  summary: string;
  undoable: boolean;
  undone: boolean;
  snapshot: ActionSnapshot | null;
  created_at: string;
};

function actionFromRow(r: ActionRow): ActionRecord {
  return {
    id: r.id,
    kind: r.kind,
    summary: r.summary,
    createdAt: iso(r.created_at),
    undoable: r.undoable,
    undone: r.undone,
    snapshot: r.snapshot ?? {},
  };
}

/** Deletes a student's rows in `table` beyond the newest `keep`. */
async function trimNewest(table: "action_records" | "pending_confirmations", keep: number) {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from(table)
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(keep, keep + PAGE - 1);
  if (error) fail(`trim ${table}`, error);
  const ids = (data ?? []).map((r: { id: string }) => r.id);
  if (ids.length === 0) return;
  const { error: delError } = await db.from(table).delete().eq("user_id", userId).in("id", ids);
  if (delError) fail(`trim ${table}`, delError);
}

export async function recordAction(
  kind: ActionKind,
  summary: string,
  snapshot: ActionSnapshot,
  undoable = true
): Promise<ActionRecord> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("action_records")
    .insert({ user_id: userId, kind, summary, snapshot, undoable })
    .select(ACTION_COLUMNS)
    .single();
  if (error) fail("recordAction", error);
  await trimNewest("action_records", MAX_ACTIONS);
  const record = actionFromRow(data as ActionRow);
  console.log("[store] recordAction:", record.id, kind);
  return record;
}

/** Removes an undo entry whose changes were rolled back (Pipeline V2 apply),
 *  so no stray Undo survives. If the delete fails, marks it not undoable. */
export async function retireAction(id: string): Promise<void> {
  if (!isUuid(id)) return;
  const { db, userId } = ctx();
  const { error } = await db.from("action_records").delete().eq("user_id", userId).eq("id", id);
  if (!error) return;
  const { error: updateError } = await db.from("action_records").update({ undoable: false }).eq("user_id", userId).eq("id", id);
  if (updateError) fail("retireAction", updateError);
}

async function findActionRecord(id: string): Promise<ActionRecord | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("action_records")
    .select(ACTION_COLUMNS)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("findActionRecord", error);
  return data ? actionFromRow(data as ActionRow) : null;
}

/** The signed-in student's action records with these ids (others are simply
 *  absent). Used to re-check Undo when a saved chat is reopened. */
export async function getActionsByIds(ids: string[]): Promise<ActionRecord[]> {
  if (ids.length === 0) return [];
  const { db, userId } = ctx();
  const { data, error } = await db.from("action_records").select(ACTION_COLUMNS).eq("user_id", userId).in("id", ids.slice(0, MAX_ACTIONS));
  if (error) fail("getActionsByIds", error);
  return ((data ?? []) as ActionRow[]).map(actionFromRow);
}

export async function getRecentActions(limit = 20): Promise<ActionRecord[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("action_records")
    .select(ACTION_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(Math.max(1, Math.min(limit, MAX_ACTIONS)));
  if (error) fail("getRecentActions", error);
  return ((data ?? []) as ActionRow[]).map(actionFromRow);
}

export async function undoAction(id: string): Promise<{ ok: boolean; message: string }> {
  const record = await findActionRecord(id);
  if (!record) return { ok: false, message: "That action could not be found." };
  if (record.undone) return { ok: false, message: "Already undone." };
  if (!record.undoable) return { ok: false, message: "This action can't be undone." };

  // Claim the undo atomically so a double click can't apply it twice.
  const { db, userId } = ctx();
  const { data: claimed, error } = await db
    .from("action_records")
    .update({ undone: true })
    .eq("user_id", userId)
    .eq("id", id)
    .eq("undone", false)
    .eq("undoable", true)
    .select("id");
  if (error) fail("undoAction", error);
  if (!claimed?.length) return { ok: false, message: "Already undone." };

  try {
    await applyUndo(record);
  } catch (e) {
    await db.from("action_records").update({ undone: false }).eq("user_id", userId).eq("id", id);
    throw e;
  }
  console.log("[store] undoAction:", id, record.kind);
  // An instant change's decision record (B9); a ChangeSet's follows markChangeSet.
  await setDecisionOutcome({ actionId: id }, "undone");
  return { ok: true, message: "Undone." };
}

async function applyUndo(record: ActionRecord): Promise<void> {
  const snap = record.snapshot;
  switch (record.kind) {
    case "add_task":
    case "create_plan":
    case "add_recurring_task": {
      await deleteTaskIds("undoAction", snap.addedTaskIds ?? []);
      if (snap.addedPlanId) await deletePlan(snap.addedPlanId);
      break;
    }
    case "delete_task":
    case "delete_all_tasks": {
      // A Too big split: its smaller steps leave as the original comes back.
      await deleteTaskIds("undoAction", snap.addedTaskIds ?? []);
      // Plans first, so the tasks come back linked to them.
      for (const plan of snap.removedPlans ?? []) await restorePlanRow(plan);
      await restoreTasks(snap.removedTasks ?? []);
      break;
    }
    case "complete_task": {
      if (snap.completedTaskId) await updateTask(snap.completedTaskId, { completed: false });
      break;
    }
    case "move_tasks": {
      for (const move of snap.moves ?? []) {
        await updateTask(move.taskId, { calendarId: move.fromCalendarId });
      }
      break;
    }
    case "reschedule_task": {
      const r = snap.rescheduled;
      if (r) {
        await updateTask(r.taskId, {
          date: r.fromDate,
          time: r.fromTime,
          // Only a move that also shifted a range's end records it.
          ...(r.fromEndDate !== undefined ? { endDate: r.fromEndDate } : {}),
        });
      }
      for (const move of snap.rescheduledMany ?? []) {
        await updateTask(move.taskId, { date: move.fromDate, time: move.fromTime });
      }
      // The Type selector, Dismiss and the project color picker record under this
      // kind too: action_records.kind has a check constraint, so a new kind would
      // need a migration before Undo worked.
      for (const r of snap.restoredFields ?? []) {
        await updateTask(r.taskId, r.fields as Partial<Omit<Task, "id">>);
      }
      for (const g of snap.restoredGroups ?? []) await updateTasksByIds(g.ids, g.fields as Partial<Omit<Task, "id">>);
      if (snap.planColor) await updatePlan(snap.planColor.planId, { color: snap.planColor.from });
      break;
    }
    case "apply_changeset": {
      if (!snap.batch) break;
      await undoBatchSteps(snap.batch.steps);
      await markChangeSet(snap.batch.changeSetId, "undone", { from: "confirmed" });
      break;
    }
  }
}

/** Reverses a Pipeline V2 batch: the steps run last-first, and each field
 *  goes back only if it still holds what the batch wrote (compare-and-restore,
 *  lib/pipeline/undo-core.ts). Also used by lib/pipeline/apply.ts to roll back
 *  a ChangeSet that failed partway. */
export async function undoBatchSteps(steps: BatchUndoStep[]): Promise<void> {
  await undoStepsWith(
    {
      getTasksByIds: async (ids) => {
        const valid = ids.filter(isUuid);
        return valid.length ? selectTasks("undoBatchSteps", (q) => q.in("id", valid)) : [];
      },
      getPlan: getPlanById,
      deleteTasks: async (ids) => {
        await deleteTaskIds("undoBatchSteps", ids);
      },
      deletePlan,
      restoreTasks,
      restorePlan: restorePlanRow,
      updateTask,
      updatePlan,
    },
    steps
  );
}

// ─── Confirm-tier gating (delete_all_tasks, large move_tasks) ────────────────

type PendingRow = {
  id: string;
  kind: ActionKind;
  message: string;
  payload: Record<string, unknown> | null;
  created_at: string;
};

const PENDING_COLUMNS = "id, kind, message, payload, created_at";

function pendingFromRow(r: PendingRow): PendingConfirmation {
  return { id: r.id, kind: r.kind, message: r.message, createdAt: iso(r.created_at), payload: r.payload ?? {} };
}

export async function addPendingConfirmation(
  kind: ActionKind,
  message: string,
  payload: Record<string, unknown>
): Promise<PendingConfirmation> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("pending_confirmations")
    .insert({ user_id: userId, kind, message, payload })
    .select(PENDING_COLUMNS)
    .single();
  if (error) fail("addPendingConfirmation", error);
  await trimNewest("pending_confirmations", MAX_PENDING);
  const pending = pendingFromRow(data as PendingRow);
  console.log("[store] addPendingConfirmation:", pending.id, kind);
  return pending;
}

export async function getPendingConfirmation(id: string): Promise<PendingConfirmation | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("pending_confirmations")
    .select(PENDING_COLUMNS)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("getPendingConfirmation", error);
  return data ? pendingFromRow(data as PendingRow) : null;
}

/** Confirmations still waiting on the student, newest first — lets a reloaded
 *  chat bring back its Confirm/Cancel buttons. */
export async function getOpenPendingConfirmations(): Promise<PendingConfirmation[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("pending_confirmations")
    .select(PENDING_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(MAX_PENDING);
  if (error) fail("getOpenPendingConfirmations", error);
  return ((data ?? []) as PendingRow[]).map(pendingFromRow);
}

/** Removes a pending confirmation. Returns true only for the caller that
 *  actually removed it, so a double-clicked confirm runs the action once. */
export async function resolvePendingConfirmation(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db.from("pending_confirmations").delete().eq("user_id", userId).eq("id", id).select("id");
  if (error) fail("resolvePendingConfirmation", error);
  return (data?.length ?? 0) > 0;
}

// ─── Pipeline V2 change sets (lib/pipeline/changeset.ts) ─────────────────────

const CHANGE_SET_COLUMNS =
  "id, user_id, source, request_text, summary, intent, target_plan_id, ops, assumptions, status, created_at, confirmed_at, action_id, applied_at";

type ChangeSetRow = {
  id: string;
  user_id: string;
  source: ChangeSet["source"];
  request_text: string;
  summary: string;
  intent: ChangeSet["intent"];
  target_plan_id: string | null;
  ops: ChangeSet["ops"] | null;
  assumptions: string[] | null;
  status: ChangeSetStatus;
  created_at: string;
  confirmed_at: string | null;
  action_id: string | null;
  applied_at: string | null;
};

function changeSetFromRow(r: ChangeSetRow): ChangeSet {
  return {
    id: r.id,
    user_id: r.user_id,
    source: r.source,
    request_text: r.request_text,
    summary: r.summary,
    intent: r.intent,
    target_plan_id: r.target_plan_id,
    ops: r.ops ?? [],
    assumptions: r.assumptions ?? [],
    status: r.status,
    created_at: iso(r.created_at),
    confirmed_at: r.confirmed_at ? iso(r.confirmed_at) : null,
    action_id: r.action_id,
    applied_at: r.applied_at ? iso(r.applied_at) : null,
  };
}

/**
 * Saves a draft ChangeSet for the current student. The id is the idempotency
 * key: saving the same id again updates it only while it is still a draft
 * (an edited preview) and otherwise returns the stored one unchanged.
 * Throws if the ChangeSet is invalid, not a draft, or for another student.
 */
export async function saveChangeSet(input: ChangeSet): Promise<ChangeSet> {
  const parsed = parseChangeSet(input);
  if (!parsed.ok) throw new Error(`[store] saveChangeSet: invalid ChangeSet: ${parsed.error}`);
  const cs = parsed.changeSet;
  const { db, userId } = ctx();
  if (cs.user_id !== userId) throw new Error("[store] saveChangeSet: ChangeSet belongs to another student");
  if (cs.status !== "draft") throw new Error("[store] saveChangeSet: only drafts can be saved");

  const content = {
    source: cs.source,
    request_text: cs.request_text,
    summary: cs.summary,
    intent: cs.intent,
    target_plan_id: cs.target_plan_id,
    ops: cs.ops,
    assumptions: cs.assumptions,
  };
  const { data, error } = await db
    .from("change_sets")
    .insert({ id: cs.id, user_id: userId, status: "draft", created_at: cs.created_at, ...content })
    .select(CHANGE_SET_COLUMNS)
    .single();
  if (!error) return changeSetFromRow(data as ChangeSetRow);
  if ((error as DbError).code !== "23505") fail("saveChangeSet", error);

  // Already saved: update in place while it is still a draft.
  const { data: updated, error: updateError } = await db
    .from("change_sets")
    .update(content)
    .eq("user_id", userId)
    .eq("id", cs.id)
    .eq("status", "draft")
    .select(CHANGE_SET_COLUMNS)
    .maybeSingle();
  if (updateError) fail("saveChangeSet", updateError);
  if (updated) return changeSetFromRow(updated as ChangeSetRow);
  const existing = await getChangeSet(cs.id);
  if (!existing) throw new Error("[store] saveChangeSet: id is taken");
  return existing;
}

export async function getChangeSet(id: string): Promise<ChangeSet | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("change_sets")
    .select(CHANGE_SET_COLUMNS)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("getChangeSet", error);
  return data ? changeSetFromRow(data as ChangeSetRow) : null;
}

/**
 * Moves a ChangeSet to `status`. With `from`, only a ChangeSet currently in
 * that status (or one of them) changes, so this doubles as an atomic claim:
 * of two racing confirms, only one gets true. Confirming stamps confirmed_at;
 * going back to draft clears it. `actionId` records the undo entry and
 * `applied` stamps applied_at (apply finished, with or without an undo entry).
 * The change_sets_guard trigger refuses any other status change.
 */
export async function markChangeSet(
  id: string,
  status: ChangeSetStatus,
  opts: { from?: ChangeSetStatus | ChangeSetStatus[]; actionId?: string | null; applied?: boolean } = {}
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { db, userId } = ctx();
  const row: Record<string, unknown> = { status };
  if (status === "confirmed") row.confirmed_at = new Date().toISOString();
  if (status === "draft") {
    row.confirmed_at = null;
    row.action_id = null;
    row.applied_at = null;
  }
  if (opts.applied) row.applied_at = new Date().toISOString();
  if (opts.actionId !== undefined) row.action_id = isUuid(opts.actionId) ? opts.actionId : null;
  let q = db.from("change_sets").update(row).eq("user_id", userId).eq("id", id);
  if (opts.from !== undefined) {
    const from = Array.isArray(opts.from) ? opts.from : [opts.from];
    q = from.length === 1 ? q.eq("status", from[0]) : q.in("status", from);
  }
  const { data, error } = await q.select("id");
  if (error) fail("markChangeSet", error);
  const changed = (data?.length ?? 0) > 0;
  if (changed) console.log("[store] markChangeSet:", id, "→", status);
  // The request's decision record follows its ChangeSet (B9).
  if (changed) {
    const outcome: Outcome | null =
      status === "discarded" ? "discarded" : status === "undone" ? "undone" : status === "confirmed" && opts.applied ? "confirmed" : null;
    if (outcome) await setDecisionOutcome({ changeSetId: id }, outcome, { actionId: opts.actionId ?? null });
  }
  return changed;
}

/** The student's ChangeSets with these ids (any status). */
export async function getChangeSetsByIds(ids: string[]): Promise<ChangeSet[]> {
  const wanted = ids.filter(isUuid).slice(0, 100);
  if (wanted.length === 0) return [];
  const { db, userId } = ctx();
  const { data, error } = await db.from("change_sets").select(CHANGE_SET_COLUMNS).eq("user_id", userId).in("id", wanted);
  if (error) fail("getChangeSetsByIds", error);
  return ((data ?? []) as ChangeSetRow[]).map(changeSetFromRow);
}

/** The student's drafts created at or after `sinceIso`, newest first (at most 20). */
export async function listDraftChangeSets(sinceIso: string): Promise<ChangeSet[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("change_sets")
    .select(CHANGE_SET_COLUMNS)
    .eq("user_id", userId)
    .eq("status", "draft")
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) fail("listDraftChangeSets", error);
  return ((data ?? []) as ChangeSetRow[]).map(changeSetFromRow);
}

/** Discards the student's drafts created before `beforeIso`. Returns the ones
 *  it changed, so each can be logged. */
export async function expireDraftChangeSets(beforeIso: string): Promise<Pick<ChangeSet, "id" | "intent" | "ops">[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("change_sets")
    .update({ status: "discarded" })
    .eq("user_id", userId)
    .eq("status", "draft")
    .lt("created_at", beforeIso)
    .select("id, intent, ops");
  if (error) fail("expireDraftChangeSets", error);
  return ((data ?? []) as { id: string; intent: ChangeSet["intent"]; ops: ChangeSet["ops"] | null }[]).map((r) => ({
    id: r.id,
    intent: r.intent,
    ops: r.ops ?? [],
  }));
}

// ─── Daily Brief config ───────────────────────────────────────────────────────

export async function getBriefConfig(): Promise<BriefConfig | null> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("brief_configs")
    .select("sources, cadence, delivery_time")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("getBriefConfig", error);
  if (!data) return null;
  return {
    sources: Array.isArray(data.sources) ? data.sources : [],
    cadence: data.cadence,
    deliveryTime: data.delivery_time,
  };
}

export async function saveBriefConfig(config: BriefConfig): Promise<BriefConfig> {
  const { db, userId } = ctx();
  const { error } = await db.from("brief_configs").upsert(
    {
      user_id: userId,
      sources: config.sources.map((src) => ({ ...src })),
      cadence: config.cadence,
      delivery_time: config.deliveryTime,
    },
    { onConflict: "user_id" }
  );
  if (error) fail("saveBriefConfig", error);
  console.log("[store] saveBriefConfig — sources:", config.sources.length, "| cadence:", config.cadence, "| time:", config.deliveryTime);
  return (await getBriefConfig())!;
}

// Tracks an in-flight Anthropic Message Batch submitted by the daily-brief cron job
// (see app/api/cron/daily-brief/route.ts) so the next cron tick knows to poll for the
// result instead of resubmitting. Stored on the student's brief_configs row.
export async function getPendingBriefBatch(): Promise<PendingBriefBatch | null> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("brief_configs")
    .select("pending_batch_id, pending_batch_submitted_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("getPendingBriefBatch", error);
  if (!data?.pending_batch_id) return null;
  return { batchId: data.pending_batch_id, submittedAt: iso(data.pending_batch_submitted_at ?? new Date().toISOString()) };
}

export async function setPendingBriefBatch(batch: PendingBriefBatch | null): Promise<void> {
  const { db, userId } = ctx();
  const { error } = batch
    ? await db
        .from("brief_configs")
        .upsert(
          { user_id: userId, pending_batch_id: batch.batchId, pending_batch_submitted_at: batch.submittedAt },
          { onConflict: "user_id" }
        )
    : await db
        .from("brief_configs")
        .update({ pending_batch_id: null, pending_batch_submitted_at: null })
        .eq("user_id", userId);
  if (error) fail("setPendingBriefBatch", error);
  console.log("[store] setPendingBriefBatch:", batch ? `${batch.batchId} (submitted ${batch.submittedAt})` : "cleared");
}

// ─── Canvas .ics feed connection ──────────────────────────────────────────────
// The feed URL contains a private token that grants read access to the
// student's Canvas calendar, so it stays on the server: the browser only ever
// gets getCanvasFeedStatus(), which masks it.

type CanvasFeedRow = { ics_url: string; connected_at: string; last_synced_at: string | null; last_sync_count: number };

function canvasFeedFromRow(r: CanvasFeedRow): CanvasFeedConfig {
  return {
    icsUrl: decryptFeedUrl(r.ics_url),
    connectedAt: iso(r.connected_at),
    lastSyncedAt: r.last_synced_at ? iso(r.last_synced_at) : null,
    lastSyncCount: r.last_sync_count,
  };
}

/** "school.instructure.com/…/user_••••.ics" — host only, never the token. */
export function maskCanvasFeedUrl(icsUrl: string): string {
  return maskFeedUrl(icsUrl);
}

/** Full feed config including the secret URL. Server-only callers. */
export async function getCanvasFeed(): Promise<CanvasFeedConfig | null> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("canvas_feeds")
    .select("ics_url, connected_at, last_synced_at, last_sync_count")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("getCanvasFeed", error);
  return data ? canvasFeedFromRow(data as CanvasFeedRow) : null;
}

/** Safe to send to the browser. */
export async function getCanvasFeedStatus(): Promise<CanvasFeedStatus | null> {
  const feed = await getCanvasFeed();
  if (!feed) return null;
  return {
    maskedUrl: maskCanvasFeedUrl(feed.icsUrl),
    homeUrl: canvasHomeUrl(feed.icsUrl),
    connectedAt: feed.connectedAt,
    lastSyncedAt: feed.lastSyncedAt,
    lastSyncCount: feed.lastSyncCount,
    itemCount: await countCanvasTasks(),
  };
}

/** How many Canvas items (done or not) are in this student's calendar. */
export async function countCanvasTasks(): Promise<number> {
  const { db, userId } = ctx();
  const { data, error } = await db.from("tasks").select("id").eq("user_id", userId).eq("source", "canvas");
  if (error) fail("countCanvasTasks", error);
  return data?.length ?? 0;
}

/** Overnight 2, Phase 6 (Sid approved): Disconnect Canvas. Always deletes the
 *  stored feed link, so nothing syncs again; deletes the items it brought in
 *  only when the student said so. Only this student's rows. */
export async function disconnectCanvas(opts: { removeItems: boolean }): Promise<{ removedItems: number }> {
  const { db, userId } = ctx();
  const { error } = await db.from("canvas_feeds").delete().eq("user_id", userId);
  if (error) fail("disconnectCanvas feed", error);
  let removedItems = 0;
  if (opts.removeItems) {
    const { data, error: taskError } = await db.from("tasks").delete().eq("user_id", userId).eq("source", "canvas").select("id");
    if (taskError) fail("disconnectCanvas tasks", taskError);
    removedItems = data?.length ?? 0;
  }
  console.log("[store] disconnectCanvas: removed items:", removedItems);
  return { removedItems };
}

/** Overnight 2, Phase 6: deletes this student's observation log rows
 *  (`step_events`), all of them or only some kinds ("Tangent noticed" →
 *  Forget). Nothing to do on a database without the table. */
export async function forgetObservations(kinds?: readonly string[]): Promise<number> {
  const { db, userId } = ctx();
  if (kinds && kinds.length === 0) return 0;
  let q = db.from("step_events").delete().eq("user_id", userId);
  if (kinds) q = q.in("kind", kinds as string[]);
  const { data, error } = await q.select("id");
  if (error) {
    if (schemaErrorKind(error) === "missing_table") return 0;
    fail("forgetObservations", error);
  }
  return data?.length ?? 0;
}

export async function saveCanvasFeed(icsUrl: string): Promise<CanvasFeedConfig> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("canvas_feeds")
    .upsert(
      { user_id: userId, ics_url: encryptFeedUrl(icsUrl), connected_at: new Date().toISOString(), last_synced_at: null, last_sync_count: 0 },
      { onConflict: "user_id" }
    )
    .select("ics_url, connected_at, last_synced_at, last_sync_count")
    .single();
  if (error) fail("saveCanvasFeed", error);
  console.log("[store] saveCanvasFeed: connected");
  // Round 5A Phase 3: Canvas means school, so the student gets School.
  await ensureAreaProjects({ canvasConnected: true });
  return canvasFeedFromRow(data as CanvasFeedRow);
}

export async function recordCanvasSync(count: number): Promise<CanvasFeedConfig | null> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("canvas_feeds")
    .update({ last_synced_at: new Date().toISOString(), last_sync_count: count })
    .eq("user_id", userId)
    .select("ics_url, connected_at, last_synced_at, last_sync_count")
    .maybeSingle();
  if (error) fail("recordCanvasSync", error);
  console.log("[store] recordCanvasSync — count:", count);
  return data ? canvasFeedFromRow(data as CanvasFeedRow) : null;
}

// ─── Reset ────────────────────────────────────────────────────────────────────

/** Deletes everything the current student has made and sends them back to
 *  onboarding. Keeps the account, name, email, timezone, the four default
 *  calendars and any registered pen. Only this student's rows are touched. */
export async function resetUserData(): Promise<void> {
  const { db, userId } = ctx();
  // Tasks first (task chats cascade), then everything that may point at them.
  const tables = [
    "tasks",
    "plans",
    "chat_sessions",
    "notifications",
    "action_records",
    "pending_confirmations",
    "voice_logs",
    "context_entries",
    "brief_configs",
    "canvas_feeds",
    "paths", // path_nodes cascade
  ];
  for (const table of tables) {
    const { error } = await db.from(table).delete().eq("user_id", userId);
    if (error) fail(`resetUserData ${table}`, error);
  }
  // Newer tables: skipped quietly on a database that doesn't have them yet.
  // step_events: the observation log (Round 4). It was missed here before.
  for (const table of ["change_sets", "ai_decisions", "context_slots", "grill_questions", "step_events", "plan_aliases"]) {
    const { error } = await db.from(table).delete().eq("user_id", userId);
    if (error && schemaErrorKind(error) !== "missing_table") fail(`resetUserData ${table}`, error);
  }
  const { error: calError } = await db
    .from("calendars")
    .delete()
    .eq("user_id", userId)
    .not("id", "in", `(${DEFAULT_CALENDAR_ORDER.join(",")})`);
  if (calError) fail("resetUserData calendars", calError);
  forgetMemo("calendars");
  forgetMemo("timezone");
  await updateProfile("resetUserData", {
    onboarded_at: null,
    is_high_school: null,
    help_focus: null,
    slip_point: null,
    day_view: null,
    working_toward: null,
    starting_intent: null,
    weekly_plan: [],
    last_voice_command: null,
    last_voice_response: null,
    context_summary: "",
    context_interactions: 0,
    context_updated_at: new Date().toISOString(),
  });
  await updateProfileOptional("resetUserData prefs", { notification_prefs: {}, week_start: 0 });
  console.log("[store] resetUserData: done");
}

// ─── Paths ───────────────────────────────────────────────────────────────────
// Several goals, each with its own tree (paths + path_nodes). A node belongs
// to exactly one Path via pathId; lib/path-layout.ts lays out one Path at a
// time. The database cascades a deleted path or node to everything under it.

export type PathSpace = { paths: Path[]; nodes: PathNode[] };

type PathRow = {
  id: string;
  title: string;
  kind: Path["kind"];
  target: string;
  current: string;
  deadline: string | null;
  hours_per_week: number | null;
  constraints: string | null;
  standing: string | null;
  created_at: string;
  updated_at: string;
  last_opened_at?: string | null;
};

const PATH_COLUMNS =
  "id, title, kind, target, current, deadline, hours_per_week, constraints, standing, created_at, updated_at";

function pathFromRow(r: PathRow): Path {
  const p: Path = {
    id: r.id,
    title: r.title,
    kind: r.kind,
    target: r.target,
    current: r.current,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
  if (r.deadline !== null) p.deadline = r.deadline;
  if (r.hours_per_week !== null) p.hoursPerWeek = Number(r.hours_per_week);
  if (r.constraints !== null) p.constraints = r.constraints;
  if (r.standing !== null) p.standing = r.standing;
  if (r.last_opened_at) p.lastOpenedAt = iso(r.last_opened_at);
  return p;
}

function pathPatchToRow(patch: Partial<Omit<Path, "id" | "createdAt">>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const has = (k: keyof Path) => Object.prototype.hasOwnProperty.call(patch, k);
  if (has("title") && patch.title != null) row.title = patch.title;
  if (has("kind") && patch.kind != null) row.kind = patch.kind;
  if (has("target")) row.target = patch.target ?? "";
  if (has("current")) row.current = patch.current ?? "";
  if (has("deadline")) row.deadline = patch.deadline ?? null;
  if (has("hoursPerWeek")) row.hours_per_week = patch.hoursPerWeek ?? null;
  if (has("constraints")) row.constraints = patch.constraints ?? null;
  if (has("standing")) row.standing = patch.standing ?? null;
  return row;
}

type PathNodeRow = {
  id: string;
  path_id: string;
  parent_id: string | null;
  kind: PathNode["kind"];
  title: string;
  detail: string | null;
  rationale: string | null;
  effort: string | null;
  category: PathNode["category"] | null;
  hours_per_week: number | null;
  years: number | null;
  status: TangentStatus;
  origin: PathNode["origin"];
  created_at: string;
};

const PATH_NODE_COLUMNS =
  "id, path_id, parent_id, kind, title, detail, rationale, effort, category, hours_per_week, years, status, origin, created_at";

function pathNodeFromRow(r: PathNodeRow): PathNode {
  const n: PathNode = {
    id: r.id,
    pathId: r.path_id,
    parentId: r.parent_id,
    kind: r.kind,
    title: r.title,
    status: r.status,
    origin: r.origin,
    createdAt: iso(r.created_at),
  };
  if (r.detail !== null) n.detail = r.detail;
  if (r.rationale !== null) n.rationale = r.rationale;
  if (r.effort !== null) n.effort = r.effort;
  if (r.category) n.category = r.category;
  if (r.hours_per_week !== null) n.hoursPerWeek = Number(r.hours_per_week);
  if (r.years !== null) n.years = Number(r.years);
  return n;
}

function pathNodePatchToRow(patch: Partial<Omit<PathNode, "id" | "createdAt">>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const has = (k: keyof PathNode) => Object.prototype.hasOwnProperty.call(patch, k);
  if (has("pathId") && isUuid(patch.pathId)) row.path_id = patch.pathId;
  if (has("parentId")) row.parent_id = isUuid(patch.parentId) ? patch.parentId : null;
  if (has("kind") && patch.kind != null) row.kind = patch.kind;
  if (has("title") && patch.title != null) row.title = patch.title;
  if (has("detail")) row.detail = patch.detail ?? null;
  if (has("rationale")) row.rationale = patch.rationale ?? null;
  if (has("effort")) row.effort = patch.effort ?? null;
  if (has("category")) row.category = patch.category ?? null;
  if (has("hoursPerWeek")) row.hours_per_week = patch.hoursPerWeek ?? null;
  if (has("years")) row.years = patch.years ?? null;
  if (has("status") && patch.status != null) row.status = patch.status;
  if (has("origin") && patch.origin != null) row.origin = patch.origin;
  return row;
}

async function selectPathNodes(where: string, pathId?: string): Promise<PathNode[]> {
  const { db, userId } = ctx();
  const rows = await selectAll<PathNodeRow>(where, (from, to) => {
    let q = db.from("path_nodes").select(PATH_NODE_COLUMNS).eq("user_id", userId);
    if (pathId) q = q.eq("path_id", pathId);
    return q.order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to);
  });
  return rows.map(pathNodeFromRow);
}

// ─── Last opened (projects and Tangents) ─────────────────────────────────────
// The sidebar lists what a student actually opens. last_opened_at arrives with
// migration 20261114020000; until then reads skip it and opening is a no-op.

const missingLastOpened = createColumnMemo();

function noteMissingLastOpened(table: string, error: { code?: string; message?: string }): boolean {
  if (schemaErrorKind(error) !== "missing_column") return false;
  missingLastOpened.markMissing(table);
  warnSchemaOnce(`last_opened_at:${table}`, `${table}.last_opened_at is missing; run migration 20261114020000_last_opened.sql`);
  return true;
}

/** Stamps when the student opened a project or a Tangent. False when there's
 *  nothing to stamp (bad id, no such row, or the column isn't there yet). */
export async function markOpened(kind: "project" | "tangent", id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const table = kind === "project" ? "plans" : "paths";
  if (missingLastOpened.isMissing(table)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from(table)
    .update({ last_opened_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .select("id");
  if (error) {
    if (noteMissingLastOpened(table, error)) return false;
    fail("markOpened", error);
  }
  return (data ?? []).length > 0;
}

export async function getPathSpace(): Promise<PathSpace> {
  const { db, userId } = ctx();
  const readPaths = (withOpened: boolean) =>
    db
      .from("paths")
      .select(withOpened ? `${PATH_COLUMNS}, last_opened_at` : PATH_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
  const [first, nodes] = await Promise.all([readPaths(!missingLastOpened.isMissing("paths")), selectPathNodes("getPathSpace")]);
  let pathsRes = first;
  if (pathsRes.error && noteMissingLastOpened("paths", pathsRes.error)) pathsRes = await readPaths(false);
  if (pathsRes.error) fail("getPathSpace", pathsRes.error);
  return { paths: ((pathsRes.data ?? []) as unknown as PathRow[]).map(pathFromRow), nodes };
}

/** Just the student's Paths (their goals), without the node trees. For the
 *  AI's picture of the student (lib/ai/student-context.ts). */
export async function getPathGoals(): Promise<Path[]> {
  const { db, userId } = ctx();
  const { data, error } = await db.from("paths").select(PATH_COLUMNS).eq("user_id", userId).order("created_at", { ascending: true });
  if (error) fail("getPathGoals", error);
  return ((data ?? []) as PathRow[]).map(pathFromRow);
}

/** One Path and only its own nodes. What the deep view loads. */
export async function getPath(pathId: string): Promise<{ path: Path; nodes: PathNode[] } | null> {
  if (!isUuid(pathId)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db.from("paths").select(PATH_COLUMNS).eq("user_id", userId).eq("id", pathId).maybeSingle();
  if (error) fail("getPath", error);
  if (!data) return null;
  return { path: pathFromRow(data as PathRow), nodes: await selectPathNodes("getPath", pathId) };
}

export async function createPath(input: Omit<Path, "id" | "createdAt" | "updatedAt">): Promise<Path> {
  const { db, userId } = ctx();
  const row = { user_id: userId, target: "", current: "", ...pathPatchToRow(input) };
  const { data, error } = await db.from("paths").insert(row).select(PATH_COLUMNS).single();
  if (error) fail("createPath", error);
  return pathFromRow(data as PathRow);
}

export async function updatePath(id: string, patch: Partial<Omit<Path, "id" | "createdAt">>): Promise<Path | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const row = pathPatchToRow(patch);
  // Touch the row even for an empty patch, so updatedAt still moves.
  if (Object.keys(row).length === 0) row.updated_at = new Date().toISOString();
  const { data, error } = await db
    .from("paths")
    .update(row)
    .eq("user_id", userId)
    .eq("id", id)
    .select(PATH_COLUMNS)
    .maybeSingle();
  if (error) fail("updatePath", error);
  return data ? pathFromRow(data as PathRow) : null;
}

/** Removes a Path and every node in it. */
export async function removePath(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { db, userId } = ctx();
  const { data, error } = await db.from("paths").delete().eq("user_id", userId).eq("id", id).select("id");
  if (error) fail("removePath", error);
  return (data ?? []).length > 0;
}

export async function getPathNode(id: string): Promise<PathNode | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("path_nodes")
    .select(PATH_NODE_COLUMNS)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("getPathNode", error);
  return data ? pathNodeFromRow(data as PathNodeRow) : null;
}

/** The chain from a node up to the root of its Path. Gives Claude the context
 *  that a node four levels deep is still, ultimately, about one goal. */
export async function pathAncestry(id: string): Promise<PathNode[]> {
  const start = await getPathNode(id);
  if (!start) return [];
  const nodes = await selectPathNodes("pathAncestry", start.pathId);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: PathNode[] = [];
  let cursor: PathNode | undefined = byId.get(id) ?? start;
  let guard = 0;
  while (cursor && guard++ < 32) {
    chain.unshift(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return chain;
}

type NewPathNode = Omit<PathNode, "id" | "createdAt" | "status"> & { status?: TangentStatus };

function newPathNodeRow(userId: string, input: NewPathNode): Record<string, unknown> {
  return {
    user_id: userId,
    ...pathNodePatchToRow({
      ...input,
      status: input.status ?? (input.kind === "idea" ? "suggested" : "accepted"),
    }),
  };
}

export async function addPathNode(input: NewPathNode): Promise<PathNode> {
  const [node] = await addPathNodes([input]);
  return node;
}

export async function addPathNodes(items: NewPathNode[]): Promise<PathNode[]> {
  if (items.length === 0) return [];
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("path_nodes")
    .insert(items.map((item) => newPathNodeRow(userId, item)))
    .select(PATH_NODE_COLUMNS);
  if (error) fail("addPathNodes", error);
  // Inserted rows come back in insert order.
  return (data as PathNodeRow[]).map(pathNodeFromRow);
}

export async function updatePathNode(
  id: string,
  patch: Partial<Omit<PathNode, "id" | "createdAt">>
): Promise<PathNode | null> {
  if (!isUuid(id)) return null;
  const row = pathNodePatchToRow(patch);
  if (Object.keys(row).length === 0) return getPathNode(id);
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("path_nodes")
    .update(row)
    .eq("user_id", userId)
    .eq("id", id)
    .select(PATH_NODE_COLUMNS)
    .maybeSingle();
  if (error) fail("updatePathNode", error);
  return data ? pathNodeFromRow(data as PathNodeRow) : null;
}

/** Removes a node and everything that grew from it. Returns how many went. */
export async function removePathNode(id: string): Promise<number> {
  const node = await getPathNode(id);
  if (!node) return 0;
  // The parent_id foreign key cascades; count the subtree first for the caller.
  const nodes = await selectPathNodes("removePathNode", node.pathId);
  const doomed = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of nodes) {
      if (n.parentId && doomed.has(n.parentId) && !doomed.has(n.id)) {
        doomed.add(n.id);
        grew = true;
      }
    }
  }
  const { db, userId } = ctx();
  const { error } = await db.from("path_nodes").delete().eq("user_id", userId).eq("id", id);
  if (error) fail("removePathNode", error);
  return doomed.size;
}

/** Clears a node's un-acted-on suggestions so regenerating doesn't pile up
 *  duplicates. Anything you kept is left alone. */
export async function clearSuggestions(parentId: string): Promise<void> {
  if (!isUuid(parentId)) return;
  const { db, userId } = ctx();
  const { error } = await db
    .from("path_nodes")
    .delete()
    .eq("user_id", userId)
    .eq("parent_id", parentId)
    .eq("status", "suggested");
  if (error) fail("clearSuggestions", error);
}

// ---- Grill me queue ----------------------------------------------------------

function isMissingTable(error: { code?: string; message: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /relation .* does not exist|Could not find the table/i.test(error.message);
}

let warnedGrillMissing = false;
function warnGrillMissing() {
  if (warnedGrillMissing) return;
  warnedGrillMissing = true;
  console.warn("[grill] grill_questions table missing: run the migration in docs/MANUAL-STEPS.md. The queue reads empty until then.");
}

type GrillRow = {
  id: string;
  project_id: string | null;
  question: string;
  kind: string;
  choices: unknown;
  priority: number;
  status: GrillStatus;
  answer: string | null;
  created_at: string;
  answered_at: string | null;
};

function grillFromRow(row: GrillRow): GrillItem {
  return {
    id: row.id,
    projectId: row.project_id,
    question: row.question,
    kind: row.kind,
    choices: Array.isArray(row.choices) ? row.choices.map(String) : [],
    priority: row.priority,
    status: row.status,
    answer: row.answer,
    createdAt: iso(row.created_at),
    answeredAt: row.answered_at ? iso(row.answered_at) : null,
  };
}

/** The student's queue, newest first. Questions left too long quietly expire. */
export async function getGrillQuestions(): Promise<GrillItem[]> {
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("grill_questions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    if (isMissingTable(error)) {
      warnGrillMissing();
      return [];
    }
    fail("getGrillQuestions", error);
  }
  const items = (data as GrillRow[]).map(grillFromRow);
  const now = new Date();
  const stale = items.filter((i) => isStale(i, now)).map((i) => i.id);
  if (stale.length) {
    const { error: expireError } = await db.from("grill_questions").update({ status: "expired" }).eq("user_id", userId).in("id", stale);
    if (expireError) console.warn("[grill] could not expire stale questions:", expireError.code ?? "unknown");
  }
  return items.map((i) => (stale.includes(i.id) ? { ...i, status: "expired" as const } : i));
}

/** Queues the questions a just-confirmed plan earns, and returns them. Empty
 *  whenever there's nothing to ask or nothing to ask about: never an error. */
export async function seedGrillQuestions(planId: string, said: string, askedJustNow: number): Promise<GrillItem[]> {
  if (!isUuid(planId)) return [];
  const { db, userId } = ctx();
  const { data: plan } = await db.from("plans").select("id,title").eq("id", planId).eq("user_id", userId).maybeSingle();
  if (!plan) return [];

  const { data: existing, error } = await db
    .from("grill_questions")
    .select("kind,status")
    .eq("user_id", userId)
    .eq("project_id", planId);
  if (error) {
    if (isMissingTable(error)) {
      warnGrillMissing();
      return [];
    }
    fail("seedGrillQuestions", error);
  }
  const asked = (existing as { kind: string; status: GrillStatus }[]).filter((r) => r.status !== "expired").map((r) => r.kind);

  const { entries } = await getUserContext();
  const drafts = pickGrillQuestions({
    title: plan.title as string,
    facts: entries.flatMap((e) => (e.original ? [e.fact, e.original] : [e.fact])),
    said,
    asked,
    // A plan already asked some of its budget counts those too.
    askedJustNow: askedJustNow + asked.length,
  });
  if (drafts.length === 0) return [];

  const { data: inserted, error: insertError } = await db
    .from("grill_questions")
    .insert(drafts.map((d) => ({ user_id: userId, project_id: planId, question: d.question, kind: d.kind, choices: d.choices, priority: d.priority })))
    .select("*");
  if (insertError) fail("seedGrillQuestions", insertError);
  return rankQueue((inserted as GrillRow[]).map(grillFromRow));
}

/** Saves the answer and files it under What Tangent knows, naming the project.
 *  Says whether it could change the plan; moving anything is the student's call. */
export async function answerGrillQuestion(
  id: string,
  answer: string,
): Promise<{ replan: boolean; projectId: string | null; question: string } | null> {
  if (!isUuid(id)) return null;
  const { db, userId } = ctx();
  const { data, error } = await db
    .from("grill_questions")
    .update({ status: "answered", answer, answered_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "open")
    .select("*")
    .maybeSingle();
  if (error) fail("answerGrillQuestion", error);
  if (!data) return null;
  const item = grillFromRow(data as GrillRow);

  let title: string | null = null;
  if (item.projectId) {
    const { data: plan } = await db.from("plans").select("title").eq("id", item.projectId).eq("user_id", userId).maybeSingle();
    title = (plan?.title as string | undefined) ?? null;
  }
  await addContextEntry({ category: factCategory(item.kind), fact: factFromAnswer(item, answer, title), source: "manual", projectId: item.projectId });
  return { replan: changesPlan(item.kind) && Boolean(item.projectId), projectId: item.projectId, question: item.question };
}

export async function skipGrillQuestion(id: string): Promise<void> {
  if (!isUuid(id)) return;
  const { db, userId } = ctx();
  const { error } = await db
    .from("grill_questions")
    .update({ status: "skipped", answered_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "open");
  if (error) fail("skipGrillQuestion", error);
}
