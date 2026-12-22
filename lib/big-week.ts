// Big week: when several exams and due dates land together, Home says so, lists
// them, and offers to move the flexible work that isn't for them (beta
// feedback, Dec 2026: a student stopped opening Tangent during midterms). Pure,
// so Home and the server give one answer.

import { isDueOnly } from "./dates";
import { isDatedExam } from "./exam-title";
import { isOnboardingSchoolTask } from "./school-block";
import { isDeadline } from "./task-kind";
import { addDaysYMD } from "./time";
import { canMoveStep, planDeadlineCap, rebuild, type StepMove } from "./today-steps";
import type { Task } from "./types";

/** Today and the six days after it. */
export const BIG_WEEK_DAYS = 7;
/** Days past the crunch to try first for a moved step. */
const NEAR_DAYS = 6;

export type BigWeek = {
  /** What the week is about, soonest first. */
  anchors: Task[];
  exams: number;
  /** The last anchor's day. */
  until: string;
};

type Context = Parameters<typeof rebuild>[3];

/** Work toward something graded. Never moved out of the way, whatever it's for. */
const STUDY = /\b(study|studying|review|revise|prep|prepare|practice|practise|flashcards?|notes|outline|essay|homework|hw|problem set|pset|lab)\b/i;

const FILLER = new Set(["test", "exam", "final", "finals", "midterm", "quiz", "unit", "chapter", "week", "with", "from", "that", "this", "part", "about", "the", "and", "for"]);

function words(title: string): Set<string> {
  return new Set((title.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !FILLER.has(w)));
}

/** "chem" and "chemistry" are the same subject. */
const stem = (w: string) => w.slice(0, 4);

const QUIZ = /\bquiz(?:zes)?\b/i;

/** Null on an ordinary week. A student with Canvas has five or six things due
 *  most weeks, so big means two real exams (three counting quizzes), an exam on
 *  top of four other due dates, or eight due dates. */
export function bigWeek(tasks: readonly Task[], today: string): BigWeek | null {
  const last = addDaysYMD(today, BIG_WEEK_DAYS - 1);
  const anchors = tasks
    .filter((t) => !t.completed && t.date >= today && t.date <= last && !isOnboardingSchoolTask(t))
    .filter((t) => isDatedExam(t.title) || isDeadline(t) || isDueOnly(t))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(isDatedExam(b.title)) - Number(isDatedExam(a.title)) || a.time.localeCompare(b.time));
  const tested = anchors.filter((t) => isDatedExam(t.title));
  const exams = tested.filter((t) => !QUIZ.test(t.title)).length;
  if (exams < 2 && tested.length < 3 && !(exams === 1 && anchors.length >= 5) && anchors.length < 8) return null;
  return { anchors, exams, until: anchors[anchors.length - 1].date };
}

/** Flexible steps in the crunch that aren't for any of its exams or due dates. */
export function lightenable(tasks: readonly Task[], week: BigWeek, today: string): Task[] {
  const plans = new Set(week.anchors.map((t) => t.planId).filter(Boolean));
  const about = new Set(Array.from(words(week.anchors.map((t) => t.title).join(" "))).map(stem));
  const after = addDaysYMD(week.until, 1);
  return tasks.filter((t) => {
    if (!canMoveStep(t) || t.date < today || t.date > week.until) return false;
    if (isDatedExam(t.title) || STUDY.test(t.title)) return false;
    if (t.planId) {
      if (plans.has(t.planId)) return false;
      // Its project is due before the crunch ends, or right after: leave it.
      const cap = planDeadlineCap(tasks, t.planId, today);
      if (cap !== null && cap < after) return false;
    }
    return !Array.from(words(t.title)).some((w) => about.has(stem(w)));
  });
}

/** Moves those steps past the crunch. One Undo puts them all back. */
export function planLighten(tasks: Task[], ctx: Context): { moves: StepMove[]; until: string } | null {
  const week = bigWeek(tasks, ctx.now.date);
  if (!week) return null;
  const chosen = new Set(lightenable(tasks, week, ctx.now.date).map((t) => t.id));
  if (chosen.size === 0) return { moves: [], until: week.until };
  return { moves: rebuild(tasks, (t) => chosen.has(t.id), addDaysYMD(week.until, 1), ctx, NEAR_DAYS), until: week.until };
}
