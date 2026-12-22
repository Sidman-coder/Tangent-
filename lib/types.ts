import type { DayView, HelpFocus, SchoolHours, SlipPoint, WorkingToward } from "./onboarding";

export type TaskKind = "school" | "academic-ec" | "side-ec" | "personal" | "commitment";

/** What kind of promise a task is, which decides where it sits on Today.
 *  Separate from TaskKind, which says what the work is about. Stored in
 *  tasks.commitment_type; read it through commitmentOf (lib/task-kind.ts). */
export type TaskCommitment = "fixed" | "reminder" | "flexible";

export type RecurringConfig = {
  enabled: boolean;
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  daysOfWeek?: number[]; // 0=Sun … 6=Sat
  dayOfMonth?: number;
  endDate?: string;       // YYYY-MM-DD
  occurrences?: number;
  parentId?: string;      // shared across all instances of the same series
};

export type Task = {
  id: string;
  title: string;
  date: string;       // YYYY-MM-DD
  time: string;       // HH:MM 24-hour
  completed: boolean;
  /**
   * school: recurring school block from onboarding
   * commitment: recurring non-goal activities (practice, coaching, club meetings) — scheduled, no completion tracking, no plan
   * academic-ec: research, competitions, olympiads — main extracurriculars colleges weigh heavily
   * side-ec: sports, hobbies, secondary activities
   * personal: default fallback
   */
  kind?: TaskKind;
  commitment?: TaskCommitment;
  /** When the student dismissed this overdue item from Must do. It stays on the calendar. */
  overdueDismissedAt?: string | null;
  /** When it was marked Done (ISO). Set by the store whenever `completed`
   *  changes; absent on tasks finished before the column existed. */
  completedAt?: string | null;
  /** Round 5A 4.3: block length in minutes on each day it covers. Null = the
   *  default 45-min block (lib/task-span.ts). */
  durationMin?: number | null;
  /** Round 5A 4.3: the last day a range task covers. Null = single date. */
  endDate?: string | null;
  /** Bug bash K10: an all-day event (tasks.all_day, migration 20261128010000).
   *  Absent before the migration runs; read it through isAllDayTask. */
  allDay?: boolean;
  calendarId?: string | null;
  planId?: string | null;
  notes?: string;
  recurring?: RecurringConfig;
  resources?: Array<{ label: string; url: string }>;
  startAction?: string;
  /** Set when this task was created by an external ingestion path rather than the user or AI. */
  source?: "canvas";
  /** The event's UID in its source feed. Lets a re-sync move or rename the task
   *  it already made instead of adding a second copy. */
  externalId?: string;
  /** The Path node this task is the scheduled first step of. Set only when the
   *  step is scheduled from a Path (lib/store.ts addPathTask); normal task
   *  edits never change it. */
  pathNodeId?: string;
  /** Read-only, filled in by getAppState for display: which Path it came from. */
  pathOrigin?: TaskPathOrigin;
};

export type TaskPathOrigin = { pathId: string; pathTitle: string; nodeTitle: string };

/** A node's scheduled first step as the Path view sees it, derived from the
 *  tasks linked to it. `active` is the open one (at most one, enforced by the
 *  database); `lastDone` the most recent completed one. */
export type PathNodeSchedule = {
  active?: { taskId: string; date: string; time: string; missed: boolean };
  lastDone?: { taskId: string; date: string; time: string };
};

/** One suggested open time for a first step, in the student's timezone. */
export type SuggestedSlot = { date: string; time: string; afterSchool: boolean };

export type Plan = {
  id: string;
  title: string;
  description: string;
  taskIds: string[];
  color: string;
  createdAt: string;
  taskCount: number;
  /** Round 5A Phase 3: School and Work are projects too. Null for a goal.
   *  Absent until migration 20261114000000_plan_kind runs. */
  kind?: PlanKind | null;
  /** When the student last opened it. Unset until then, or before migration 20261114020000. */
  lastOpenedAt?: string;
};

export type PlanKind = "school" | "work";

export type CalendarCategory = "ALL" | string;

export type CalendarDef = {
  id: string;
  name: string;
  category: CalendarCategory;
  color?: string;
};

// Alias matching the { id, name, color } shape used by calendar-intelligence
// code (getCalendars, moveTasksToCalendar, voice/agent prompts). CalendarDef
// is the canonical definition — this just gives it the name that code expects.
export type Calendar = CalendarDef;

export type CalendarEvent = {
  id: string;
  calendarId: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
};

export type UserProfile = {
  displayName: string;
  email: string;
  isHighSchool?: boolean | null;
  /** ISO time the first-run flow finished; null shows onboarding. */
  onboardedAt?: string | null;
  /** IANA timezone captured from the browser at onboarding. */
  timezone?: string;
  /** First day of the calendar week: Sunday, Monday, or Saturday. */
  weekStart?: 0 | 1 | 6;
  /** Onboarding answers (lib/onboarding.ts). null or missing means "not
   *  answered", and lib/personalize.ts keeps the default behavior. */
  helpFocus?: HelpFocus | null;
  slipPoint?: SlipPoint | null;
  dayView?: DayView | null;
  workingToward?: WorkingToward | null;
  /** The one thing the student wanted to start on; cleared once acted on. */
  startingIntent?: string | null;
  /** Read-only, derived from the onboarding School series in getAppState. */
  schoolHours?: SchoolHours | null;
  /** Minutes of work per day before it's too much (lib/load.ts). null means
   *  never answered: the spacing brain uses DEFAULT_CAPACITY and asks once. */
  capacity?: { weekday: number; weekend: number } | null;
};

export type VoiceLogEntry = {
  at: string;
  text: string;
  response: string;
  action: string;
  ok: boolean;
};

export type AppState = {
  tasks: Task[];
  calendars: CalendarDef[];
  events: CalendarEvent[];
  user: UserProfile;
  weeklyPlan: string[];
  lastVoiceCommand: string | null;
  lastVoiceResponse: string | null;
  plans: Plan[];
};

export interface ContextEntry {
  id: string;
  timestamp: string;
  category: "preference" | "habit" | "commitment" | "goal" | "person" | "work" | "general";
  /** What to show: the cleaned-up second-person line when there is one. */
  fact: string; // the extracted key point
  source: "chat" | "voice" | "manual";
  // Round 4 student model (absent until the migration runs).
  /** The student's own words, as stored. */
  original?: string;
  factCategory?: import("./student/facts").FactCategory;
  factSource?: import("./student/facts").FactSource;
  confidence?: number;
  lastConfirmedAt?: string | null;
  projectId?: string | null;
  usedCount?: number;
  slotKey?: string | null;
  /** Tangent guessed it; never shown as true until confirmed. */
  unconfirmed?: boolean;
}

export interface UserContext {
  entries: ContextEntry[];
  compressedSummary: string; // the compressed version when entries get long
  lastUpdated: string;
  totalInteractions: number;
}

export interface BriefSource {
  id: string;
  type: "rss" | "stale_check" | "manual_url";
  label: string;
  url?: string;
  lastFetched?: string;
}

export interface BriefConfig {
  sources: BriefSource[];
  cadence: "daily" | "weekdays" | "weekly";
  deliveryTime: string; // "07:00"
}

export interface CanvasFeedConfig {
  icsUrl: string;
  /** IANA zone the person's browser reported, e.g. "America/New_York". Due
   *  times are converted into it; the server itself runs on UTC. */
  timeZone?: string;
  connectedAt: string;
  lastSyncedAt: string | null;
  lastSyncCount: number;
}

/** What the browser may see about a Canvas feed: the URL is masked because the
 *  .ics link itself grants read access to the student's calendar. */
export interface CanvasFeedStatus {
  maskedUrl: string;
  /** The school's Canvas home page: host only, never the feed link. */
  homeUrl?: string | null;
  connectedAt: string;
  lastSyncedAt: string | null;
  lastSyncCount: number;
  /** Overnight 2, Phase 6: how many Canvas items sit in the student's
   *  calendar now, for the Disconnect question. */
  itemCount?: number;
}

// An Anthropic Message Batch submitted by the daily-brief cron job, awaiting a
// result on a later cron tick. See app/api/cron/daily-brief/route.ts.
export interface PendingBriefBatch {
  batchId: string;
  submittedAt: string;
}

export interface Notification {
  id: string;
  timestamp: string;
  type: "proactive_suggestion" | "daily_brief" | "overdue_task" | "upcoming_deadline" | "reschedule_offer";
  title: string;
  body: string;
  actionLabel?: string;
  actionData?: Record<string, unknown>;
  read: boolean;
  dismissed: boolean;
}

// ─── Action Receipts + Undo ────────────────────────────────────────────────
export type ActionKind =
  | "add_task"
  | "complete_task"
  | "delete_task"
  | "delete_all_tasks"
  | "add_recurring_task"
  | "create_plan"
  | "move_tasks"
  | "reschedule_task"
  /** A whole Pipeline V2 ChangeSet (lib/pipeline/apply.ts), undone as one. */
  | "apply_changeset";

/** Task fields an undo puts back. null clears the column. */
export type RestoredTaskFields = {
  durationMin?: number | null;
  endDate?: string | null;
  title?: string;
  date?: string;
  time?: string;
  completed?: boolean;
  calendarId?: string | null;
  notes?: string | null;
  kind?: TaskKind | null;
  commitment?: TaskCommitment | null;
  overdueDismissedAt?: string | null;
  allDay?: boolean;
};

/** One step that reverses part of an applied ChangeSet. Steps are recorded in
 *  the order the changes were made and undone in reverse. */
export type BatchUndoStep =
  | { type: "delete_tasks"; taskIds: string[] }
  | { type: "delete_plan"; planId: string }
  | { type: "restore_tasks"; tasks: Task[] }
  /** `set` is what the change set wrote; undo restores a field only while it
   *  still holds that value (lib/pipeline/undo-core.ts). Older steps have none. */
  | { type: "restore_task_fields"; taskId: string; fields: RestoredTaskFields; set?: RestoredTaskFields }
  | {
      type: "restore_plan";
      planId: string;
      title: string;
      description: string;
      taskIds: string[];
      taskCount: number;
      /** What the change set wrote to the title or description. */
      set?: { title?: string; description?: string };
      /** Tasks the change set added to the plan; undo removes only these. */
      addedTaskIds?: string[];
    }
  /** A plan the change set deleted (delete_plan op): undo puts it back and
   *  relinks its tasks (plan.taskIds) that are back on the calendar unlinked. */
  | { type: "restore_plan_row"; plan: Plan };

export type ActionSnapshot = {
  /** Full task objects removed by delete_task / delete_all_tasks — restored on undo. */
  removedTasks?: Task[];
  /** Plans a confirmed delete left empty and removed with it — restored on undo. */
  removedPlans?: Plan[];
  /** Ids of tasks added by add_task / create_plan / add_recurring_task — deleted on undo. */
  addedTaskIds?: string[];
  /** Plan id added by create_plan — deleted on undo alongside its tasks. */
  addedPlanId?: string;
  /** Task id completed by complete_task — un-completed on undo. */
  completedTaskId?: string;
  /** Prior calendarId per task moved by move_tasks — restored on undo. */
  moves?: { taskId: string; fromCalendarId: string | null }[];
  /** Prior date/time for a task rescheduled by reschedule_task — restored on undo. */
  rescheduled?: { taskId: string; fromDate: string; fromTime: string; fromEndDate?: string | null };
  /** Prior date/time of every task moved together (Today's re-plan, Not today, Fresh start). */
  rescheduledMany?: { taskId: string; fromDate: string; fromTime: string }[];
  /** Everything an apply_changeset did, reversed step by step on undo. */
  batch?: { changeSetId: string; steps: BatchUndoStep[] };
  /** Prior field values of tasks changed in place (Type selector, Dismiss). */
  restoredFields?: { taskId: string; fields: RestoredTaskFields }[];
  /** Prior values of a repeating item edited all at once: tasks that held the same values share a group. */
  restoredGroups?: { ids: string[]; fields: RestoredTaskFields }[];
  /** A project's color before the picker changed it. */
  planColor?: { planId: string; from: string };
};

export interface ActionRecord {
  id: string;
  kind: ActionKind;
  summary: string;
  createdAt: string;
  undoable: boolean;
  undone: boolean;
  snapshot: ActionSnapshot;
}

export interface PendingConfirmation {
  id: string;
  kind: ActionKind;
  message: string;
  createdAt: string;
  payload: Record<string, unknown>;
}


// ─── Chat sessions (console chats) ───────────────────────────────────────────

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  /** The change this assistant message made (action_records.id), so Undo
   *  survives reopening the chat. */
  actionId?: string;
  /** Pipeline V2: the change set this message previewed. */
  changeSetId?: string;
};

/** What a saved assistant message points at (both optional). */
export type ChatMessageRefs = { actionId?: string; changeSetId?: string };

export type ChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  /** Tasks this chat created or changed — gives the chat its task color. */
  taskIds?: string[];
  /** Plan this chat created, when it made one. Takes precedence over taskIds. */
  planId?: string | null;
  /** User-chosen highlight color; overrides the task color in the chat list. */
  color?: string | null;
  /** Pinned chats sit in their own section at the top of the list. */
  pinned?: boolean;
  /** Round 2 chat_scope migration: what the chat is about. Absent before it
   *  runs; lib/chat/scope.ts scopeOfSession infers it then. */
  scope?: "general" | "task" | "project";
  /** The task a task chat is about (scope "task"). */
  taskId?: string | null;
  /** A short summary, refreshed about every 6 messages. */
  summary?: string | null;
};

// ─── Tangents: your current work, and the lines that branch off it ───────────
// Path is a recursive tree rendered as circles and tangents. The goal sits at
// the centre; what you already have sits on the circle around it; each idea
// leaves the circle as a tangent at exactly one point; an idea you keep becomes
// the centre of the next circle. See lib/path-layout.ts for the geometry.

export type AnchorKind = "ec" | "award" | "course" | "project";

/** A branch is suggested until you act on it. */
export type TangentStatus = "suggested" | "accepted" | "done" | "dismissed";

/**
 * One node of the Path tree.
 *
 * The tree alternates by depth, which is what produces the drawing:
 *
 *   depth 0  the goal, at the centre of the first circle
 *   depth 1  work you already have, sitting ON that circle
 *   depth 2  ideas, each at the end of its own tangent off a piece of work
 *   depth 3  work on the circle that grew from an idea you kept
 *   ...and so on, forever.
 *
 * `kind` records which of those a node is so the API can validate a move
 * without walking to the root every time.
 */
export type PathNodeKind = "work" | "idea";

export type PathNode = {
  id: string;
  /** Which Path this node belongs to. Every node has exactly one. */
  pathId: string;
  /** null means it hangs off the goal, at the centre of the root circle. */
  parentId: string | null;
  kind: PathNodeKind;
  title: string;
  /** Work: your role or the result. Idea: the concrete move. */
  detail?: string;
  /** Ideas only: why this angle is worth the hours. */
  rationale?: string;
  /** Ideas only: the shape of the commitment, e.g. "2 hrs/wk for 6 weeks". */
  effort?: string;
  /** Work only. */
  category?: AnchorKind;
  hoursPerWeek?: number;
  years?: number;
  status: TangentStatus;
  /** Whether Tangent proposed it or you wrote it. */
  origin: "tangent" | "you";
  createdAt: string;
};

// Superseded by PathNode above. Retained so a workspace saved before the
// recursive model can be read once and migrated; nothing writes these.
export type LegacyAnchor = {
  id: string;
  title: string;
  kind: AnchorKind;
  detail?: string;
  hoursPerWeek?: number;
  years?: number;
  createdAt: string;
};

export type LegacyTangentIdea = {
  id: string;
  anchorId: string;
  title: string;
  rationale: string;
  effort: string;
  status: TangentStatus;
  origin: "tangent" | "you";
  createdAt: string;
};

/**
 * One Path: a single goal and the tree that grows toward it.
 *
 * Deliberately not college-specific. A Path is anything you can state a target
 * for and make progress against - a college, a job, a chess rating, a
 * certification. The intake below is the coaching-intake shape: where you are,
 * where you want to be, by when, and what you can actually give it. Those four
 * are what let Tangent judge whether a branch is worth your hours, and
 * `standing` is what the first circle gets populated from.
 */
export type PathGoalKind = "college" | "career" | "skill" | "other";

export type Path = {
  id: string;
  /** Short label, the one that rides on the sphere. "Georgia Tech", "2000 USCF". */
  title: string;
  kind: PathGoalKind;
  /** The target, stated so you could tell whether you hit it. */
  target: string;
  /** Where you are now. The honest version. */
  current: string;
  /** When you want it by. Free text, because "Fall 2027" is as real as a date. */
  deadline?: string;
  /** Hours a week you can actually give it, not what you wish. */
  hoursPerWeek?: number;
  /** What is in the way: money, access, location, age, anything. */
  constraints?: string;
  /** What you already have going for it. Seeds the first circle. */
  standing?: string;
  createdAt: string;
  updatedAt: string;
  /** When the student last opened it. Unset until then, or before migration 20261114020000. */
  lastOpenedAt?: string;
};

/** Superseded by Path. Kept so a workspace saved before multi-path can be read
 *  once and migrated into a single Path; nothing writes this. */
export type Goal = {
  /** The college you're aiming at. */
  college: string;
  /** Intended major or focus, when known. */
  focus?: string;
  updatedAt: string;
};
