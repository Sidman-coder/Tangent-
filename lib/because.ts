// Overnight 2, Phase 3: "Because you said…". Each plan step's reason already
// points at what it leaned on (the brief's why_ref: a fact by id, a day in the
// week, or the topic). This turns that pointer into the fact itself, in the
// student's terms: "you said you focus best at night", "Soccer ends at 5:30 PM
// on Tue, Nov 17". It rides on the step as a BECAUSE: note line
// (lib/note-parts.ts), so the brief card, task detail and the Calendar day
// panel all show it. Pure.

import { formatTime12 } from "./dates";
import { taskEndTime } from "./task-when";
import type { WhyRef } from "./ai/plan-guard";
import { usSchoolHolidays } from "./holidays";

type Fact = { id: string; text: string };
type DayTask = {
  title: string;
  date: string;
  time?: string | null;
  notes?: string | null;
  completed?: boolean;
  kind?: string | null;
  recurring?: { enabled?: boolean } | null;
};

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTH[m - 1]} ${d}`;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** "You focus best at night." → "you said you focus best at night"; "I'm in band" → "you said you're in band". */
export function saidLine(fact: string): string {
  // Overnight 2 (3.4 live): a round-review answer is stored as
  // `<project> round 1, asked "<question>": <answer>` (lib/round-review.ts).
  // Quoted whole, the brief showed the app's own record. Say the answer.
  const review = fact.trim().match(/^(.+?) round (\d+), asked "[^"]*": (.+)$/);
  if (review) return `you said “${clip(review[3].trim().replace(/[.!]+$/, ""), 80)}” in your ${clip(review[1].trim(), 48)} round ${review[2]} review`;
  const t = clip(fact.trim().replace(/[.!]+$/, ""), 140);
  if (!t) return "";
  const second = t
    .replace(/^I'm\b/i, "you're")
    .replace(/^I am\b/i, "you are")
    .replace(/^I\b/, "you")
    .replace(/^My\b/i, "your");
  if (/^(you|your|you're)\b/i.test(second)) return `you said ${second.charAt(0).toLowerCase()}${second.slice(1)}`;
  // Round 7 loop 3 (D63): a saved fact is Tangent's wording of what they said,
  // so it never goes in quote marks as if verbatim; quotes are for their own words (the said kind).
  return `you mentioned: ${t}`;
}

/** What was on that day: "Soccer ends at 5:30 PM on Tue, Nov 17" or "Tue, Nov 17 is free on your calendar". */
export function calendarLine(date: string, tasks: readonly DayTask[]): string {
  const day = dayLabel(date);
  // Overnight 2 (R2-L2): on Thanksgiving the step said "School ends at 3:00 PM"
  // next to a why that said school is closed. A holiday wins over class blocks.
  const holiday = usSchoolHolidays(Number(date.slice(0, 4))).find((h) => h.date === date);
  if (holiday) return `${day} is ${holiday.name}, so most schools are closed`;
  const onDay = tasks
    .filter((t) => !t.completed && t.date === date)
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
  if (onDay.length === 0) return `${day} is free on your calendar`;
  // Overnight 2 (AI-JUDGMENT-1 #5): the earliest timed item was often a stray
  // to-do ("Find club rules… ends at 8:05 AM"). A fixed thing the day is built
  // around (a class, practice, a shift) explains the slot; the latest one wins.
  const isTimed = (t: DayTask) => Boolean(t.time && t.time !== "23:59");
  const fixed = onDay.filter((t) => isTimed(t) && (t.kind === "school" || t.kind === "commitment" || t.recurring?.enabled));
  const timed = fixed[fixed.length - 1] ?? onDay.find(isTimed) ?? onDay[0];
  const name = clip(timed.title.trim(), 48);
  const end = timed.time && timed.time !== "23:59" ? taskEndTime({ time: timed.time, notes: timed.notes ?? undefined }) : null;
  const what = end
    ? `${name} ends at ${formatTime12(end)}`
    : timed.time && timed.time !== "23:59"
      ? `${name} is at ${formatTime12(timed.time)}`
      : `${name} is due`;
  const more = onDay.length > 1 ? `, plus ${onDay.length - 1} more` : "";
  return `${what} on ${day}${more}`;
}

const STOP = new Set("about after again also because been before being could does doing done from have having into just like more most much only other over same some such than that their them then there these they this those very want what when where which while will with would your yours you're".split(" "));
const contentWords = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP.has(w))
      .map((w) => w.replace(/(?:ing|ed|es|s)$/, "")),
  );
/** A fact about when they work best explains a time slot on any step. */
const WHEN_THEY_WORK = /\b(?:morning|mornings|night|nights|evening|evenings|afternoon|afternoons|after school|weekends?|before school)\b/i;

/** Review 2026-11-28: a portfolio plan's polish step said "Because you said
 *  you prefer to start studying early rather than waiting", and its first step
 *  cited "you want to start a robotics team". A fact is shown only when it's
 *  about this step or goal (shares a real word), or says when they work best. */
export function factFitsStep(fact: string, about: string, step: string = about): boolean {
  if (WHEN_THEY_WORK.test(fact)) return true;
  // A trait is judged on the step alone: the goal names the whole project.
  if (TRAITS.some((t) => t.fact.test(fact) && t.step.test(step))) return true;
  const mine = contentWords(about);
  return Array.from(contentWords(fact)).some((w) => mine.has(w));
}

/** Round 7: how they work, their comfort and their personality explain a step
 *  only when the step is the kind of thing that trait governs ("shy on camera"
 *  explains a voiceover reel, never a hashtag list). Each trait: what the fact
 *  says, and the steps it fits. */
const WORK_STEP = /\b(?:study|studying|practi[cs]e|review|learn|drill|quiz|flashcards?|problems?|notes|read|write|writing|draft|code|coding|build|session|set|outline|essay|memori[sz]e)\b/i;
const TRAITS: { fact: RegExp; step: RegExp }[] = [
  // How they learn best.
  {
    fact: /\b(?:learn|learns|remember|understand|get it|stick)\w*\b.*\b(?:best|better|most)\b|\b(?:visual learner|hands[- ]on|by doing|by teaching|flashcards?|practice problems|videos?|explaining it|out loud)\b/i,
    step: /\b(?:study|practi[cs]e|review|learn|drill|quiz|flashcards?|problems?|notes|read|watch|video|explain|teach|memori[sz]e|unit|chapter)\b/i,
  },
  // Focus and session shape.
  {
    fact: /\b(?:short (?:sessions|bursts|blocks)|long (?:sessions|blocks)|focus|focused|distract\w*|attention|phone|breaks?|pomodoro|burn(?:ed|t)? out|tired|procrastinat\w*|put(?:ting)? (?:it|things) off|last[- ]minute|get started|starting is)\b/i,
    step: WORK_STEP,
  },
  // Being on camera, being seen, speaking up.
  {
    fact: /\b(?:camera|on video|filming|selfies?|my face|shy|introvert\w*|nervous|anxious|awkward|public speaking|speaking up|talking to (?:people|strangers|adults)|stage fright|outgoing|extrovert\w*|love (?:talking|people|performing))\b/i,
    step: /\b(?:film|filming|record|video|reel|tiktok|story|stories|post|photo|selfie|voiceover|on camera|present|presentation|speech|toast|talk|call|email|message|text|ask|recruit|pitch|meet|meeting|interview|introduce|invite|announce|perform)\b/i,
  },
  // Perfectionism and pace.
  {
    fact: /\b(?:perfectionist|perfect|overthink\w*|second[- ]guess\w*|rush\w*|careless|slow|fast worker|work fast|messy first)\b/i,
    step: /\b(?:draft|first version|rough|outline|polish|edit|revise|finish|submit|check|proofread|test|timed|practice)\b/i,
  },
];

/**
 * The fact a step's reason used, in the student's terms, or "" when there is
 * nothing concrete to show (no pointer, a fact id that isn't known, or, when
 * `about` (the step and its goal) is given, a fact that isn't about them).
 */
export function becauseLine(ref: WhyRef | null | undefined, facts: readonly Fact[], tasks: readonly DayTask[], about?: string, step?: string): string {
  if (!ref) return "";
  if (ref.kind === "fact") {
    const fact = facts.find((f) => f.id === ref.ref);
    if (!fact || (about !== undefined && !factFitsStep(fact.text, about, step ?? about))) return "";
    return saidLine(fact.text);
  }
  if (ref.kind === "calendar") return /^\d{4}-\d{2}-\d{2}$/.test(ref.ref) ? calendarLine(ref.ref, tasks) : "";
  // Round 7 3.1: "Since you said…" from this conversation (the guard checked
  // the quote is theirs); shown only when it bears on this step.
  if (ref.kind === "said") {
    if (about !== undefined && !factFitsStep(ref.ref, about, step ?? about)) return "";
    // Their exact words, quoted: rewording a fragment ("my face" → "your face") half-way reads wrong.
    const quote = clip(ref.ref.trim().replace(/[.!]+$/, ""), 80);
    return quote ? `you said “${quote}”` : "";
  }
  // Round 7 Phase 4 (D57): a topic pointer only restates the goal ("you asked
  // about “help me learn guitar”") or names a topic they never raised. Neither
  // is a reason, so a topic shows nothing; facts, their words and the calendar do.
  return "";
}
