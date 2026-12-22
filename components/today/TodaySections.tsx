"use client";

// The day in the order it happens: Morning, Afternoon, Evening, Late night,
// then Anytime. Only parts with something in them show, and rows run in time
// order with their project's name underneath, so one task never sits under
// three headings (Dec 2026 declutter). The Now line marks where you are while
// something is still ahead. When nothing is left today, the next step is a
// Next up card and Coming up starts folded, so it isn't shown twice. What
// slipped is its own card above this (SlippedCard).

import { Fragment, useState } from "react";
import { AnimatePresence } from "motion/react";
import { ChevronRight, Infinity as AnytimeIcon, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import GroupHeader from "@/components/ui/GroupHeader";
import { formatTaskDay } from "@/lib/task-when";
import { DAY_PARTS, nextAhead, nothingOnDay, nowLine, type DayPart, type TodayGroups } from "@/lib/today-sections";
import type { Plan, Task } from "@/lib/types";
import TodayRow, { type TodayRowActions } from "./TodayRow";
import NextUpCard from "./NextUpCard";
import StarterCard from "./StarterCard";

const PART_ICONS: Record<DayPart, typeof Sun> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Sunset,
  night: Moon,
  anytime: AnytimeIcon,
};

type Props = TodayRowActions & {
  groups: TodayGroups;
  plans: readonly Plan[];
  now: Date;
  today: string;
  timezone: string;
  busyTaskId: string | null;
  questionTaskIds: ReadonlySet<string>;
  /** The row whose split preview should open (the "Too big" answer to "why not today?"). */
  splitTaskId?: string | null;
  onSplitAsked?: () => void;
  /** Nothing has ever been added: show what to try instead of two empty lists. */
  brandNew?: boolean;
  /** Your week and Tangent's questions: after today, before the days ahead. */
  afterDay?: React.ReactNode;
  /** A view tab (School, Projects, Personal) is hiding today's other tasks:
   *  the empty state names the tab and offers All instead of "Nothing planned". */
  filtered?: { label: string; onShowAll: () => void } | null;
};

function NowRule({ now, timezone }: { now: Date; timezone: string }) {
  const label = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: timezone });
  return (
    <div className="today-now" role="separator" aria-label={`Now, ${label}`} suppressHydrationWarning>
      <span className="today-now-dot" aria-hidden="true" />
      <span className="today-now-time" suppressHydrationWarning>{label}</span>
    </div>
  );
}

export default function TodaySections({ groups, plans, now, today, timezone, busyTaskId, questionTaskIds, splitTaskId, onSplitAsked, afterDay, brandNew = false, filtered, ...actions }: Props) {
  const [comingOpen, setComingOpen] = useState(() => !(nothingOnDay(groups) && nextAhead(groups)));
  const [toggled, setToggled] = useState<Partial<Record<DayPart, boolean>>>({});
  const comingCount = groups.comingUp.reduce((n, day) => n + day.tasks.length, 0);
  const nowBefore = nowLine(groups, now, timezone).before;

  // A step's project, or the Tangent it came from.
  const nameOf = new Map(
    groups.parts.flatMap((g) => g.blocks).flatMap((b) => (b.kind === "project" ? b.tasks.map((t) => [t.id, plans.find((p) => p.id === b.planId)?.title ?? b.title] as const) : []))
  );

  const row = (task: Task) => (
    <Fragment key={task.id}>
      {nowBefore === task.id && <NowRule now={now} timezone={timezone} />}
      <TodayRow
        task={task}
        plans={plans}
        now={now}
        today={today}
        timezone={timezone}
        busy={busyTaskId === task.id}
        hasQuestions={questionTaskIds.has(task.id)}
        projectName={nameOf.get(task.id)}
        askSplit={splitTaskId === task.id}
        onSplitAsked={onSplitAsked}
        {...actions}
      />
    </Fragment>
  );

  const rows = (list: readonly Task[]) => (
    <div className="today-rows">
      <AnimatePresence initial={false}>{list.map(row)}</AnimatePresence>
    </div>
  );

  const nothingToday = nothingOnDay(groups);
  const nextStep = nextAhead(groups);
  const timed = groups.parts.filter((g) => g.part !== "anytime");
  const anytime = groups.parts.find((g) => g.part === "anytime");

  if (brandNew) {
    return (
      <div className="today-sections">
        <StarterCard />
        {afterDay}
      </div>
    );
  }

  return (
    <div className="today-sections">
      {nothingToday ? (
        <>
          {nextStep ? (
            <NextUpCard
              task={nextStep}
              plans={plans}
              now={now}
              today={today}
              timezone={timezone}
              busy={busyTaskId === nextStep.id}
              onDone={actions.onDone}
              onNotToday={actions.onNotToday}
            />
          ) : filtered ? (
            // Review 2026-11-28: the Projects tab, remembered from last time,
            // said "Nothing planned today" under "4 left today" in the greeting.
            <EmptyState
              icon={<Sun size={20} strokeWidth={1.75} aria-hidden="true" />}
              title={`Nothing in ${filtered.label} today.`}
              action={
                <button type="button" className="today-calm-action" onClick={filtered.onShowAll}>
                  Show everything
                </button>
              }
            >
              The rest of today is under All.
            </EmptyState>
          ) : (
            <EmptyState icon={<Sun size={20} strokeWidth={1.75} aria-hidden="true" />} title="Nothing planned today.">Say what&apos;s coming up above and I&apos;ll plan it.</EmptyState>
          )}
        </>
      ) : (
        <>
          {timed.map((group) => {
            if (group.tasks.length === 0) return null;
            const meta = DAY_PARTS.find((p) => p.id === group.part)!;
            const Icon = PART_ICONS[group.part];
            const collapsed = toggled[group.part] ?? group.open === 0;
            return (
              <section key={group.part} className="today-section today-part" aria-label={meta.label}>
                <GroupHeader
                  variant="time"
                  as="h2"
                  title={meta.label}
                  icon={<Icon size={16} strokeWidth={1.75} aria-hidden="true" />}
                  count={collapsed ? group.tasks.length : undefined}
                  collapsed={collapsed}
                  onToggle={() => setToggled((t) => ({ ...t, [group.part]: !collapsed }))}
                />
                {!collapsed && rows(group.tasks)}
              </section>
            );
          })}
          {anytime && anytime.tasks.length > 0 && (
            <section className="today-section today-part is-anytime" aria-label="Anytime today">
              <GroupHeader
                variant="time"
                as="h2"
                title="Anytime today"
                icon={<AnytimeIcon size={16} strokeWidth={1.75} aria-hidden="true" />}
                count={(toggled.anytime ?? anytime.open === 0) ? anytime.tasks.length : undefined}
                collapsed={toggled.anytime ?? anytime.open === 0}
                onToggle={() => setToggled((t) => ({ ...t, anytime: !(t.anytime ?? anytime.open === 0) }))}
              />
              {!(toggled.anytime ?? anytime.open === 0) && rows(anytime.tasks)}
            </section>
          )}
        </>
      )}

      {afterDay}

      <section className="today-section" aria-labelledby="coming-up-title">
        <h2 id="coming-up-title" className="today-section-head">
          <button type="button" className="today-section-toggle" aria-expanded={comingOpen} onClick={() => setComingOpen((o) => !o)}>
            Coming up <span className="today-section-count">{comingCount}</span>
            <ChevronRight size={15} aria-hidden="true" className={comingOpen ? "is-open" : undefined} />
          </button>
        </h2>
        {comingOpen &&
          (comingCount === 0 ? (
            <p className="today-section-empty">Nothing in the next 7 days.</p>
          ) : (
            groups.comingUp.map((day) => (
              <div key={day.date} className="today-day">
                <h3 className="today-day-head">{formatTaskDay(day.date, now, timezone)}</h3>
                <div className="today-rows">{day.tasks.map(row)}</div>
              </div>
            ))
          ))}
      </section>
    </div>
  );
}
