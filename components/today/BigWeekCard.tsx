"use client";

// The big week, at the top of Home: every exam and due date with how far off
// it is, and one button that moves what isn't for them (lib/big-week.ts).

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import Button from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import { openTask } from "@/components/TaskDetail";
import { splitCourse } from "@/lib/course";
import type { BigWeek } from "@/lib/big-week";
import { isDatedExam } from "@/lib/exam-title";
import { daysBetweenYMD } from "@/lib/time";
import type { Task } from "@/lib/types";

const HIDDEN_KEY = "tangent-big-week-hidden";
const SHOWN = 3;

function dayName(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long" });
}

function away(ymd: string, today: string): string {
  const days = daysBetweenYMD(today, ymd);
  return days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${dayName(ymd).slice(0, 3)} · ${days} days`;
}

type Props = {
  week: BigWeek;
  today: string;
  /** The steps the button would move; empty hides it. */
  movable: Task[];
  onLighten: () => Promise<boolean>;
};

export default function BigWeekCard({ week, today, movable, onLighten }: Props) {
  const [hidden, setHidden] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      setHidden(window.localStorage.getItem(HIDDEN_KEY));
    } catch {}
  }, []);
  // Hiding lasts until this crunch is over.
  if (hidden !== null && hidden >= week.until) return null;

  const hide = () => {
    setHidden(week.until);
    try {
      window.localStorage.setItem(HIDDEN_KEY, week.until);
    } catch {}
  };
  const lighten = async () => {
    setBusy(true);
    await onLighten();
    setBusy(false);
  };

  const count = week.anchors.length;
  const by = week.until === today ? "today" : `by ${dayName(week.until)}`;
  const shown = all ? week.anchors : week.anchors.slice(0, SHOWN);
  const names = movable.slice(0, 2).map((t) => t.title).join(", ") + (movable.length > 2 ? ` and ${movable.length - 2} more` : "");

  return (
    <section className="home-focus" aria-labelledby="big-week-title">
      <header className="home-focus-head">
        <h2 id="big-week-title">
          Big week: {count} thing{count === 1 ? "" : "s"} due {by}
        </h2>
        <IconButton label="Hide this week's list" noTooltip icon={<X size={16} strokeWidth={1.75} aria-hidden="true" />} onClick={hide} />
      </header>
      <ul className="home-focus-list">
        {shown.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => openTask(t.id)}>
              <span className={isDatedExam(t.title) ? "is-exam" : undefined}>{splitCourse(t).title}</span>
              <time dateTime={t.date}>{away(t.date, today)}</time>
            </button>
          </li>
        ))}
      </ul>
      {count > SHOWN && (
        <button type="button" className="home-focus-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : `Show all ${count}`}
        </button>
      )}
      {movable.length > 0 && (
        <div className="home-focus-foot">
          <p>
            {movable.length} other step{movable.length === 1 ? "" : "s"} can wait: {names}.
          </p>
          <Button variant="soft" size="sm" loading={busy} loadingLabel="Moving" onClick={() => void lighten()}>
            Move {movable.length === 1 ? "it" : "them"} past {dayName(week.until)}
          </Button>
        </div>
      )}
    </section>
  );
}
