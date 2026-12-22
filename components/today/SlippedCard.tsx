"use client";

// What didn't happen, and one button that finds it a new time. This is the
// thing Tangent does that a calendar doesn't, so it sits above the day instead
// of in a quiet corner (it replaces "Catch up" and "Fresh start").

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "motion/react";
import { RotateCcw } from "lucide-react";
import Button from "@/components/ui/Button";
import { canMoveStep } from "@/lib/today-steps";
import type { Task } from "@/lib/types";

type Props = {
  /** Steps Tangent can move. */
  slipped: number;
  /** The one step's name, when only one slipped. */
  only: string | null;
  /** Everything past due, including what has a fixed date. */
  pastDue: Task[];
  older: number;
  row: (task: Task) => React.ReactNode;
  onMove: () => Promise<boolean>;
};

export default function SlippedCard({ slipped, only, pastDue, older, row, onMove }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const total = pastDue.length + older;
  // Overdue work with a set date (a Canvas assignment) is never only behind "See what".
  const fixed = pastDue.filter((t) => !canMoveStep(t)).length;
  if (slipped === 0 && total === 0) return null;
  const move = async () => {
    setBusy(true);
    await onMove();
    setBusy(false);
  };
  return (
    <section id="past-due" className="home-slipped" aria-labelledby="slipped-title" tabIndex={-1}>
      <div className="home-slipped-bar">
        <RotateCcw size={18} strokeWidth={1.75} aria-hidden="true" />
        <div className="home-slipped-copy">
          <h2 id="slipped-title">{slipped > 0 ? (only ? `“${only}” slipped` : `${slipped} steps slipped`) : `${total} past due`}</h2>
          <p>
            {slipped > 0 && fixed > 0 && <strong>{fixed} more past due. </strong>}
            {slipped > 0 ? `It happens. Tangent can fit ${slipped === 1 ? "it" : "them"} into the days ahead.` : "The date is set, so these are yours to finish."}
          </p>
        </div>
        <div className="home-slipped-actions">
          {pastDue.length > 0 && (
            <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? "Hide" : "See what"}
            </Button>
          )}
          {slipped > 0 && (
            <Button variant="soft" size="sm" loading={busy} loadingLabel="Finding new times" onClick={() => void move()}>
              {slipped === 1 ? "Find a new time" : "Find new times"}
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="today-rows">
          <AnimatePresence initial={false}>{pastDue.map(row)}</AnimatePresence>
        </div>
      )}
      {(open || pastDue.length === 0) && older > 0 && (
        <Link href="/calendar" className="today-section-more">
          +{older} older on your calendar
        </Link>
      )}
    </section>
  );
}
