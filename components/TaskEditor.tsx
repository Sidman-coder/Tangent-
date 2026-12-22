"use client";

// Change a task's name, day, start and end, right in its sheet (beta feedback,
// Dec 2026: times were hard to change on the website). Repeating items ask
// whether the change is for this one or all of them. One Save, one Undo.

import { useEffect, useRef, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import SegmentedTabs from "@/components/ui/SegmentedTabs";
import { commitmentOf, COMMITMENT_OPTIONS } from "@/lib/task-kind";
import { isAllDayTask, isDueOnly } from "@/lib/dates";
import { isSeries, shiftedEnd, type EditScope } from "@/lib/task-edit";
import { schoolEndFromNotes } from "@/lib/schedule-slots";
import { taskEndTime } from "@/lib/task-when";
import type { Task, TaskCommitment } from "@/lib/types";

export type TaskSaved = { actionId: string | null; note: string | null };

type Props = {
  task: Task;
  /** Which field to start in: the one the student tapped. */
  focus: "title" | "time";
  onSaved: (saved: TaskSaved) => void;
  onCancel: () => void;
};

type Reply = { ok?: boolean; error?: string; saved?: boolean; lengthSaved?: boolean; actionId?: string | null };

async function post(body: unknown): Promise<Reply> {
  try {
    const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json()) as Reply;
  } catch {
    return { ok: false };
  }
}

export default function TaskEditor({ task, focus, onSaved, onCancel }: Props) {
  const untimed = isAllDayTask(task) || isDueOnly(task);
  const series = isSeries(task);
  // School and weekly commitments always have an end.
  const needsEnd = schoolEndFromNotes(task.notes) !== null;
  const [title, setTitle] = useState(task.title);
  const [date, setDate] = useState(task.date);
  const [start, setStart] = useState(untimed ? "" : task.time);
  const [end, setEnd] = useState(untimed ? "" : taskEndTime(task) ?? "");
  const [scope, setScope] = useState<EditScope>(series && needsEnd ? "all" : "one");
  const [kind, setKind] = useState<TaskCommitment>(commitmentOf(task));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (focus === "title" ? titleRef : startRef).current?.focus({ preventScroll: true });
  }, [focus]);

  const changeStart = (next: string) => {
    if (next && start && end) setEnd(shiftedEnd(start, end, next) ?? "");
    setStart(next);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    if (needsEnd && (!start || !end)) return setError("This needs a start and an end.");
    if (end && !start) return setError("Pick a start time first.");
    setSaving(true);
    // An untouched due-only or all-day item keeps its own marker; a cleared time means "any time".
    const time = start || (untimed ? undefined : "");
    const edited = await post({
      action: "edit_task",
      id: task.id,
      scope,
      ...(title !== task.title ? { title } : {}),
      ...(scope === "one" ? { date } : {}),
      ...(time !== undefined ? { time } : {}),
      endTime: end || (needsEnd ? undefined : null),
    });
    if (!edited.ok) {
      setSaving(false);
      return setError(edited.error ?? "That didn't save. Try again.");
    }
    let kindId: string | null = null;
    if (kind !== commitmentOf(task)) {
      const changed = await post({ action: "set_commitment", id: task.id, commitment: kind });
      if (!changed.ok || !changed.saved) {
        setSaving(false);
        return setError("The time saved, but the type didn't. Try again.");
      }
      kindId = changed.actionId ?? null;
    }
    setSaving(false);
    onSaved({
      actionId: edited.actionId ?? kindId,
      note: edited.lengthSaved === false ? "Saved the start. The end time can't be saved yet." : null,
    });
  };

  return (
    <form className="td-edit" onSubmit={(e) => void save(e)} aria-label={`Edit ${task.title}`}>
      <label className="td-field is-wide">
        <span>Name</span>
        <input ref={titleRef} type="text" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      {series && (
        <div className="td-scope">
          <SegmentedTabs<EditScope>
            label="Which ones to change"
            full
            value={scope}
            onChange={setScope}
            options={[
              { value: "one", label: "Just this one" },
              { value: "all", label: "Every one" },
            ]}
          />
        </div>
      )}
      <div className="td-when-fields">
        {scope === "one" && (
          <label className="td-field is-day">
            <span>Day</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        )}
        <label className="td-field">
          <span>Starts</span>
          <input ref={startRef} type="time" step={300} value={start} onChange={(e) => changeStart(e.target.value)} />
        </label>
        <label className="td-field">
          <span>Ends</span>
          <input type="time" step={300} value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      {!series && (
        <fieldset className="td-type">
          <legend>What kind of thing is it?</legend>
          <div className="td-type-options">
            {COMMITMENT_OPTIONS.map((option) => (
              <label key={option.value} className="td-type-option">
                <input type="radio" name="td-type" checked={kind === option.value} onChange={() => setKind(option.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && (
        <p className="td-edit-error" role="alert">
          {error}
        </p>
      )}
      <div className="td-edit-actions">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving} loadingLabel="Saving">
          Save
        </Button>
      </div>
    </form>
  );
}
