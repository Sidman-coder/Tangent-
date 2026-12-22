"use client";

// Home. A greeting with the day at a glance, one composer, view tabs, then
// the day in sections, so a student opening the app knows in three seconds
// what they must do today.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as m from "motion/react-m";
import { useAppState, useUserTimezone } from "@/components/AppStateProvider";
import AddFlow from "@/components/add/AddFlow";
import { CanvasCard, StartingIntentCard } from "@/components/dashboard/HomeCards";
import QuestionsInbox from "@/components/dashboard/QuestionsInbox";
import "@/components/dashboard/today-home.css";
import { useQuestionSets } from "@/hooks/useQuestionSets";
import { useGrillQueue } from "@/hooks/useGrillQueue";
import { bigWeek, planLighten } from "@/lib/big-week";
import { withoutClearedCanvas } from "@/lib/canvas-clear";
import { formatTime12, toYMD } from "@/lib/dates";
import { getGreeting } from "@/lib/greetings";
import { todayQueue } from "@/lib/grill-queue";
import { DEFAULT_CAPACITY } from "@/lib/load";
import { riseIn, staggerChildren } from "@/lib/motion";
import { clipTitle } from "@/lib/student/context-pack";
import { prefsOf } from "@/lib/personalize";
import { isOnboardingSchoolTask } from "@/lib/school-block";
import { inView, TASK_VIEWS } from "@/lib/task-filters";
import { addDaysYMD, getUserToday, localNow, wallClockNow } from "@/lib/time";
import { bumpPutOff, readReplanDay, readSetAside, writeReplanDay, writeSetAside } from "@/lib/today-local";
import { glanceLine, groupTodayTasks, nothingOnDay } from "@/lib/today-sections";
import { MAX_AUTO_MOVES, canMoveStep, dayTwoStep, freshStartSteps, missedSteps, nextStepAfter, type SmallerStep } from "@/lib/today-steps";
import type { Task } from "@/lib/types";
import { weekRecap, type RecapAction } from "@/lib/week-recap";
import TodayFilter, { useTodayView } from "./TodayFilter";
import StepFollowUp, { type FollowUp } from "./StepFollowUp";
import TodayNudge from "./TodayNudge";
import TodaySections from "./TodaySections";
import { useSetupLeft } from "./useSetupLeft";
import BigWeekCard from "./BigWeekCard";
import SlippedCard from "./SlippedCard";
import TodayRow from "./TodayRow";
import WeekCard from "./WeekCard";
import WelcomeCard, { useWelcome } from "./WelcomeCard";
import "./today.css";

type Override = Partial<Pick<Task, "completed" | "date" | "time" | "overdueDismissedAt">>;
type Receipt = { id: number; label: string; onUndo?: () => void };

const RECEIPT_MS = 6000;

function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning.";
  if (hour >= 12 && hour < 17) return "Good afternoon.";
  if (hour >= 17 && hour < 21) return "Good evening.";
  return "Still going?";
}

function shortDay(ymd: string, today: string): string {
  if (ymd === today) return "today";
  const [y, mo, d] = ymd.split("-").map(Number);
  return new Date(y, mo - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

async function postJson(url: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || data.ok === false) throw new Error(String(data.error ?? "Request failed"));
  return data;
}

export default function TodayHome() {
  const { state, loading, error, refresh } = useAppState();
  const tz = useUserTimezone();
  // Two clocks: the sections read a real instant and convert for themselves;
  // the Phase 1 helpers read a Date holding the student's wall-clock time.
  const [instant, setInstant] = useState(() => new Date());
  const [now, setNow] = useState(() => wallClockNow(tz));
  const today = toYMD(now);
  useEffect(() => {
    const tick = () => {
      setInstant(new Date());
      setNow(wallClockNow(tz));
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [tz]);

  const { sets: questionSets, reload: reloadQuestions } = useQuestionSets();
  const { items: grillItems, reload: reloadGrill } = useGrillQueue();
  const { left: setupLeft } = useSetupLeft();
  const questionTaskIds = useMemo(() => new Set(questionSets.map((q) => q.taskId)), [questionSets]);

  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [recentActions, setRecentActions] = useState<RecapAction[]>([]);
  const [greeting, setGreeting] = useState("");
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const receiptSeq = useRef(0);

  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(null), RECEIPT_MS);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  // The bell's "Answer" lands here as /#questions.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === "#questions") setQuestionsOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);

  const loadRecentActions = useCallback(async () => {
    try {
      const res = await fetch("/api/actions?limit=50", { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; actions?: RecapAction[] };
      if (data.ok && data.actions) setRecentActions(data.actions);
    } catch {}
  }, []);
  useEffect(() => {
    void loadRecentActions();
  }, [loadRecentActions]);

  const serverTasks = useMemo(() => state?.tasks ?? [], [state]);
  useEffect(() => {
    setOverrides((current) => {
      const ids = Object.keys(current);
      if (ids.length === 0) return current;
      const next = { ...current };
      for (const id of ids) {
        const server = serverTasks.find((t) => t.id === id);
        const o = current[id];
        const settled = !server || (Object.keys(o) as (keyof Override)[]).every((k) => server[k] === o[k]);
        if (settled) delete next[id];
      }
      return Object.keys(next).length === ids.length ? current : next;
    });
  }, [serverTasks]);

  const tasks = useMemo(() => serverTasks.map((t) => (overrides[t.id] ? { ...t, ...overrides[t.id] } : t)), [overrides, serverTasks]);
  const plans = useMemo(() => state?.plans ?? [], [state]);
  /** A project the student confirmed (School and Work areas don't count). */
  const hasProject = plans.some((p) => !p.kind);

  const grillToday = useMemo(
    () => todayQueue(grillItems, today, (at) => new Date(at).toLocaleDateString("en-CA", { timeZone: tz })),
    [grillItems, today, tz]
  );
  const questionCount = questionSets.reduce((n, s) => n + s.questions.length, 0) + grillToday.length;

  // School blocks hold the student's hours for the scheduler; they aren't
  // to-dos. Canvas work long past due counts as handled (lib/canvas-clear).
  const doable = useMemo(() => withoutClearedCanvas(tasks.filter((t) => !isOnboardingSchoolTask(t)), today), [tasks, today]);
  // Set aside with Not today: gone from today's lists, still on the calendar.
  const [setAside, setSetAside] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setSetAside(readSetAside(today)), [today]);
  const updateSetAside = useCallback(
    (change: (ids: Set<string>) => void) =>
      setSetAside((current) => {
        const next = new Set(current);
        change(next);
        writeSetAside(today, next);
        return next;
      }),
    [today]
  );
  const onToday = useMemo(() => doable.filter((t) => !setAside.has(t.id)), [doable, setAside]);
  const groups = useMemo(() => groupTodayTasks(onToday, instant, tz, plans), [instant, onToday, tz, plans]);

  // The view tabs narrow the list; the greeting and glance still speak for the whole day.
  const [view, setView] = useTodayView();
  const shownGroups = useMemo(
    () => (view === "all" ? groups : groupTodayTasks(onToday.filter((t) => inView(t, view)), instant, tz, plans)),
    [groups, instant, onToday, tz, view, plans]
  );

  const displayName = state?.user.displayName?.trim() ?? "";
  const leftToday = groups.counts.left;
  const doneToday = useMemo(() => tasks.filter((t) => t.date === today && t.completed && !isOnboardingSchoolTask(t)).length, [tasks, today]);
  const aheadThisWeek = useMemo(() => {
    const end = addDaysYMD(today, 7);
    return tasks.filter((t) => !t.completed && t.date > today && t.date <= end && !isOnboardingSchoolTask(t)).length;
  }, [tasks, today]);
  useEffect(() => {
    const hour = localNow(tz).hour;
    setGreeting(displayName ? getGreeting(displayName, hour, { left: leftToday, urgent: groups.counts.must, done: doneToday, ahead: aheadThisWeek }) : greetingFor(hour));
  }, [displayName, tz, leftToday, doneToday, groups.counts.must, aheadThisWeek]);

  const showReceipt = useCallback((label: string, onUndo?: () => void) => {
    setReceipt({
      id: ++receiptSeq.current,
      label,
      onUndo: onUndo && (() => {
        setReceipt(null);
        onUndo();
      }),
    });
  }, []);

  const withOverride = useCallback(
    async (task: Task, override: Override, run: () => Promise<void>): Promise<boolean> => {
      setBusyTaskId(task.id);
      setOverrides((o) => ({ ...o, [task.id]: { ...o[task.id], ...override } }));
      try {
        await run();
        await refresh();
        void loadRecentActions();
        return true;
      } catch {
        setOverrides((o) => {
          const next = { ...o };
          delete next[task.id];
          return next;
        });
        return false;
      } finally {
        setBusyTaskId(null);
      }
    },
    [loadRecentActions, refresh]
  );

  const undoAction = useCallback(
    async (id: string) => {
      try {
        await postJson("/api/actions", { id });
        await refresh();
        void loadRecentActions();
      } catch {
        showReceipt("That couldn't be undone. Try again from Recent changes.");
      }
    },
    [loadRecentActions, refresh, showReceipt]
  );

  const setCompleted = (task: Task, completed: boolean) =>
    withOverride(task, { completed }, async () => {
      await postJson("/api/tasks", { action: "update_task", id: task.id, completed });
    });

  // Round 4 §3.4: after Done, a skippable check-in; the second Not today on a
  // step asks why first.
  const [followUp, setFollowUp] = useState<FollowUp | null>(null);
  const [splitAsk, setSplitAsk] = useState<string | null>(null);
  // Bug bash K6: a split chosen as the reason for Not today starts tomorrow.
  const splitAfterNotToday = useRef(new Set<string>());

  const onDone = (task: Task) => {
    void setCompleted(task, true).then((ok) => {
      if (!ok) return showReceipt("That didn't save. Try again.");
      showReceipt(`Completed “${task.title}”`, () => {
        setFollowUp((f) => (f?.task.id === task.id ? null : f));
        void setCompleted(task, false);
      });
      const after = nextStepAfter(tasks, task, today);
      const next = after ? `${after.title} · ${shortDay(after.date, today)}${after.time ? ` ${formatTime12(after.time)}` : ""}` : null;
      setFollowUp({ kind: "check_in", task, next });
    });
  };

  const onUndone = (task: Task) => {
    void setCompleted(task, false).then((ok) =>
      ok ? showReceipt(`Marked “${task.title}” not done`, () => void setCompleted(task, true)) : showReceipt("That didn't save. Try again.")
    );
  };

  const setAsideForToday = (task: Task) => {
    updateSetAside((ids) => ids.add(task.id));
    showReceipt(`Set “${task.title}” aside for today`, () => updateSetAside((ids) => ids.delete(task.id)));
  };

  const onNotToday = (task: Task) => {
    if (bumpPutOff(task.id) >= 2) return setFollowUp({ kind: "why_not", task });
    moveOffToday(task, null);
  };

  const onWhyNot = (task: Task, reason: string | null) => {
    setFollowUp(null);
    // Too big: the row opens its split preview; nothing moves until the student picks.
    if (reason === "too_big") {
      splitAfterNotToday.current.add(task.id);
      return setSplitAsk(task.id);
    }
    moveOffToday(task, reason);
  };

  const moveOffToday = (task: Task, reason: string | null) => {
    if (!canMoveStep(task)) return setAsideForToday(task);
    let result: Record<string, unknown> = {};
    void withOverride(task, {}, async () => {
      result = await postJson("/api/today", { action: "not_today", taskId: task.id, reason });
    }).then((ok) => {
      if (!ok) return showReceipt("That didn't move. Try again.");
      const { actionId, date, note, others, lastDate } = result;
      if (typeof actionId !== "string") return setAsideForToday(task);
      const day = typeof date === "string" ? shortDay(date, today) : "the days ahead";
      const why = note === "the lightest day coming up" ? `, ${note}` : typeof note === "string" ? `. Next: ${note}` : "";
      // Review 2026-11-28: the steps after it move too, so say so (Undo puts all of them back).
      const later =
        typeof others === "number" && others > 0
          ? `, and ${others} later step${others === 1 ? "" : "s"}${typeof lastDate === "string" && lastDate !== date ? ` (last one now ${shortDay(lastDate, today)})` : ""}`
          : "";
      showReceipt(`Moved “${task.title}” to ${day}${later}${why}`, () => void undoAction(actionId));
    });
  };

  const onSplit = async (task: Task, pieces: SmallerStep[]) => {
    let result: Record<string, unknown> = {};
    const ok = await withOverride(task, {}, async () => {
      result = await postJson("/api/today", { action: "split_apply", taskId: task.id, steps: pieces, notToday: splitAfterNotToday.current.has(task.id) });
    });
    if (!ok) {
      showReceipt("That didn't save. Try again.");
      return false;
    }
    splitAfterNotToday.current.delete(task.id);
    const kept = result.keptOriginal === true;
    if (kept) updateSetAside((ids) => ids.add(task.id));
    const { actionId } = result;
    showReceipt(`Split “${task.title}” into ${pieces.length} steps`, () => {
      if (kept) updateSetAside((ids) => ids.delete(task.id));
      if (typeof actionId === "string") void undoAction(actionId);
    });
    return true;
  };

  // Hides the row, without completing or deleting it. Before the migration runs
  // the dismissal can't be stored, so it lasts for this visit.
  const onDismiss = (task: Task) => {
    let result: Record<string, unknown> = {};
    void withOverride(task, { overdueDismissedAt: new Date().toISOString() }, async () => {
      result = await postJson("/api/tasks", { action: "dismiss_overdue", id: task.id });
    }).then((ok) => {
      if (!ok) return showReceipt("That didn't save. Try again.");
      const { actionId } = result;
      showReceipt(`Dismissed “${task.title}”`, () => {
        setOverrides((o) => {
          const next = { ...o };
          delete next[task.id];
          return next;
        });
        if (typeof actionId === "string") void undoAction(actionId);
      });
    });
  };

  // Overnight 2 Phase 3: the day after a plan is confirmed, its first step leads Home.
  const dayTwo = useMemo(() => dayTwoStep(doable, plans, today, (at) => getUserToday(tz, new Date(at))), [doable, plans, today, tz]);

  const clearedSteps = useMemo(() => freshStartSteps(doable, { date: today, minutes: now.getHours() * 60 + now.getMinutes() }), [doable, now, today]);
  // A step a few minutes late hasn't slipped yet; the card waits an hour.
  const slippedCount = useMemo(() => {
    const anHourAgo = now.getHours() * 60 + now.getMinutes() - 60;
    return freshStartSteps(doable, { date: today, minutes: anHourAgo }).length > 0 ? clearedSteps.length : 0;
  }, [clearedSteps, doable, now, today]);
  const missedCount = useMemo(() => missedSteps(doable, today).length, [doable, today]);
  const replanDay = useRef<string | null>(null);

  const freshStart = async () => {
    try {
      const { moved, actionId } = await postJson("/api/today", { action: "fresh_start" });
      writeReplanDay(today);
      replanDay.current = today;
      await refresh();
      void loadRecentActions();
      const count = Number(moved) || 0;
      if (count > 0 && typeof actionId === "string") {
        showReceipt(`${count} step${count === 1 ? " has a new time" : "s have new times"}`, () => void undoAction(actionId));
      } else {
        showReceipt("There's no open room before they're due. Try splitting one or making it shorter.");
      }
      return true;
    } catch {
      showReceipt("That didn't go through. Nothing moved. Try again.");
      return false;
    }
  };

  // Big week: the exams and due dates close together, and what can wait.
  const crunch = useMemo(() => bigWeek(doable, today), [doable, today]);
  const canWait = useMemo(() => {
    if (!crunch) return [];
    const plan = planLighten(doable, { now: { date: today, minutes: now.getHours() * 60 + now.getMinutes() }, cap: state?.user.capacity ?? DEFAULT_CAPACITY });
    const ids = new Set(plan?.moves.filter((move) => move.fromDate <= crunch.until).map((move) => move.taskId));
    return doable.filter((t) => ids.has(t.id));
  }, [crunch, doable, now, state?.user.capacity, today]);
  const lighten = async () => {
    try {
      const { moved, actionId } = await postJson("/api/today", { action: "lighten" });
      await refresh();
      void loadRecentActions();
      const count = Number(moved) || 0;
      if (count > 0 && typeof actionId === "string") showReceipt(`Moved ${count} step${count === 1 ? "" : "s"} out of your big week`, () => void undoAction(actionId));
      else showReceipt("Nothing needed to move.");
      return true;
    } catch {
      showReceipt("That didn't go through. Nothing moved. Try again.");
      return false;
    }
  };

  // Once a day, small misses quietly move ahead, with an Undo.
  const loaded = Boolean(state);
  useEffect(() => {
    if (!loaded || replanDay.current === today) return;
    replanDay.current = today;
    if (readReplanDay() === today || missedCount === 0 || missedCount > MAX_AUTO_MOVES) return;
    void (async () => {
      try {
        const { moved, actionId } = await postJson("/api/today", { action: "replan" });
        writeReplanDay(today);
        const count = Number(moved) || 0;
        if (count === 0 || typeof actionId !== "string") return;
        await refresh();
        void loadRecentActions();
        showReceipt(`Re-planned ${count} step${count === 1 ? "" : "s"} from an earlier day`, () => void undoAction(actionId));
      } catch {
        replanDay.current = null;
      }
    })();
  }, [loaded, loadRecentActions, missedCount, refresh, showReceipt, today, undoAction]);

  const user = state?.user;
  const prefs = useMemo(() => prefsOf(user), [user]);
  const startingIntent = prefs.startingIntent;
  // Quiet one-line row, and only once the student has a plan of their own (overnight C14).
  const showCanvasCard = Boolean(user?.email && prefs.helpFocus && !startingIntent && plans.length > 0);
  const glance = useMemo(() => glanceLine(groups, instant, tz, { pastDue: false }), [groups, instant, tz]);
  const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const recap = useMemo(
    () => weekRecap(tasks, recentActions, today, { weekStart: state?.user.weekStart, dayOf: (iso) => getUserToday(tz, new Date(iso)) }),
    [recentActions, state?.user.weekStart, tasks, today, tz]
  );
  // The view tabs earn their row only on a day long enough to need narrowing.
  const showFilter = view !== "all" || (leftToday >= 6 && TASK_VIEWS.filter((v) => v.id !== "all" && onToday.some((t) => t.date === today && inView(t, v.id))).length > 1);
  // Someone who has finished a few things isn't new, whatever this device remembers.
  const [offerTour, skipWelcome] = useWelcome();
  const welcome = offerTour && tasks.filter((t) => t.completed).length < 5;

  const rowActions = { onDone, onUndone, onNotToday, onSplit, onDismiss };

  if (loading && !state) {
    return (
      <div className="today-page today-v2" aria-busy="true">
        <div className="today-loading-heading" />
        <div className="today-loading-attention" />
        <div className="today-loading-rows"><span /><span /><span /></div>
      </div>
    );
  }

  return (
    <m.div className="today-page today-v2" variants={staggerChildren} initial="hidden" animate="show">
      <m.header variants={riseIn} className="today-head">
        <h1 className="today-greeting">{greeting || " "}</h1>
        <p className="today-sub" suppressHydrationWarning>
          <span>{dateLabel}</span>
          {glance && <span aria-hidden="true"> · </span>}
          {glance && <span>{glance}</span>}
        </p>
      </m.header>

      {error && <p className="today-inline-error" role="status">Your schedule could not refresh. Showing the latest available view.</p>}

      <m.div variants={riseIn} className="today-add" data-primary-composer>
        <AddFlow variant="hero" placeholder="Type or say anything…" />
      </m.div>

      {welcome && !questionsOpen && (
        <m.div variants={riseIn}>
          <WelcomeCard onSkip={skipWelcome} />
        </m.div>
      )}

      {dayTwo && !welcome && !questionsOpen && (
        <m.section variants={riseIn} className="today-nudge today-daytwo" aria-label="Your new plan">
          <p className="today-nudge-text">
            {dayTwo.madeOn === addDaysYMD(today, -1) ? "Yesterday" : `On ${shortDay(dayTwo.madeOn, today)}`} you planned “{dayTwo.planTitle}”. First up today:{" "}
            <strong>{dayTwo.step.title}</strong>
            {dayTwo.step.time && dayTwo.step.time !== "23:59" ? ` · ${formatTime12(dayTwo.step.time)}` : ""}
          </p>
          <span className="today-nudge-actions">
            <button type="button" className="today-nudge-go" disabled={busyTaskId === dayTwo.step.id} onClick={() => onDone(dayTwo.step)}>
              Done
            </button>
            <button type="button" className="today-nudge-go today-daytwo-later" disabled={busyTaskId === dayTwo.step.id} onClick={() => onNotToday(dayTwo.step)}>
              Not today
            </button>
          </span>
        </m.section>
      )}

      {questionsOpen && (
        <QuestionsInbox
          defaultOpen
          onClose={() => setQuestionsOpen(false)}
          sets={questionSets}
          grill={grillToday}
          onChanged={() => {
            void reloadQuestions();
            void reloadGrill();
            void refresh();
          }}
        />
      )}

      {crunch && !welcome && (
        <m.div variants={riseIn}>
          <BigWeekCard week={crunch} today={today} movable={canWait} onLighten={lighten} />
        </m.div>
      )}
      <SlippedCard
        slipped={slippedCount}
        only={slippedCount === 1 ? clipTitle(clearedSteps[0].title, 40) : null}
        pastDue={groups.pastDue}
        older={groups.olderPastDueCount}
        onMove={freshStart}
        row={(task) => (
          <TodayRow key={task.id} task={task} plans={plans} now={instant} today={today} timezone={tz} busy={busyTaskId === task.id} hasQuestions={questionTaskIds.has(task.id)} askSplit={splitAsk === task.id} onSplitAsked={() => setSplitAsk(null)} {...rowActions} />
        )}
      />

      <m.div variants={riseIn} className="today-list">
        {showFilter && <TodayFilter view={view} onChange={setView} controls="today-list" />}
        <div id="today-list" {...(showFilter ? { role: "tabpanel", "aria-labelledby": `today-view-tab-${view}` } : {})}>
          <TodaySections
            groups={shownGroups}
            plans={plans}
            now={instant}
            today={today}
            timezone={tz}
            busyTaskId={busyTaskId}
            questionTaskIds={questionTaskIds}
            brandNew={Boolean(state) && plans.length === 0 && !tasks.some((t) => !isOnboardingSchoolTask(t))}
            splitTaskId={splitAsk}
            onSplitAsked={() => setSplitAsk(null)}
            filtered={
              view !== "all" && !nothingOnDay(groups)
                ? { label: TASK_VIEWS.find((v) => v.id === view)?.label ?? "this view", onShowAll: () => setView("all") }
                : null
            }
            afterDay={
              <>
                {recap && <WeekCard recap={recap} />}
                {/* Asks nothing before the first confirmed project (overnight 2, N16). */}
                {!questionsOpen && !welcome && <TodayNudge today={today} questionCount={hasProject ? questionCount : 0} setupLeft={setupLeft} onAnswer={() => setQuestionsOpen(true)} />}
              </>
            }
            {...rowActions}
          />
        </div>
      </m.div>

      {startingIntent && (
        <m.div variants={riseIn}>
          <StartingIntentCard intent={startingIntent} onCleared={() => void refresh()} />
        </m.div>
      )}
      {showCanvasCard && user?.email && (
        <m.div variants={riseIn}>
          <CanvasCard email={user.email} />
        </m.div>
      )}

      {followUp && <StepFollowUp key={`${followUp.kind}-${followUp.task.id}`} followUp={followUp} onWhyNot={onWhyNot} onClose={() => setFollowUp(null)} />}

      {receipt && (
        <div key={receipt.id} className="today-receipt" role="status">
          <span>{receipt.label}</span>
          {receipt.onUndo && <button type="button" onClick={receipt.onUndo}>Undo</button>}
        </div>
      )}
    </m.div>
  );
}
