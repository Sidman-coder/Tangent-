"use client";

// Round 5A 2.3: Home's plan brief, beside the calendar once round 1 is placed.
// Top to bottom: the goal line; "Round 1: what you'll get this week"; a card
// per step (what, when, why, what you'll have); "What I used about you"; what
// it assumed; what happens next; Confirm / Edit / Discard; then the composer.
// The actions are the same calls as PreviewCard (usePreviewActions).

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { usePreviewActions } from "@/components/preview/usePreviewActions";
import type { ChangeSet } from "@/lib/pipeline/changeset";
import type { PreviewPayload } from "@/lib/pipeline/draft";
import { reasonLines, stepCards, whenLabel } from "@/lib/plan-steps-view";
import type { BriefView } from "@/lib/voice-handler";

/** What Confirm did, in plain words. Duplicates the server skipped are said out loud so the count never disagrees with the cards (overnight C05). */
function savedLine(created: number | undefined, shown: number): string {
  const n = created !== undefined && created >= 0 ? created : shown;
  const steps = `${n} step${n === 1 ? "" : "s"}`;
  if (n === 0) return "Nothing new to add. These were already on your calendar.";
  if (n < shown) return `Saved ${steps} of ${shown}. The rest were already on your calendar.`;
  return `Saved ${steps} to your calendar.`;
}

export default function PlanBrief({
  changeSet,
  preview,
  brief,
  goal,
  onChanged,
  onConfirmed,
  onSettled,
  onOps,
  composer,
}: {
  changeSet: ChangeSet;
  preview: PreviewPayload;
  brief: BriefView | null;
  goal: string;
  onChanged?: () => void;
  onConfirmed?: (count: number) => void;
  /** Confirmed, discarded or undone: the caller closes the workspace. */
  onSettled?: (phase: "confirmed" | "discarded" | "undone") => void;
  onOps?: (ops: ChangeSet["ops"]) => void;
  composer: ReactNode;
}) {
  const { cs, view, phase, busy, error, result, expired, confirm, discard, undo, edit } = usePreviewActions({
    changeSet,
    preview,
    onChanged,
    onOps,
    onConfirmed: () => onConfirmed?.(stepCards(cs.ops).length),
  });
  const [editing, setEditing] = useState(false);
  // Once the student changes anything, the notes about the first draft no longer apply (overnight C12).
  const [edited, setEdited] = useState(false);
  const change = (body: Parameters<typeof edit>[0]) => {
    setEdited(true);
    return edit(body);
  };
  const cards = stepCards(cs.ops, brief?.steps);
  const newPlan = cs.ops.find((o) => o.op === "create_plan");
  const goalLine = brief?.goalLine || (newPlan && "title" in newPlan ? newPlan.title : "") || goal;
  const used = brief?.used.length ? brief.used : view.factsUsed ?? [];
  const planIndex = cs.ops.findIndex((o) => o.op === "create_plan");
  const why = reasonLines(cs.assumptions, `${goalLine} ${goal}`);
  const showWhy = phase === "draft" && !editing && !edited && (used.length > 0 || why.length > 0);

  useEffect(() => {
    if (phase !== "draft") {
      setEditing(false);
      onSettled?.(phase);
    }
    // onSettled is the caller's; only the phase change matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <article className="plan-brief" aria-labelledby="plan-brief-goal">
      {editing && planIndex >= 0 ? (
        <input
          id="plan-brief-goal"
          className="plan-brief-goal plan-brief-goal-input"
          name="plan-title"
          aria-label="Plan title"
          maxLength={200}
          defaultValue={goalLine}
          disabled={busy}
          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== goalLine && void change({ type: "title", index: planIndex, title: e.target.value })}
        />
      ) : (
        <h2 id="plan-brief-goal" className="plan-brief-goal">{goalLine}</h2>
      )}

      <section aria-labelledby="plan-brief-round">
        <h3 id="plan-brief-round" className="plan-brief-h">Round 1: what you&apos;ll get this week</h3>
        <ol className="plan-brief-steps">
          {cards.map((c) => (
            <li key={`${c.index}-${c.title}`} className="plan-step-card">
              <div className="plan-step-head">
                {editing ? (
                  <input
                    className="plan-step-what plan-step-title-input"
                    name="step-title"
                    aria-label={`Title for ${c.title}`}
                    maxLength={200}
                    defaultValue={c.title}
                    disabled={busy}
                    onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.title && void change({ type: "title", index: c.index, title: e.target.value })}
                  />
                ) : (
                  <p className="plan-step-what">{c.title}</p>
                )}
                {editing && (
                  <button type="button" className="plan-step-remove" aria-label={`Remove: ${c.title}`} disabled={busy} onClick={() => void change({ type: "remove", index: c.index })}>
                    <X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>
              {editing ? (
                <div className="plan-step-edit">
                  <input name="step-date" type="date" aria-label={`Day for ${c.title}`} defaultValue={c.date} disabled={busy} onChange={(e) => e.target.value && void change({ type: "date", index: c.index, date: e.target.value })} />
                  <input name="step-time" type="time" aria-label={`Time for ${c.title}`} defaultValue={c.time} disabled={busy} onBlur={(e) => e.target.value !== c.time && void change({ type: "time", index: c.index, time: e.target.value })} />
                </div>
              ) : (
                <>
                  {c.ifThen && <p className="plan-step-ifthen">{c.ifThen}</p>}
                  <p className="plan-step-when">{whenLabel(c.date, c.time)}</p>
                </>
              )}
              {c.why && (
                <p className="plan-step-detail">
                  <span>Why</span> {c.why}
                </p>
              )}
              {c.because && (
                <p className="plan-step-detail plan-step-because">
                  <span>Because</span> {c.because}
                </p>
              )}
              {c.youllHave && (
                <p className="plan-step-detail">
                  <span>You&apos;ll have</span> {c.youllHave}
                </p>
              )}
            </li>
          ))}
        </ol>
        {brief?.dropNote && <p className="plan-brief-note">{brief.dropNote}</p>}
      </section>

      {showWhy && (
        <details className="plan-brief-why">
          <summary>Why this plan</summary>
          {used.length > 0 && (
            <section aria-labelledby="plan-brief-used">
              <h3 id="plan-brief-used" className="plan-brief-h">What I used about you</h3>
              <ul className="plan-brief-list">
                {used.slice(0, 4).map((u) => <li key={u}>{u}</li>)}
              </ul>
            </section>
          )}
          {why.length > 0 && (
            <section aria-labelledby="plan-brief-assumed">
              <h3 id="plan-brief-assumed" className="plan-brief-h">What I assumed</h3>
              <ul className="plan-brief-list">
                {why.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </section>
          )}
        </details>
      )}

      {phase === "draft" && (
        <p className="plan-brief-text">Nothing is on your calendar until you confirm. I&apos;ll check in as each step comes up; when round 1 is done, round 2 is built from what worked.</p>
      )}

      {view.likelyDuplicates.length > 0 && <p className="plan-brief-note">Probably already on your calendar, will be skipped: {view.likelyDuplicates.join(", ")}</p>}
      {error && <p className="plan-brief-error" role="alert">{error}</p>}

      {phase === "draft" ? (
        <div className="plan-brief-actions">
          <Button variant="primary" onClick={() => void confirm()} loading={busy} loadingLabel="Adding to your calendar">
            Confirm
          </Button>
          <Button variant="secondary" onClick={() => setEditing((v) => !v)} disabled={busy} aria-pressed={editing}>
            {editing ? "Done editing" : "Edit"}
          </Button>
          <Button variant="ghost" onClick={() => void discard()} disabled={busy}>
            Discard
          </Button>
        </div>
      ) : (
        <div className="plan-brief-done" role="status">
          {phase === "confirmed" ? (
            <>
              <Check size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="plan-brief-done-text">
                <strong>{savedLine(result?.created, cards.length)}</strong>
                {cards[0] && <> First up: {cards[0].title}, {whenLabel(cards[0].date, cards[0].time)}.</>}
              </span>
              <Link className="plan-brief-done-link" href="/calendar">View in Calendar</Link>
              <Button variant="ghost" size="sm" onClick={() => void undo()} disabled={busy}>
                Undo
              </Button>
            </>
          ) : (
            <span>{phase === "undone" ? "Undone. Nothing was added." : expired ? "This draft expired. Ask again for a fresh one." : "Discarded. Nothing was added."}</span>
          )}
        </div>
      )}

      <div className="plan-brief-composer">{composer}</div>
    </article>
  );
}
