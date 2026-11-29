"use client";

import { useState, useCallback, useEffect, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { m, useReducedMotion } from "motion/react";
import { useAppState, useUserTimezone } from "@/components/AppStateProvider";
import { wallClockNow } from "@/lib/time";
import AddTaskModal from "@/components/AddTaskModal";
import ActionReceipt from "@/components/ActionReceipt";
import ClarifyCard, { type ClarifyAnswer, type ClarifyQuestion } from "@/components/console/ClarifyCard";
import PreviewCard from "@/components/PreviewCard";
import type { ChangeSet } from "@/lib/pipeline/changeset";
import type { PreviewPayload } from "@/lib/pipeline/draft";
import { PENDING_QUESTION_ID, type PendingQuestion } from "@/lib/pending-question";
import { openTask as openTaskById } from "@/components/TaskDetail";
import { draftTasks, isDraftTask, type DraftStep } from "@/lib/calendar-draft";
import type { ChangeOp } from "@/lib/pipeline/changeset";
import { addedColor, opDates } from "@/lib/preview-week";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import IconButton from "@/components/ui/IconButton";
import SegmentedTabs from "@/components/ui/SegmentedTabs";
import SidePeek from "@/components/ui/SidePeek";
import { handleResourceClick, usableResources } from "@/lib/task-utils";
import { toYMD, formatTime12 } from "@/lib/dates";
import { isCanvasCleared } from "@/lib/canvas-clear";
import { CATEGORY_LABEL, TASK_GROUPS, planSeriesColor, schoolSeries, seriesColor, taskCategory, taskGroup, taskSeries, type TaskGroup } from "@/lib/task-colors";
import { noteParts } from "@/lib/note-parts";
import { canDragTask } from "@/lib/calendar-drag";
import { coversDay, formatDuration, shiftedEndDate } from "@/lib/task-span";
import { useMonthDrag } from "@/components/calendar/useMonthDrag";
import { monthLinesThatFit, splitForCell } from "@/lib/month-fit";
import { isOnboardingSchoolTask } from "@/lib/school-block";
import { baseTitle, useShortTitles } from "@/lib/short-titles";
import "./calendar.css";
import { initialCalendarView, prefsOf } from "@/lib/personalize";
import { announceUndo, openRecentChanges } from "@/lib/undo-events";
import type { Plan, Task } from "@/lib/types";
import { X, Check, ChevronLeft, ChevronRight, Plus, PlusCircle, Repeat, Pencil, History, Trash2 } from "lucide-react";
import WeekView from "@/components/calendar/WeekView";
import StepFollowUp, { type FollowUp } from "@/components/today/StepFollowUp";
import AgendaView from "@/components/calendar/AgendaView";
import TaskTip from "@/components/calendar/TaskTip";
import CalendarRail from "@/components/calendar/CalendarRail";
import TaskTitle from "@/components/ui/TaskTitle";
import Skeleton from "@/components/ui/Skeleton";
import LoadError from "@/components/ui/LoadError";
import Toast, { ToastPortal } from "@/components/ui/Toast";

type CalView = "week" | "month" | "agenda";
const VIEWS: { id: CalView; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "agenda", label: "Agenda" },
];
const VIEW_KEY = "tangent-cal-view";
/** On a phone the week grid shows this many days. */
const PHONE_DAYS = 3;
const AGENDA_DAYS = 21;

function startOfWeek(d: Date, firstDay: number): Date {
  return addDays(d, -((d.getDay() - firstDay + 7) % 7));
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getMonthGrid(year: number, monthIndex: number, firstDay: number): Date[] {
  const first = new Date(year, monthIndex, 1);
  const startPad = (first.getDay() - firstDay + 7) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Date[] = [];
  for (let i = 0; i < startPad; i++) {
    cells.push(new Date(year, monthIndex, -startPad + i + 1));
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

function recurringLabel(task: Task): string {
  const r = task.recurring;
  if (!r?.enabled) return "";
  const { frequency, daysOfWeek } = r;
  if (frequency === "daily") return "Every day";
  if (frequency === "monthly") return "Every month";
  if (frequency === "yearly") return "Every year";
  if (frequency === "weekly") {
    if (!daysOfWeek?.length) return "Weekly";
    if (daysOfWeek.length === 5 && [1, 2, 3, 4, 5].every((d) => daysOfWeek.includes(d))) return "Every weekday";
    if (daysOfWeek.length === 2 && [0, 6].every((d) => daysOfWeek.includes(d))) return "Every weekend";
    if (daysOfWeek.length === 1) return `Every ${DAY_NAMES[daysOfWeek[0]]}`;
    return `Every ${daysOfWeek.map((d) => DAY_NAMES[d]).join(", ")}`;
  }
  return "";
}

type RecurDeleteTarget = { taskId: string; parentId: string; title: string };
type RecurEditTarget = { taskId: string; parentId: string; task: Task };


/** One day-chat message, with the cards a reply can carry (master fix B3). */
type DayChatMessage = {
  role: "user" | "assistant";
  content: string;
  questions?: ClarifyQuestion[];
  pendingQuestion?: PendingQuestion | null;
  /** The ask a card's answers run (its context included). */
  request?: string;
  draft?: { changeSet: ChangeSet; preview: PreviewPayload };
  actionId?: string;
  pendingConfirm?: { id: string; message: string };
};

export default function CalendarPage() {
  const { state, refresh, error: loadError } = useAppState();
  const now = wallClockNow(useUserTimezone());
  const todayYmd = toYMD(now);
  const firstDay = state?.user.weekStart ?? 0;

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [group, setGroup] = useState<TaskGroup | "all">("all");
  const [view, setView] = useState<CalView>("month");
  // A phone gets three days in the time grid instead of seven.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [weekAnchor, setWeekAnchor] = useState(now);
  const weekStart = narrow ? addDays(weekAnchor, 0) : startOfWeek(weekAnchor, firstDay);
  const weekLength = narrow ? PHONE_DAYS : 7;
  const [agendaStart, setAgendaStart] = useState(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  // Clicking one event opens just that event; clicking the date opens the day.
  const [removed, setRemoved] = useState<{ actionId: string; title: string; label?: string } | null>(null);
  /** A dragged block stays where it was dropped while the save is in flight. */
  // A move or resize in flight, shown before the server answers.
  const [moving, setMoving] = useState<{ id: string; date: string; time: string; endDate?: string | null; durationMin?: number | null } | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  /** Master fix Phase 5: Remove on a busy day picks tasks with the B6 chips;
   *  this is the task that was clicked (chosen to start with). */
  const [removePick, setRemovePick] = useState<string | null>(null);
  /** Month cells have room for this many lines, "+N more" included (lib/month-fit.ts). */
  const [perCell, setPerCell] = useState(3);
  const [openNotes, setOpenNotes] = useState<Set<string>>(new Set());
  const [showAddModal, setShowAddModal] = useState(false);
  const [addModalDate, setAddModalDate] = useState(todayYmd);
  const [addModalTime, setAddModalTime] = useState<string | undefined>(undefined);
  const [duplicateToast, setDuplicateToast] = useState(false);
  const [planFilter, setPlanFilter] = useState<string | null>(null);
  const [recurDeleteTarget, setRecurDeleteTarget] = useState<RecurDeleteTarget | null>(null);
  const [recurEditTarget, setRecurEditTarget] = useState<RecurEditTarget | null>(null);
  const [recurDeleting, setRecurDeleting] = useState(false);
  const [dayChatMessages, setDayChatMessages] = useState<DayChatMessage[]>([]);
  const [dayChatInput, setDayChatInput] = useState("");
  const [dayChatBusy, setDayChatBusy] = useState(false);

  const plans: Plan[] = useMemo(() => state?.plans ?? [], [state?.plans]);

  // Round 5A 4.1: a plan drafted in the rail shows here before it's
  // confirmed: its steps in colour, everything else grey. Draft steps can't
  // be opened or dragged; Confirm / Edit / Discard stay in the rail.
  const [railOps, setRailOps] = useState<ChangeOp[] | null>(null);
  const draftSteps: DraftStep[] = useMemo(() => (railOps ? draftTasks(railOps, { datesOf: opDates, colorOf: (op) => addedColor(op, plans) }) : []), [railOps, plans]);
  const openTask = useCallback((id: string) => {
    if (!isDraftTask({ id })) openTaskById(id);
  }, []);

  const getPlan = useCallback((planId: string | null | undefined): Plan | null => {
    if (!planId) return null;
    return plans.find((p) => p.id === planId) ?? null;
  }, [plans]);

  const getTaskCategoryColor = useCallback(
    // Handled Canvas work (lib/canvas-clear) stays to look back on, in grey.
    (t: Task): string => {
      if (isDraftTask(t)) return (t as DraftStep).draftColor;
      if (railOps || isCanvasCleared(t, todayYmd)) return seriesColor("neutral");
      return seriesColor(taskSeries(t, plans));
    },
    [todayYmd, plans, railOps]
  );

  const tasksForDay = useCallback((ymd: string): Task[] => {
    // The onboarding School block stores the student's school hours for the
    // scheduler; it is not something to do, so it is never drawn.
    let tasks = (state?.tasks ?? []).filter((t) => !isOnboardingSchoolTask(t));
    if (group !== "all") tasks = tasks.filter((t) => taskGroup(t) === group);
    if (planFilter) tasks = tasks.filter((t) => t.planId === planFilter);
    if (moving) {
      tasks = tasks.map((t) =>
        t.id === moving.id
          ? {
              ...t,
              date: moving.date,
              time: moving.time,
              endDate: moving.endDate !== undefined ? moving.endDate : shiftedEndDate(t, moving.date),
              ...(moving.durationMin !== undefined ? { durationMin: moving.durationMin } : {}),
            }
          : t
      );
    }
    // Round 5A 4.3: a range task shows on every day it covers.
    return [...tasks.filter((t) => coversDay(t, ymd)), ...draftSteps.filter((t) => t.date === ymd)];
  }, [state, group, planFilter, moving, draftSteps]);

  // Same record as any reschedule, so the Undo toast and Recent changes revert it.
  const moveTask = useCallback(async (t: Task, date: string, time: string) => {
    if (isDraftTask(t)) return;
    setMoveError(null);
    setMoving({ id: t.id, date, time });
    try {
      const res = await fetch("/api/reschedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: t.id, suggestedDate: date, suggestedTime: time }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; actionId?: string };
      if (!res.ok || !data.ok) throw new Error("move failed");
      await refresh();
      if (data.actionId) {
        const day = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });
        announceUndo({ actionId: data.actionId, label: `Moved “${t.title}” to ${day} ${formatTime12(time)}` });
      }
    } catch {
      setMoveError(`Couldn't move “${t.title}”. It's back where it was.`);
    } finally {
      setMoving(null);
    }
  }, [refresh]);

  // Round 5A 4.3: the week grid's bottom-edge handle. Undo puts the old length
  // and end date back.
  const resizeTask = useCallback(async (t: Task, span: { durationMin: number; endDate: string | null }) => {
    if (isDraftTask(t)) return;
    setMoveError(null);
    setMoving({ id: t.id, date: t.date, time: t.time, endDate: span.endDate, durationMin: span.durationMin });
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resize_task", id: t.id, durationMin: span.durationMin, rangeEnd: span.endDate }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; saved?: boolean; actionId?: string | null; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "resize failed");
      await refresh();
      if (data.saved === false) {
        setMoveError("Task lengths and multi-day tasks need a database update first (docs/MANUAL-STEPS.md).");
      } else if (data.actionId) {
        const until = span.endDate ? `, until ${new Date(`${span.endDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}` : "";
        announceUndo({ actionId: data.actionId, label: `“${t.title}” now takes ${formatDuration(span.durationMin)}${until}` });
      }
    } catch {
      setMoveError(`Couldn't change “${t.title}”. It's back how it was.`);
    } finally {
      setMoving(null);
    }
  }, [refresh]);

  // Round 4 Phase 4.1: drag a task to another day in the month grid. Same
  // reschedule (and Undo) as the week grid; it keeps its time.
  const monthDrag = useMonthDrag((t, ymd) => void moveTask(t, ymd, t.time));

  /** Round 4 Phase 4.3: the day panel groups by project, then by kind; what
   *  used to be "Other" is "Personal". */
  const dayGroups = (tasks: Task[]) => {
    const groups: { key: string; label: string; color: string; tasks: Task[] }[] = [];
    for (const t of tasks) {
      const plan = getPlan(t.planId);
      const category = taskCategory(t);
      const key = plan ? `plan:${plan.id}` : t.pathOrigin ? `path:${t.pathOrigin.pathId}` : category;
      let g = groups.find((x) => x.key === key);
      if (!g) {
        const label = plan ? plan.title : t.pathOrigin ? t.pathOrigin.pathTitle : category === "other" ? "Personal" : CATEGORY_LABEL[category];
        g = { key, label, color: getTaskCategoryColor(t), tasks: [] };
        groups.push(g);
      }
      g.tasks.push(t);
    }
    return groups;
  };

  const wholeDayTasks = selectedDay
    ? tasksForDay(selectedDay).slice().sort((a, b) => a.time.localeCompare(b.time))
    : [];
  const selectedDayTasks = wholeDayTasks;

  // Remember the chosen view; first visit gets the week grid on wide screens
  // and the agenda list on phones, where seven columns can't breathe. A
  // student who asked to see "This week" first gets the week grid until they
  // pick a view themselves (lib/personalize.ts initialCalendarView).
  const profileLoaded = state !== null;
  const dayView = state?.user.dayView ?? null;
  useEffect(() => {
    if (!profileLoaded) return;
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(VIEW_KEY); } catch { /* storage blocked */ }
    const savedView = saved === "week" || saved === "month" || saved === "agenda" ? saved : null;
    const narrow = window.matchMedia("(max-width: 720px)").matches;
    setView(initialCalendarView(prefsOf({ dayView }), savedView, narrow));
  }, [profileLoaded, dayView]);

  const chooseView = (next: CalView) => {
    setView(next);
    try { window.localStorage.setItem(VIEW_KEY, next); } catch { /* storage blocked */ }
  };

  // Reset the day-chat thread whenever a different day is opened
  useEffect(() => {
    setDayChatMessages([]);
    setDayChatInput("");
    setRemovePick(null);
  }, [selectedDay]);

  // Review 2026-11-28: as many lines per month cell as a row really has room
  // for, measured from the grid (5- or 6-week months, any window). The old
  // guess (window height / 6, one 22px line per task, never fewer than 4 on
  // desktop) let two-line chips spill into the next week. The cells clip
  // (calendar.css "month-fit"), so the rows never grow with their contents.
  const [monthGridEl, setMonthGridEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!monthGridEl) return;
    const fit = () => {
      const weeks = Math.max(1, Math.round(monthGridEl.children.length / 7));
      setPerCell(monthLinesThatFit(monthGridEl.clientHeight / weeks));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(monthGridEl);
    return () => ro.disconnect();
  }, [monthGridEl]);

  // Master fix B3: the day chat shows Tangent's questions and previews as the
  // same cards as the AI page, and answers them the same way (app/(app)/ai).
  // `followUp`: a card's answers; `request` is the ask they answer.
  const sendDayChat = useCallback(async (followUp?: { shown: string; request?: string; answers?: ClarifyAnswer[]; tapped?: boolean }) => {
    const text = (followUp?.shown ?? dayChatInput).trim();
    if (!text || !selectedDay || dayChatBusy) return;
    setDayChatBusy(true);
    if (!followUp) setDayChatInput("");

    const dateLabel = new Date(selectedDay + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const taskSummary = selectedDayTasks.length
      ? selectedDayTasks.map((t) => `- ${t.time} ${t.title}${t.completed ? " (done)" : ""}${t.notes ? `: ${t.notes}` : ""}`).join("\n")
      : "No tasks scheduled.";
    const contextualMessage = `Context: the user is looking at ${dateLabel}. Tasks for that day:\n${taskSummary}\n\nQuestion: ${text}`;

    // A question Tangent is waiting on (the last reply's, until it expires).
    const last = dayChatMessages[dayChatMessages.length - 1];
    const waiting = last?.pendingQuestion && Date.parse(last.pendingQuestion.expiresAt) > Date.now() ? last.pendingQuestion : null;
    const asked = waiting ? text : followUp?.request ?? contextualMessage;
    const history = dayChatMessages.map((m) => ({ role: m.role, content: m.content }));
    // Answered or dropped either way: only the newest reply's card stays live.
    setDayChatMessages([...dayChatMessages.map((m) => (m.questions ? { ...m, questions: undefined, pendingQuestion: null } : m)), { role: "user", content: text }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...history, { role: "user", content: asked }],
          mode: "calendar",
          clarify: !followUp?.request,
          pendingQuestion: waiting ?? undefined,
          answers: followUp?.answers ?? (followUp?.tapped && waiting ? [{ id: PENDING_QUESTION_ID, question: "", answer: text }] : undefined),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        action?: string | null;
        actionId?: string;
        questions?: ClarifyQuestion[];
        pendingQuestion?: PendingQuestion | null;
        changeSet?: ChangeSet;
        preview?: PreviewPayload;
        pending?: { id: string; message: string };
      };
      const reply = data.ok ? data.message || data.pending?.message || "Done." : (data.error || "Something went wrong.");
      const draft = data.action === "preview" && data.changeSet && data.preview ? { changeSet: data.changeSet, preview: data.preview } : undefined;
      setDayChatMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: reply,
          questions: data.questions?.length ? data.questions : undefined,
          pendingQuestion: data.pendingQuestion ?? null,
          request: data.questions?.length ? asked : undefined,
          draft,
          actionId: data.actionId,
          pendingConfirm: data.action === "confirm_required" && data.pending ? data.pending : undefined,
        },
      ]);
      if (data.actionId) await refresh();
    } catch {
      setDayChatMessages((m) => [...m, { role: "assistant", content: "Something went wrong reaching the assistant." }]);
    } finally {
      setDayChatBusy(false);
    }
  }, [dayChatInput, dayChatBusy, selectedDay, dayChatMessages, selectedDayTasks, refresh]);

  /** A card's answers: a "Which one?" tap is the next message; a plan's
   *  questions run the original ask with them (or "Just do it"). */
  const answerDayChat = useCallback(
    (index: number, answers: ClarifyAnswer[] | null) => {
      const m = dayChatMessages[index];
      if (!m) return;
      if (m.pendingQuestion) return void sendDayChat({ shown: answers?.[0]?.answer ?? "Cancel", tapped: true });
      const shown = answers && answers.length > 0 ? answers.map((a) => a.answer).join(" · ") : "Just do it";
      void sendDayChat({ shown, request: m.request, answers: answers ?? undefined });
    },
    [dayChatMessages, sendDayChat]
  );

  /** The older Confirm/Cancel (flag off, or a very large delete). */
  const confirmDayChat = useCallback(
    async (index: number, id: string, confirm: boolean) => {
      setDayChatMessages((ms) => ms.map((m, i) => (i === index ? { ...m, pendingConfirm: undefined } : m)));
      try {
        const res = await fetch("/api/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, confirm }),
        });
        const data = (await res.json()) as { ok?: boolean; response?: string; error?: string; actionId?: string };
        const reply = !res.ok || !data.ok ? data.error || "Something went wrong." : data.response || (confirm ? "Done." : "Cancelled.");
        setDayChatMessages((ms) => [...ms, { role: "assistant", content: reply, actionId: data.actionId }]);
        if (data.actionId) await refresh();
      } catch {
        setDayChatMessages((ms) => [...ms, { role: "assistant", content: "Something went wrong reaching the assistant." }]);
      }
    },
    [refresh]
  );

  const cells = getMonthGrid(year, month, firstDay);

  // Which way the last month change went, so the new month slides in from
  // the side you are travelling toward.
  const [monthDir, setMonthDir] = useState(0);
  const reduced = useReducedMotion() ?? false;
  const goToday = () => {
    const here = year * 12 + month; const there = now.getFullYear() * 12 + now.getMonth();
    setMonthDir(Math.sign(there - here)); setYear(now.getFullYear()); setMonth(now.getMonth());
    setWeekAnchor(now);
    setAgendaStart(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  };
  const step = (dir: -1 | 1) => {
    if (view === "month") { if (dir < 0) prevMonth(); else nextMonth(); return; }
    setMonthDir(dir);
    if (view === "week") setWeekAnchor((w) => addDays(w, dir * weekLength));
    else setAgendaStart((a) => addDays(a, dir * AGENDA_DAYS));
  };
  const prevMonth = () => { setMonthDir(-1); if (month === 0) { setYear((y) => y - 1); setMonth(11); } else setMonth((mo) => mo - 1); };
  const nextMonth = () => { setMonthDir(1); if (month === 11) { setYear((y) => y + 1); setMonth(0); } else setMonth((mo) => mo + 1); };

  // Overnight 2 (Jordan sim): Done on Calendar asks how it went, like Home.
  const [followUp, setFollowUp] = useState<FollowUp | null>(null);
  const toggleTask = async (id: string) => {
    const task = state?.tasks.find((t) => t.id === id);
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_task", id }),
    });
    if (res.ok && task && !task.completed) setFollowUp({ kind: "check_in", task });
    await refresh();
  };

  // Master fix Phase 5: on a day with other tasks, Remove asks which ones with
  // the same multi-select chips as the chat (B6), the clicked one chosen.
  const handleDeleteTask = (t: Task) => {
    if (selectedDay && selectedDayTasks.length > 1) setRemovePick(t.id);
    else removeTask(t);
  };

  /** The tasks the Remove chips name, by label ("All of these" is every one). */
  const removeLabels = (tasks: Task[]) => {
    const seen = new Map<string, number>();
    return tasks.map((t) => {
      const base = t.time && t.time !== "23:59" ? `${t.title} · ${formatTime12(t.time)}` : t.title;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      return { task: t, label: n > 1 ? `${base} (${n})` : base };
    });
  };

  const removePicked = async (answers: ClarifyAnswer[] | null) => {
    setRemovePick(null);
    const answer = answers?.[0]?.answer ?? "";
    if (!answer) return;
    const labelled = removeLabels(selectedDayTasks);
    const picked = answer === "All of these"
      ? labelled.map((l) => l.task)
      : labelled.filter((l) => `, ${answer}, `.includes(`, ${l.label}, `)).map((l) => l.task);
    if (picked.length === 0) return;
    if (picked.length === 1) return removeTask(picked[0]);
    // One change, one Undo: a recurring task loses just this day's occurrence.
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_tasks", ids: picked.map((t) => t.id) }),
    });
    const data = (await res.json().catch(() => ({}))) as { actionId?: string };
    if (data.actionId) setRemoved({ actionId: data.actionId, title: picked[0].title, label: `Removed ${picked.length} tasks` });
    await refresh();
  };

  const removeTask = (t: Task) => {
    if (t.recurring?.enabled && t.recurring.parentId) {
      setRecurDeleteTarget({ taskId: t.id, parentId: t.recurring.parentId, title: t.title });
    } else {
      void (async () => {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete_task", id: t.id }),
        });
        const data = (await res.json().catch(() => ({}))) as { actionId?: string };
        if (data.actionId) setRemoved({ actionId: data.actionId, title: t.title });
        await refresh();
      })();
    }
  };

  const confirmRecurDelete = async (deleteAll: boolean) => {
    if (!recurDeleteTarget) return;
    setRecurDeleting(true);
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_recurring", id: recurDeleteTarget.taskId, deleteAll }),
    });
    setRecurDeleting(false);
    setRecurDeleteTarget(null);
    await refresh();
  };

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSelectedDay(null); setRemoved(null); setShowAddModal(false); setRecurDeleteTarget(null); setRecurEditTarget(null);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const openTaskDate = useCallback((ymd: string) => {
    const d = new Date(`${ymd}T00:00:00`);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setWeekAnchor(d);
    setSelectedDay(ymd);
  }, []);

  // Cross-page "Open" navigation (e.g. the Today page's focus card or an insight
  // link) lands here with ?date=YYYY-MM-DD, optionally &add=1[&time=HH:MM] to
  // jump straight into adding a task on that date.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dateParam = params.get("date");
    if (dateParam) {
      openTaskDate(dateParam);
      if (params.get("add") === "1") {
        setAddModalDate(dateParam);
        setAddModalTime(params.get("time") ?? undefined);
        setShowAddModal(true);
        // As "Add task for this day" does: the day panel's scrim would cover the form (B15).
        setSelectedDay(null);
      }
      window.history.replaceState(null, "", "/calendar");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const weekDays = Array.from({ length: weekLength }, (_, i) => addDays(weekStart, i));
  const agendaDays = Array.from({ length: AGENDA_DAYS }, (_, i) => addDays(agendaStart, i));

  // Concise labels for what's on screen (lib/short-titles.ts): narrow cells
  // get "French PBA: relationships", the day panel keeps the full title.
  const visibleYmds = new Set((view === "week" ? weekDays : cells).map((d) => toYMD(d)));
  const onScreen = (state?.tasks ?? []).filter((t) => visibleYmds.has(t.date));
  const shortLabels = useShortTitles(onScreen);
  const labelFor = (t: Task) => shortLabels[t.id] ?? baseTitle(t);
  // The heading follows the view: the month, or the span a week/agenda covers.
  const headingDate = view === "month" ? new Date(year, month, 1) : view === "week" ? weekStart : agendaStart;
  const headingMonth = headingDate.toLocaleString(undefined, { month: "long" });
  const headingYear = String(headingDate.getFullYear());
  const spanEnd = view === "week" ? weekDays[weekDays.length - 1] : agendaDays[agendaDays.length - 1];
  const headingSpan = view === "month"
    ? null
    : `${headingDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${spanEnd.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  const unitLabel = view === "month" ? "month" : view === "week" ? (narrow ? "three days" : "week") : "three weeks";
  // The time grid opens at the start of the school day, or 7 AM.
  const schoolStart = Number.parseInt(state?.user.schoolHours?.start ?? "", 10);
  const startHour = Number.isFinite(schoolStart) ? Math.min(20, Math.max(0, schoolStart)) : 7;
  const viewPanel = { id: "calendar-view-panel", role: "tabpanel", "aria-labelledby": `cal-view-tab-${view}` } as const;
  const openAddAt = (ymd: string, time?: string) => { setAddModalDate(ymd); setAddModalTime(time); setShowAddModal(true); };
  const activePlan = planFilter ? getPlan(planFilter) : null;
  const legendDot = (color: string, key?: string) => <span key={key} className="cal-legend-dot" style={{ background: color }} aria-hidden="true" />;
  const projectDots = plans.filter((p) => !p.kind).slice(0, 3);
  const legendDots: Partial<Record<TaskGroup | "all", ReactNode>> = {
    school: legendDot(seriesColor(schoolSeries(plans))),
    projects: projectDots.length ? <span className="cal-legend-stack" aria-hidden="true">{projectDots.map((p) => legendDot(planSeriesColor(p), p.id))}</span> : undefined,
    short: legendDot(seriesColor("personal")),
  };

  return (
    <>
      <TaskTip tasks={state?.tasks ?? []} plans={plans} colorFor={getTaskCategoryColor} />
      <div className="calendar-layout">
      <div className="calendar-page">
        <header className="cal-bar">
          <h1 className="cal-title">
            <span className="cal-title-month">{headingMonth}</span> <span className="cal-title-year">{headingYear}</span>
            {headingSpan && <span className="cal-title-span">{headingSpan}</span>}
          </h1>
          <div className="cal-bar-nav" role="group" aria-label="Move through the calendar">
            <Button variant="secondary" size="sm" onClick={goToday}>
              Today
            </Button>
            <IconButton label={`Previous ${unitLabel}`} icon={<ChevronLeft size={18} strokeWidth={1.75} />} onClick={() => step(-1)} />
            <IconButton label={`Next ${unitLabel}`} icon={<ChevronRight size={18} strokeWidth={1.75} />} onClick={() => step(1)} />
          </div>
          <div className="cal-bar-views">
            <SegmentedTabs
              label="Calendar view"
              idPrefix="cal-view"
              value={view}
              onChange={chooseView}
              options={VIEWS.map((v) => ({ value: v.id, label: v.id === "week" && narrow ? "3 days" : v.label, controls: "calendar-view-panel" }))}
              className="cal-bar-tabs"
            />
            <Button variant="quiet" size="sm" className="cal-recent" onClick={openRecentChanges} icon={<History size={16} strokeWidth={1.75} aria-hidden="true" />}>
              {/* On a phone the views need the room: "Changes", same name for screen readers. */}
              <span className="cal-recent-long">Recent changes</span>
              <span className="cal-recent-short" aria-hidden="true">Changes</span>
            </Button>
          </div>
          {/* The filter chips are also the colour key: the same colours as the blocks (overnight 2, Phase 5). */}
          <div className="cal-bar-filters" role="group" aria-label="Show">
            {[{ id: "all" as const, label: "All" }, ...TASK_GROUPS].map((g) => (
              <Chip key={g.id} variant="filter" selected={group === g.id} onClick={() => setGroup(g.id)} icon={legendDots[g.id]}>
                {g.label}
              </Chip>
            ))}
          </div>
        </header>

      {!state && (loadError ? <LoadError onRetry={() => void refresh()} /> : <Skeleton rows={4} label="Loading your calendar" />)}
      {state && view !== "agenda" && onScreen.length === 0 && (
        <p className="cal-empty-line">
          Nothing on the calendar {view === "week" ? "this week" : "this month"}.
          <button type="button" className="cal-empty-action" onClick={() => openAddAt(todayYmd)}>Add something</button>
        </p>
      )}

      {activePlan && (
        <div className="plan-filter-banner" style={{ borderLeft: `3px solid ${planSeriesColor(activePlan)}` }}>
          <span>Filtering by project: <strong>{activePlan.title}</strong></span>
          <Button variant="quiet" size="sm" onClick={() => setPlanFilter(null)} icon={<X size={14} aria-hidden="true" />}>Clear filter</Button>
        </div>
      )}

      {view === "week" && (
        <m.section
          key={`wk-${toYMD(weekStart)}-${weekLength}`}
          className="calendar-week-shell"
          {...viewPanel}
          initial={reduced || monthDir === 0 ? false : { opacity: 0, x: monthDir * 28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: "spring", visualDuration: 0.38, bounce: 0.08 }}
        >
          <WeekView
            days={weekDays}
            todayYmd={todayYmd}
            tasksForDay={tasksForDay}
            onOpenTask={(_ymd, id) => openTask(id)}
            labelFor={labelFor}
            colorFor={getTaskCategoryColor}
            onOpenDay={setSelectedDay}
            onAddAt={(ymd, time) => openAddAt(ymd, time)}
            onMoveTask={(t, ymd, time) => void moveTask(t, ymd, time)}
            onResizeTask={(t, span) => void resizeTask(t, span)}
            toYMD={toYMD}
            startHour={startHour}
          />
          {moveError && <p className="calendar-move-error" role="alert">{moveError}</p>}
        </m.section>
      )}

      {view === "agenda" && (
        <section className="calendar-agenda-shell" key={`ag-${toYMD(agendaStart)}`} {...viewPanel}>
          <AgendaView
            onOpenTask={(_ymd, id) => openTask(id)}
            days={agendaDays}
            todayYmd={todayYmd}
            tasksForDay={tasksForDay}
            colorFor={getTaskCategoryColor}
            onOpenDay={setSelectedDay}
            onToggle={(id) => void toggleTask(id)}
            onAdd={(ymd) => openAddAt(ymd)}
            toYMD={toYMD}
          />
        </section>
      )}

      {view === "month" && (
      <section className="calendar-grid-shell" {...viewPanel}>
          <div className="cal-weekday-row" aria-hidden="true">
            {[...WEEKDAY_LABELS.slice(firstDay), ...WEEKDAY_LABELS.slice(0, firstDay)].map((d) => (
              <div key={d} className="cal-weekday-label">
                {d}
              </div>
            ))}
          </div>
          <m.div
            key={`${year}-${month}`}
            ref={setMonthGridEl}
            className="cal-month-grid"
            initial={reduced || monthDir === 0 ? false : { opacity: 0, x: monthDir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", visualDuration: 0.38, bounce: 0.08 }}
          >
            {cells.map((d, idx) => {
              const inMonth = d.getMonth() === month;
              const ymd = toYMD(d);
              const dayTasks = tasksForDay(ymd);
              const isToday = ymd === todayYmd;
              const isSelected = ymd === selectedDay;
              // The day's own tasks, in time order, shown as chips: the grid
              // answers "what's on" without opening every day.
              const ordered = [...dayTasks].sort((a, b) => (a.time || "").localeCompare(b.time || ""));
              // As many as the cell fits (measured above); the rest is
              // "+N more", which opens the day.
              const { shown, more } = splitForCell(ordered, perCell);
              let className = "cal-cell";
              if (!inMonth) className += " is-outside";
              if (isToday) className += " is-today";
              if (isSelected) className += " is-selected";
              if (ymd < todayYmd) className += " is-past";
              // How full the day is (open work, about five things is a full
              // day): the same iris shade as the week on Today. Past days aren't shaded.
              const openCount = dayTasks.filter((t) => !t.completed).length;
              const load = inMonth && ymd >= todayYmd && openCount > 0 ? Math.min(1, Math.max(0.2, openCount / 5)) : 0;
              return (
                <div
                  key={`${ymd}-${idx}`}
                  className={`${className}${monthDrag.drag?.overYmd === ymd ? " is-drop-target" : ""}`}
                  style={{ "--load": load.toFixed(2) } as React.CSSProperties}
                  data-ymd={ymd}
                >
                  <button
                    type="button"
                    className="cal-day"
                    onClick={() => {
                      if (monthDrag.tookClick()) return;
                      setSelectedDay(ymd === selectedDay ? null : ymd);
                    }}
                    aria-label={`${d.toDateString()}${dayTasks.length ? `, ${dayTasks.length} tasks` : ""}`}
                  >
                    <span className="d">{d.getDate()}</span>
                    {/* Review 2026-11-28: days from the next or last month show
                        their tasks too (quieter, calendar.css), so the last
                        week of a month doesn't look empty when it isn't. */}
                    {shown.length > 0 && (
                      <span className="cal-events">
                        {shown.map((t) => {
                          // Canvas items and 11:59 PM are due dates, not times
                          // anything happens: a ring, no clock.
                          const deadline = t.source === "canvas" || t.time === "23:59";
                          return (
                            <span
                              key={t.id}
                              className={`cal-event${t.completed ? " is-done" : ""}${isCanvasCleared(t, todayYmd) ? " is-cleared" : ""}${deadline ? " is-deadline" : ""}${canDragTask(t) ? " is-movable" : ""}${monthDrag.drag?.taskId === t.id ? " is-held" : ""}`}
                              style={{ "--chip": getTaskCategoryColor(t) } as React.CSSProperties}
                              data-task-tip={monthDrag.drag ? undefined : t.id}
                              {...monthDrag.dragProps(t)}
                              onClick={(e) => {
                                // The event opens in the middle, like Google
                                // Calendar; the date opens the day.
                                e.stopPropagation();
                                if (monthDrag.tookClick()) return;
                                openTask(t.id);
                              }}
                            >
                              <span className="cal-event-title">{labelFor(t)}</span>
                            </span>
                          );
                        })}
                        {more > 0 && (
                          <span
                            className="cal-event-more"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDay(ymd);
                            }}
                          >
                            +{more} more
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                  {inMonth && (
                    <button
                      type="button"
                      className="cal-day-add"
                      aria-label={`Add a task on ${d.toDateString()}`}
                      title="Add a task"
                      onClick={() => {
                        setAddModalDate(ymd);
                        setAddModalTime(undefined);
                        setShowAddModal(true);
                      }}
                    >
                      <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </m.div>
          {moveError && <p className="calendar-move-error" role="alert">{moveError}</p>}
        </section>
      )}
      {monthDrag.drag && (() => {
        const held = (state?.tasks ?? []).find((t) => t.id === monthDrag.drag!.taskId);
        if (!held) return null;
        return (
          <div
            className="cal-drag-ghost"
            aria-hidden="true"
            style={{ left: monthDrag.drag.x, top: monthDrag.drag.y, "--chip": getTaskCategoryColor(held) } as React.CSSProperties}
          >
            {labelFor(held)}
          </div>
        );
      })()}
      </div>
      <CalendarRail tasks={state?.tasks ?? []} today={todayYmd} onDraftOps={setRailOps} />
      </div>

      <SidePeek open={!!selectedDay} titleId="calendar-day-title" className="calendar-day-sheet" onClose={() => { setSelectedDay(null); setRemoved(null); }}>
        {selectedDay && (
          <div className="calendar-peek-content">
            <div className="calendar-modal-header">
              <span className="calendar-peek-kicker">Selected day</span>
              <h3 id="calendar-day-title" className="calendar-modal-date">
                {new Date(selectedDay + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
              </h3>
              {/* The count only. An empty day is announced once, by the
                  empty state below — it used to say "No tasks for this day."
                  here and "Nothing scheduled yet." directly underneath. */}
              {selectedDayTasks.length > 0 && (
                <p className="calendar-modal-subhead">
                  {selectedDayTasks.length} task{selectedDayTasks.length !== 1 ? "s" : ""}
                </p>
              )}
              {removed && (
                <div className="calendar-removed">
                  <ActionReceipt
                    actionId={removed.actionId}
                    label={removed.label ?? `Removed “${removed.title}”`}
                    onUndone={() => {
                      setRemoved(null);
                      void refresh();
                    }}
                  />
                </div>
              )}
            </div>

            {selectedDayTasks.length === 0 ? (
              <p className="calendar-modal-empty">Nothing scheduled yet.</p>
            ) : (
              <div>
                {dayGroups(selectedDayTasks).map((g) => (
                <div key={g.key} className="day-panel-kind-group">
                  <div className="day-panel-kind-header">
                    <span className="day-panel-kind-pill" style={{ background: g.color }} />
                    <span className="day-panel-kind-label">{g.label}</span>
                  </div>
                  {g.tasks.map((t) => {
                  const plan = getPlan(t.planId);
                  const parts = t.notes ? noteParts(t.notes, true) : null;
                  const freq = recurringLabel(t);
                  const categoryColor = getTaskCategoryColor(t);
                  return (
                    <div key={t.id} className={`calendar-modal-task${t.completed ? " calendar-modal-task--done" : ""}`} style={{ borderLeftColor: categoryColor, "--chip": categoryColor } as React.CSSProperties}>
                      <div className="calendar-modal-task-top">
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", minWidth: 0 }}>
                          <button
                            type="button"
                            className="ui-task-check"
                            aria-pressed={t.completed}
                            aria-label={t.completed ? `Not done: ${t.title}` : `Done: ${t.title}`}
                            onClick={() => void toggleTask(t.id)}
                          >
                            {t.completed && <Check size={12} strokeWidth={2.8} aria-hidden="true" />}
                          </button>
                          <span className={`calendar-modal-task-title${t.completed ? " done" : ""}`} data-task-tip={t.id}><TaskTitle task={t} /></span>
                          {t.recurring?.enabled && (
                            <span className="recurring-badge" title={freq || "Recurring"}><Repeat size={12} strokeWidth={1.75} /></span>
                          )}
                        </div>
                        <span className="calendar-modal-task-time">{formatTime12(t.time)}</span>
                      </div>
                      {freq && <div className="recurring-freq-label">{freq}</div>}
                      {plan && g.key !== `plan:${plan.id}` && (
                        <button
                          className="plan-tag"
                          style={{
                            background: `color-mix(in srgb, ${planSeriesColor(plan)} 14%, transparent)`,
                            color: "var(--text)",
                            borderColor: `color-mix(in srgb, ${planSeriesColor(plan)} 44%, transparent)`,
                          }}
                          onClick={() => { setPlanFilter(t.planId ?? null); setSelectedDay(null); }}
                          title={`Filter by project: ${plan.title}`}
                        >
                          {plan.title}
                        </button>
                      )}
                      {t.pathOrigin && (
                        <Link
                          href={`/tangents/${t.pathOrigin.pathId}`}
                          className="path-origin-link"
                          title={t.pathOrigin.nodeTitle}
                        >
                          From your {t.pathOrigin.pathTitle} Tangent
                        </Link>
                      )}
                      {t.notes && (
                        <div className="calendar-modal-task-desc">
                          {/* Round 4 Phase 4.3: "GOAL: … TIME: …" reads as labelled parts, never raw. */}
                          {parts ? (
                            <dl className={`calendar-task-parts${openNotes.has(t.id) ? " is-open" : ""}`}>
                              {parts.map((part) => (
                                <div key={part.label} className="calendar-task-part">
                                  <dt>{part.label}</dt>
                                  <dd>{part.text}</dd>
                                </div>
                              ))}
                            </dl>
                          ) : (
                            <p className={`calendar-task-notes${openNotes.has(t.id) ? " is-open" : ""}`}>{t.notes}</p>
                          )}
                          {(parts ? parts.length > 1 || t.notes.length > 140 : t.notes.length > 140) && (
                            <Button
                              variant="quiet"
                              size="sm"
                              className="calendar-task-more"
                              aria-expanded={openNotes.has(t.id)}
                              onClick={() =>
                                setOpenNotes((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(t.id)) next.delete(t.id);
                                  else next.add(t.id);
                                  return next;
                                })
                              }
                            >
                              {openNotes.has(t.id) ? "Show less" : "Show more"}
                            </Button>
                          )}
                          {usableResources(t.resources).length > 0 && (
                            <div className="resource-links-section">
                              {usableResources(t.resources).map((r, i) => (
                                <button key={`${r.url}-${i}`} type="button" onClick={() => handleResourceClick(r, t)} className="resource-link">
                                  {r.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      <div className="calendar-task-actions">
                        {t.recurring?.enabled ? (
                          <button
                            onClick={() => setRecurEditTarget({ taskId: t.id, parentId: t.recurring!.parentId!, task: t })}
                            style={{ background: "none", border: "none", color: "var(--muted)", cursor: "pointer", fontSize: "0.8rem", padding: "0 0.2rem", lineHeight: 1, flexShrink: 0 }}
                            aria-label={`Edit ${t.title}`}
                            title="Edit recurring"
                          >
                            <Pencil size={14} strokeWidth={1.75} />
                          </button>
                        ) : null}
                        {/* Round 4 Phase 4.1: the keyboard way to move a task to another day. */}
                        {canDragTask(t) && (
                          <form
                            className="calendar-task-move"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const to = new FormData(e.currentTarget).get("date");
                              if (typeof to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(to) && to !== t.date) {
                                void moveTask(t, to, t.time);
                                setSelectedDay(to);
                              }
                            }}
                          >
                            <label>
                              <span>Move to</span>
                              <input type="date" name="date" defaultValue={t.date} aria-label={`Move ${t.title} to`} />
                            </label>
                            <Button type="submit" variant="ghost" size="sm">Move</Button>
                          </form>
                        )}
                        {/* Quiet: removing comes with Undo, so it needs no warning colour. */}
                        <Button
                          variant="quiet"
                          size="sm"
                          className="calendar-task-remove"
                          icon={<Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />}
                          onClick={() => handleDeleteTask(t)}
                          aria-label={`Remove ${t.title}`}
                          aria-expanded={removePick === t.id}
                        >
                          Remove
                        </Button>
                      </div>
                      {removePick === t.id && (
                        <div className="calendar-remove-pick">
                          <ClarifyCard
                            key={t.id}
                            questions={[
                              {
                                id: "remove",
                                question: "Remove which tasks?",
                                options: [...removeLabels(selectedDayTasks).map((l) => l.label), "All of these"],
                                multi: true,
                                submitLabel: "Delete selected",
                              },
                            ]}
                            initial={{ remove: removeLabels(selectedDayTasks).filter((l) => l.task.id === t.id).map((l) => l.label) }}
                            other={false}
                            skipLabel="Cancel"
                            onSubmit={(answers) => void removePicked(answers)}
                          />
                        </div>
                      )}
                    </div>
                  );
                  })}
                </div>
                ))}
              </div>
            )}

            <Button
              variant="primary"
              className="calendar-peek-add"
              onClick={() => {
                setAddModalDate(selectedDay);
                setAddModalTime(undefined);
                setShowAddModal(true);
                setSelectedDay(null);
              }}
            >
              <PlusCircle size={16} strokeWidth={1.75} /> Add task for this day
            </Button>

            <details className="calendar-modal-chat">
              <summary>Ask about this day</summary>
              {dayChatMessages.length > 0 && (
                <div className="calendar-modal-chat-log">
                  {dayChatMessages.map((m, i) => (
                    <div key={i} className={`chat-row ${m.role === "user" ? "user-row" : "assistant-row"}`}>
                      {!(m.draft && m.content.trim() === m.draft.changeSet.summary.trim()) && (
                        <div className={`bubble ${m.role}`}>{m.content}</div>
                      )}
                      {m.questions && m.questions.length > 0 && (
                        <ClarifyCard
                          questions={m.questions}
                          disabled={dayChatBusy}
                          skipLabel={m.pendingQuestion ? "Cancel" : undefined}
                          echo={m.content}
                          onSubmit={(answers) => answerDayChat(i, answers)}
                        />
                      )}
                      {m.draft && <PreviewCard changeSet={m.draft.changeSet} preview={m.draft.preview} onChanged={() => void refresh()} />}
                      {m.pendingConfirm && (
                        <div className="tg-confirm">
                          <Button size="sm" variant="primary" onClick={() => void confirmDayChat(i, m.pendingConfirm!.id, true)}>
                            Confirm
                          </Button>
                          <Button size="sm" onClick={() => void confirmDayChat(i, m.pendingConfirm!.id, false)}>
                            Cancel
                          </Button>
                        </div>
                      )}
                      {m.actionId && !m.draft && <ActionReceipt actionId={m.actionId} label="Change applied" onUndone={() => void refresh()} />}
                    </div>
                  ))}
                  {dayChatBusy && (
                    <div className="chat-row assistant-row">
                      <div className="bubble assistant chat-loading-bubble" aria-busy>
                        <div className="typing-dots">
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void sendDayChat(); }}>
                <input
                  name="day-chat"
                  value={dayChatInput}
                  onChange={(e) => setDayChatInput(e.target.value)}
                  placeholder="Ask about this day…"
                  aria-label="Ask about this day"
                  disabled={dayChatBusy}
                />
                <Button type="submit" variant="primary" size="sm" disabled={dayChatBusy || !dayChatInput.trim()}>
                  {dayChatBusy ? "Sending…" : "Send"}
                </Button>
              </form>
            </details>
          </div>
        )}
      </SidePeek>

      {/* Add Task Modal */}
      {showAddModal && (
        <AddTaskModal
          initialDate={addModalDate}
          initialTime={addModalTime}
          initialCalendarId={null}
          onClose={() => {
            setShowAddModal(false);
            setAddModalTime(undefined);
            setSelectedDay(addModalDate);
          }}
          onSuccess={() => void refresh()}
          onDuplicate={() => setDuplicateToast(true)}
        />
      )}

      {followUp && (
        <StepFollowUp key={`${followUp.kind}-${followUp.task.id}`} followUp={followUp} onWhyNot={() => setFollowUp(null)} onClose={() => setFollowUp(null)} />
      )}

      <ToastPortal>
        {duplicateToast && (
          <Toast key="duplicate" tone="info" duration={3000} onDismiss={() => setDuplicateToast(false)}>
            Already on your calendar
          </Toast>
        )}
      </ToastPortal>

      {/* Recurring delete modal */}
      {recurDeleteTarget && (
        <div className="modal-overlay" onClick={() => setRecurDeleteTarget(null)}>
          <div className="modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h3>Delete recurring task</h3>
            <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0.5rem 0 1.25rem" }}>
              <strong style={{ color: "var(--text)" }}>{recurDeleteTarget.title}</strong> is a recurring task. Delete just this occurrence or all future occurrences?
            </p>
            <div className="modal-actions">
              <button className="btn-ghost surface-action-secondary" onClick={() => setRecurDeleteTarget(null)} disabled={recurDeleting}>Cancel</button>
              <button className="btn-ghost" onClick={() => void confirmRecurDelete(false)} disabled={recurDeleting}>
                {recurDeleting ? "Deleting…" : "Just this one"}
              </button>
              <button
                className="btn"
                onClick={() => void confirmRecurDelete(true)}
                disabled={recurDeleting}
                style={{ background: "var(--red)", borderColor: "var(--red)", color: "var(--red-ink)" }}
              >
                {recurDeleting ? "Deleting…" : "All occurrences"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recurring edit modal */}
      {recurEditTarget && (
        <div className="modal-overlay" onClick={() => setRecurEditTarget(null)}>
          <div className="modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <h3>Edit recurring task</h3>
            <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0.5rem 0 1.25rem" }}>
              <strong style={{ color: "var(--text)" }}>{recurEditTarget.task.title}</strong> — mark as complete for which occurrences?
            </p>
            <div className="modal-actions">
              <button className="btn-ghost surface-action-secondary" onClick={() => setRecurEditTarget(null)}>Cancel</button>
              <button
                className="btn-ghost"
                onClick={() => {
                  void (async () => {
                    await fetch("/api/tasks", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "toggle_task", id: recurEditTarget.taskId }),
                    });
                    setRecurEditTarget(null);
                    await refresh();
                  })();
                }}
              >
                Just this one
              </button>
              <button
                className="btn"
                onClick={() => {
                  void (async () => {
                    await fetch("/api/tasks", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "update_recurring", id: recurEditTarget.taskId, updateAll: true, patch: { completed: !recurEditTarget.task.completed } }),
                    });
                    setRecurEditTarget(null);
                    await refresh();
                  })();
                }}
              >
                All occurrences
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
