"use client";

// School: everything Canvas sent, as one project. Stats, then assignments by
// course. A static route, so it wins over /projects/[id].

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import OpenCanvasLink from "@/components/OpenCanvasLink";
import CanvasConnectGuide from "@/components/CanvasConnectGuide";
import { useCanvasStatus } from "@/components/settings/useCanvasStatus";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import LoadError from "@/components/ui/LoadError";
import { useAppState, useUserTimezone } from "@/components/AppStateProvider";
import ProjectStats from "@/components/projects/ProjectStats";
import { openTask } from "@/components/TaskDetail";
import TaskRow from "@/components/ui/TaskRow";
import { withoutClearedCanvas } from "@/lib/canvas-clear";
import { courseGroups } from "@/lib/project-stats";
import { seriesColor, taskSeries } from "@/lib/task-colors";
import { getUserToday } from "@/lib/time";
import type { Task } from "@/lib/types";
import "../projects.css";

export default function SchoolPage() {
  const { state, refresh, error } = useAppState();
  const tz = useUserTimezone();
  const today = getUserToday(tz);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const canvas = useCanvasStatus();
  const [guideOpen, setGuideOpen] = useState(false);

  const tasks = useMemo(
    () =>
      withoutClearedCanvas((state?.tasks ?? []).filter((t) => t.source === "canvas"), today).map((t) =>
        t.id in overrides ? { ...t, completed: overrides[t.id] } : t
      ),
    [state, today, overrides]
  );
  const courses = useMemo(() => courseGroups(tasks, today), [tasks, today]);
  // Round 5A Phase 3: School is a project (plans.kind). Its own steps (not
  // from Canvas) list above the courses.
  const schoolPlan = state?.plans.find((p) => p.kind === "school") ?? null;
  const ownSteps = useMemo(
    () =>
      schoolPlan
        ? (state?.tasks ?? [])
            .filter((t) => t.planId === schoolPlan.id && t.source !== "canvas")
            .map((t) => (t.id in overrides ? { ...t, completed: overrides[t.id] } : t))
            .filter((t) => !t.completed || t.id in overrides)
            .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.time.localeCompare(b.time))
        : [],
    [state, schoolPlan, overrides]
  );

  const toggle = async (task: Task) => {
    const completed = !task.completed;
    setOverrides((o) => ({ ...o, [task.id]: completed }));
    try {
      await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_task", id: task.id, completed }),
      });
      await refresh();
    } finally {
      setOverrides((o) => {
        const next = { ...o };
        delete next[task.id];
        return next;
      });
    }
  };

  if (!state) {
    return (
      <div className="project-page" aria-busy={!error}>
        {error ? <LoadError onRetry={() => void refresh()} /> : <Skeleton rows={4} label="Loading School" />}
      </div>
    );
  }

  return (
    <div className="project-page">
      <Link href="/projects" className="project-back">
        <ChevronLeft size={16} aria-hidden="true" /> Projects
      </Link>
      <header className="project-head">
        <h1 className="project-title-input">School</h1>
        {canvas.homeUrl && <OpenCanvasLink href={canvas.homeUrl} />}
      </header>
      {canvas.syncFailed && (
        <div className="school-sync-note" role="status">
          <p>Canvas didn&apos;t update. Your last assignments are still here.</p>
          <Button variant="secondary" size="sm" onClick={() => setGuideOpen(true)}>Reconnect</Button>
        </div>
      )}
      {tasks.length === 0 && ownSteps.length === 0 ? (
        <div className="project-empty school-empty">
          <p>
            {canvas.connected
              ? "Nothing due from Canvas right now. New assignments show up here after the next sync."
              : "Nothing here yet. Connect Canvas and your assignments and due dates land here."}
          </p>
          {canvas.loaded && !canvas.connected && (
            <Button variant="primary" size="sm" onClick={() => setGuideOpen(true)}>
              Connect Canvas
            </Button>
          )}
        </div>
      ) : (
        <div className="project-layout">
          <div className="project-main">
            {ownSteps.length > 0 && (
              <section className="school-course" aria-label="School steps">
                <div className="school-course-head">
                  <h2>Your steps</h2>
                  <span>{ownSteps.length} open</span>
                </div>
                <div className="project-step-list">
                  {ownSteps.map((task) => (
                    <TaskRow key={task.id} task={task} showDate kindColor={seriesColor(taskSeries(task, state?.plans ?? []))} onComplete={() => void toggle(task)} onOpen={() => openTask(task.id)} />
                  ))}
                </div>
              </section>
            )}
            {courses.map((c) => (
              <section key={c.course} className="school-course" aria-label={c.course}>
                <div className="school-course-head">
                  <h2>{c.course}</h2>
                  <span>{c.dueThisWeek} due this week</span>
                </div>
                <div className="project-step-list">
                  {c.open.map((task) => (
                    <TaskRow key={task.id} task={task} showDate kindColor={seriesColor(taskSeries(task, state?.plans ?? []))} onComplete={() => void toggle(task)} onOpen={() => openTask(task.id)} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <aside className="project-side">
            <ProjectStats tasks={tasks} today={today} school />
          </aside>
        </div>
      )}
      <CanvasConnectGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
