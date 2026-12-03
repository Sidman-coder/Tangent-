// Round 6 (item 5): a recurring busy time the student mentions ("I work at the
// bakery Wed 4-9pm and Sat-Sun 8am-2pm", "soccer Mon-Fri 3:30-5:30") becomes
// one offer: "Add bakery shifts as busy time?" → Yes / Not now. Yes saves it
// as a commitment through the existing path (lib/commitments.ts, `cmt_`
// series), so every later plan and capture keeps out of it. Nothing is added
// without the tap. Pure; safe in the client.

import { busyWindows, type BusyWindow } from "./plan-constraints";
import { MAX_BLOCKS, MAX_COMMITMENTS, type Commitment, type CommitmentKind, type TimeBlock } from "./commitments";

export type BusyOffer = {
  /** What it is, as the student said it: "bakery shifts", "soccer practice". */
  label: string;
  commitment: Commitment;
};

const WORK = /\b(?:shifts?|work|job|jobs|babysit\w*|volunteer\w*)\b/i;
const PRACTICE =
  /\b(?:practice|rehearsals?|games?|meets?|team|debate|soccer|basketball|football|volleyball|baseball|softball|tennis|hockey|lacrosse|wrestling|swimming|track|cross country|band|orchestra|choir|robotics|club)\b/i;
const LESSONS = /\b(?:lessons?|tutoring)\b/i;

function kindOf(label: string): CommitmentKind {
  if (WORK.test(label)) return "work";
  if (LESSONS.test(label)) return "lessons";
  if (PRACTICE.test(label)) return "practice";
  return "other";
}

function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** True when a saved commitment already keeps this window busy (same day, overlapping time). */
function covered(w: BusyWindow, existing: readonly Commitment[]): boolean {
  return existing.some((c) =>
    c.blocks.some((b) => b.days.includes(w.weekday) && minutesOf(b.start) < w.end && w.start < minutesOf(b.end))
  );
}

/** The one busy-time offer for what the student typed, or null. */
export function busyOffer(text: string, existing: readonly Commitment[] = []): BusyOffer | null {
  if (existing.length >= MAX_COMMITMENTS) return null;
  // "busy time" means the sentence never said what it is ("not tue 3-5"): too vague to save as a commitment.
  const named = busyWindows(text).filter((w) => w.label !== "busy time");
  const label = named[0]?.label;
  if (!label) return null;
  const windows = named.filter((w) => w.label === label);
  if (windows.every((w) => covered(w, existing))) return null;
  // Same hours on several days are one block: "Sat-Sun 8am-2pm" → days [6, 0].
  const blocks: TimeBlock[] = [];
  for (const w of windows) {
    const start = hhmm(w.start);
    const end = hhmm(w.end);
    const same = blocks.find((b) => b.start === start && b.end === end);
    if (same) {
      if (!same.days.includes(w.weekday)) same.days.push(w.weekday);
    } else blocks.push({ days: [w.weekday], start, end });
  }
  return {
    label,
    commitment: {
      kind: kindOf(label),
      name: label.charAt(0).toUpperCase() + label.slice(1),
      repeat: { kind: "weekly" },
      blocks: blocks.slice(0, MAX_BLOCKS).map((b) => ({ ...b, days: [...b.days].sort((x, y) => x - y) })),
    },
  };
}

/** The offer's question: "Add bakery shifts as busy time?" */
export function busyOfferQuestion(o: BusyOffer): string {
  return `Add ${o.label} as busy time?`;
}

const REPEATS = /\b(?:every|each|weekly|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|weekdays|weeknights|weekends)\b/i;
const WORK_TO_DO = /\b(?:due|study|studying|finish|write|essay|homework|hw|project|test|exam|quiz|prep|prepare|review|plan)\b/i;

/** Review 2026-11-28: "soccer practice every wednesday 5-7pm" is only a
 *  recurring busy time. The busy-time offer handles it; it isn't a goal to
 *  plan (it built a one-step "Round 1" project). True when the message is a
 *  repeating, named time window and asks for no work. */
export function isRecurringBusyOnly(text: string, existing: readonly Commitment[] = []): boolean {
  if (!REPEATS.test(text) || WORK_TO_DO.test(text)) return false;
  return busyOffer(text, existing) !== null;
}

/** Bug bash K8: the reply for a message that is only a repeating busy time,
 *  wherever it was typed and whatever turn it is: the busy-time offer shows
 *  under it, and nothing is saved or planned. Null when it should go on as
 *  usual: they asked for a plan, or it answers one of Tangent's questions. */
export function busyOnlyReply(input: { text: string; planThis: boolean; answering: boolean }): { ok: true; action: "chat_reply"; message: string } | null {
  if (input.planThis || input.answering || !isRecurringBusyOnly(input.text)) return null;
  return { ok: true, action: "chat_reply", message: "That sounds like a regular commitment. Add it as busy time and I'll keep every plan out of it." };
}
