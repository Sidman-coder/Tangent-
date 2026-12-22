"use client";

// One task, in the shared Sheet: a centred card on a laptop, a bottom sheet
// on a phone. Every place a task is clicked (calendar month/week/agenda,
// Today, projects) opens this through openTask(); the day panel is only for
// clicking a date.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, MessageSquareText, Pencil, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import Sheet from "@/components/ui/Sheet";
import ActionReceipt from "@/components/ActionReceipt";
import OpenCanvasLink from "@/components/OpenCanvasLink";
import InlineAsk, { type InlineAskHandle } from "@/components/chat/InlineAsk";
import { noteParts, whenPart } from "@/lib/note-parts";
import { ifThenFor } from "@/lib/if-then";
import { useAppState, useUserTimezone } from "@/components/AppStateProvider";
import { splitCourse } from "@/lib/course";
import { generateQuestions } from "@/lib/questions-client";
import { categoryLabel, seriesColor, taskSeries } from "@/lib/task-colors";
import TaskEditor from "@/components/TaskEditor";
import { canEditTask } from "@/lib/task-edit";
import { formatTaskDay, formatTaskWhen, taskEndTime } from "@/lib/task-when";
import { isAllDayTask } from "@/lib/dates";
import type { Task } from "@/lib/types";
import StepFollowUp, { type FollowUp } from "@/components/today/StepFollowUp";
import "./task-detail.css";
import { usableResources } from "@/lib/task-utils";

export const OPEN_TASK_EVENT = "tangent:open-task";

/** Open a task in the task sheet. */
export function openTask(taskId: string, opts: { edit?: boolean } = {}) {
  window.dispatchEvent(new CustomEvent(OPEN_TASK_EVENT, { detail: { taskId, edit: opts.edit === true } }));
}

/** Tasks already given steps this session, so a card never asks twice. */
const planned = new Set<string>();


export default function TaskDetail() {
  const { state, refresh } = useAppState();
  const timezone = useUserTimezone();
  const [taskId, setTaskId] = useState<string | null>(null);
  const askRef = useRef<InlineAskHandle>(null);
  const [busy, setBusy] = useState(false);
  const [moreNotes, setMoreNotes] = useState(false);
  const [removed, setRemoved] = useState<{ actionId: string; title: string } | null>(null);
  const [editing, setEditing] = useState<"title" | "time" | null>(null);
  const [changed, setChanged] = useState<{ actionId: string | null; note: string | null } | null>(null);

  const task = taskId ? state?.tasks.find((t) => t.id === taskId) ?? null : null;
  const [planning, setPlanning] = useState(false);

  // A task added with just a title ("Research GRITS FRC") gets a goal, what
  // to do, a time estimate and a first step the first time it's opened,
  // through the same tidy step quick adds use (/api/questions, enrich).
  const needsPlan = Boolean(
    task && !task.completed && !task.notes?.trim() && !task.startAction?.trim() && task.source !== "canvas" && task.kind !== "school" && !task.recurring?.enabled
  );
  useEffect(() => {
    if (!task || !needsPlan || planned.has(task.id)) return;
    planned.add(task.id);
    setPlanning(true);
    void generateQuestions(task.id, task.title, true)
      .then(() => refresh())
      .finally(() => setPlanning(false));
  }, [task, needsPlan, refresh]);
  const plan = task?.planId ? state?.plans.find((p) => p.id === task.planId) ?? null : null;

  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ taskId: string }>).detail?.taskId;
      if (!id) return;
      setRemoved(null);
      setChanged(null);
      setEditing((e as CustomEvent<{ edit?: boolean }>).detail?.edit ? "time" : null);
      setMoreNotes(false);
      setTaskId(id);
    };
    window.addEventListener(OPEN_TASK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TASK_EVENT, onOpen);
  }, []);

  const close = useCallback(() => {
    setTaskId(null);
    setRemoved(null);
  }, []);

  const post = async (body: unknown) => {
    const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json().catch(() => ({}))) as { ok?: boolean; saved?: boolean; actionId?: string };
  };

  // Overnight 2 (Maya, Jordan sims): Mark done used to only relabel the
  // button. Now the sheet closes and asks how that step went, by name.
  const [followUp, setFollowUp] = useState<FollowUp | null>(null);
  const toggle = async () => {
    if (!task) return;
    setBusy(true);
    const data = await post({ action: "update_task", id: task.id, completed: !task.completed });
    await refresh();
    setBusy(false);
    if (data.ok !== false && !task.completed) {
      setFollowUp({ kind: "check_in", task });
      close();
    }
  };

  const remove = async () => {
    if (!task) return;
    setBusy(true);
    const data = await post({ action: "delete_task", id: task.id });
    setBusy(false);
    if (data.actionId) setRemoved({ actionId: data.actionId, title: task.title });
    else close();
    void refresh();
  };

  const open = Boolean(taskId && (task || removed));
  const { title, course } = task ? splitCourse(task) : { title: removed?.title ?? "", course: null };
  const due = task ? task.source === "canvas" || task.time === "23:59" : false;
  // A Canvas item's own page gets a button up top, not a line in Links.
  const resources = usableResources(task?.resources);
  const canvasLink = task?.source === "canvas" ? resources[0] ?? null : null;
  const links = resources.filter((r) => r !== canvasLink);
  const color = task ? seriesColor(taskSeries(task, state?.plans ?? [])) : "var(--accent)";

  return (
    <>
    <Sheet
      open={open}
      onClose={close}
      titleId="td-title"
      variant="modal"
      className="td-sheet"
      footer={
        task && !editing ? (
          <Button
            variant={task.completed ? "secondary" : "primary"}
            icon={<Check size={16} strokeWidth={2.4} aria-hidden="true" />}
            onClick={() => void toggle()}
            disabled={busy}
          >
            {task.completed ? "Done — undo" : "Done"}
          </Button>
        ) : undefined
      }
    >
      {task && !editing && (
        <div className="td-toolbar">
          <IconButton
            label="Ask about this"
            icon={<MessageSquareText strokeWidth={1.75} aria-hidden="true" />}
            // Round 4 Phase 4: asked right here, under the step. No chat panel.
            onClick={() => askRef.current?.focus()}
          />
          <IconButton
            label="Delete task"
            icon={<Trash2 strokeWidth={1.75} aria-hidden="true" />}
            onClick={() => void remove()}
            disabled={busy}
          />
        </div>
      )}
      {removed && !task ? (
        <div className="td-body">
          <h2 id="td-title" className="sr-only">Task deleted</h2>
          <ActionReceipt
            actionId={removed.actionId}
            label={`Deleted “${splitCourse({ title: removed.title, source: undefined }).title}”`}
            onUndone={() => {
              setRemoved(null);
              void refresh();
            }}
          />
        </div>
      ) : (
        task && (
          <div className={`td-body${editing ? " is-editing" : ""}`}>
            <div className="td-head">
              <span className="td-swatch" style={{ background: color }} aria-hidden="true" />
              <div>
                <h2 id="td-title" className={task.completed ? "is-done" : ""}>
                  {title}
                </h2>
                {!editing && (() => {
                  const when = due
                    ? `Due ${formatTaskDay(task.date, new Date(), timezone)}`
                    : isAllDayTask(task)
                      ? `${formatTaskDay(task.date, new Date(), timezone)} · All day`
                      : formatTaskWhen({ date: task.date, time: task.time, endTime: taskEndTime(task) }, new Date(), timezone);
                  return canEditTask(task) ? (
                    <button type="button" className="td-when is-editable" onClick={() => setEditing("time")} aria-label={`${when}. Change the day or time`}>
                      <span>{when}</span>
                      <span className="td-when-edit">
                        <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Change
                      </span>
                    </button>
                  ) : (
                    <>
                      <p className="td-when">{when} · from Canvas</p>
                      {canvasLink && <OpenCanvasLink href={canvasLink.url} label="Open in Canvas" variant="soft" />}
                    </>
                  );
                })()}
                {/* Round 6: the step's if-then line; a moved step gets the plain time line for where it is now. */}
                {!editing && whenPart(task.notes) && !task.completed && (
                  <p className="td-ifthen">{ifThenFor(whenPart(task.notes), { title: task.title, date: task.date, time: task.time })}</p>
                )}
              </div>
            </div>

            {editing && (
              <TaskEditor
                key={`${task.id}-${editing}`}
                task={task}
                focus={editing}
                onCancel={() => setEditing(null)}
                onSaved={(saved) => {
                  setEditing(null);
                  setChanged(saved);
                  void refresh();
                }}
              />
            )}
            {!editing && changed && (changed.actionId || changed.note) && (
              <div className="td-section td-changed">
                {changed.actionId && (
                  <ActionReceipt key={changed.actionId} actionId={changed.actionId} label="Saved" onUndone={() => void refresh()} />
                )}
                {changed.note && <p role="status">{changed.note}</p>}
              </div>
            )}

            <div className="td-meta">
              {course && <span className="td-chip">{course}</span>}
              {categoryLabel(task) && <span className="td-chip is-quiet">{categoryLabel(task)}</span>}
              {task.recurring?.enabled && <span className="td-chip is-quiet">Repeats</span>}
              {plan && (
                <Link href={`/projects/${plan.id}`} className="td-chip is-link" onClick={close}>
                  {plan.title}
                </Link>
              )}
              {task.pathOrigin && (
                <Link href={`/tangents/${task.pathOrigin.pathId}`} className="td-chip is-link" onClick={close}>
                  From {task.pathOrigin.pathTitle}
                </Link>
              )}
            </div>

            {task.startAction && (
              <div className="td-section">
                <h3>First step</h3>
                <p>{task.startAction}</p>
              </div>
            )}

            {planning && needsPlan && (
              <p className="td-planning" role="status">
                <span className="add-spinner" aria-hidden="true" /> Working out the steps…
              </p>
            )}

            {task.notes && noteParts(task.notes)?.map((part) => (
              <div key={part.label} className="td-section">
                <h3>{part.label}</h3>
                <p>{part.text}</p>
              </div>
            ))}

            {task.notes && !noteParts(task.notes) && (
              <div className="td-section">
                <h3>Notes</h3>
                <p className={`td-notes${moreNotes ? " is-open" : ""}`}>{task.notes}</p>
                {task.notes.length > 180 && (
                  <button type="button" className="td-more" onClick={() => setMoreNotes((v) => !v)}>
                    {moreNotes ? "Show less" : "Show more"}
                  </button>
                )}
              </div>
            )}

            {links.length > 0 && (
              <div className="td-section">
                <h3>Links</h3>
                <ul className="td-links">
                  {links.map((r, i) => (
                    <li key={`${r.url}-${i}`}>
                      <a href={r.url} target="_blank" rel="noreferrer">
                        {r.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <InlineAsk
              key={task.id}
              ref={askRef}
              className="td-section td-ask"
              scope={{ taskId: task.id }}
              label={`Ask about ${title}`}
              placeholder="Stuck? Ask how to start, or anything about it…"
            />
          </div>
        )
      )}
    </Sheet>
    {followUp && (
      <StepFollowUp key={`check-${followUp.task.id}`} followUp={followUp} onWhyNot={() => setFollowUp(null)} onClose={() => setFollowUp(null)} />
    )}
    </>
  );
}
