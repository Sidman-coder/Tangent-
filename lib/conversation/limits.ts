// Round 8: the days and hours a student rules out bind the first reply too, not
// only the plan. Pure (limits.test.ts). Unclear sentences are left alone.

import { afterClock, daysLabel, daysOf, hardDays, hardNever, latestEndFrom, statedDays } from "../plan-constraints";

type Limits = { blocked: number[]; after: number[]; latest: number | null };

const ALL = [0, 1, 2, 3, 4, 5, 6];
const DAY = /\b(weekends?|weekdays|weeknights|(?:sun|mon|tues|wednes|thurs|fri|satur)days?)\b/gi;
const daysIn = (s: string) => Array.from(new Set(Array.from(s.matchAll(DAY)).flatMap((m) => daysOf(m[1]))));

/** The only days a message allows: "only free on weekends, plus lunch on Wednesdays"
 *  allows Wednesday too, and "weeknights I can only do 45 minutes" is a length. */
function onlyDays(msg: string): number[] {
  const out: number[] = [];
  for (const s of msg.split(/[.;!?\n]+/)) {
    const text = s.replace(/\bonly\s+(?:(?:do|have|get|spare|manage|study|work)\s+)?(?:(?:like|about|around|maybe)\s+)*(?:an?\s+|\d|half)/gi, " ");
    const hard = hardDays(text);
    if (hard.length) out.push(...hard, ...daysIn(s));
  }
  return Array.from(new Set(out.length ? [...out, ...statedDays(msg)] : []));
}

/** What the student's own messages rule out. A day they later offer, or ask about, is open again. */
function limitsOf(own: readonly string[]): Limits {
  let blocked: number[] = [];
  const after = ALL.map(() => 0);
  let latest: number | null = null;
  for (const msg of own) {
    const never = hardNever(msg);
    const only = onlyDays(msg).filter((d) => !never.includes(d));
    if (only.length) blocked = ALL.filter((d) => !only.includes(d));
    else {
      const asked = (msg.match(/[^.!?\n]*\?/g) ?? []).flatMap(daysIn);
      const open = [...statedDays(msg), ...asked];
      blocked = blocked.filter((d) => !open.includes(d));
    }
    blocked = Array.from(new Set([...blocked, ...never]));
    for (const a of afterClock(msg)) for (const d of a.days) after[d] = a.start;
    latest = latestEndFrom(msg) ?? latest;
  }
  return { blocked: blocked.length >= 7 ? [] : blocked, after, latest };
}

const openDays = (l: Limits, named: number[] = []) => {
  const pool = named.length ? named : ALL;
  return pool.filter((d) => !l.blocked.includes(d));
};
const earliest = (l: Limits, named: number[] = []) => {
  const days = openDays(l, named);
  return days.length ? Math.min(...days.map((d) => l.after[d])) : 0;
};
const clock = (min: number) => `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, "0")} ${min % 1440 >= 720 ? "PM" : "AM"}`;

/** The limits in words for the talk prompt, or "" when they named none. */
export function limitsNote(own: readonly string[]): string {
  const l = limitsOf(own);
  const lines: string[] = [];
  if (l.blocked.length) lines.push(`Days that work: ${daysLabel(openDays(l))}. Days that are out: ${daysLabel(l.blocked)}.`);
  if (earliest(l)) lines.push(`Nothing before ${clock(earliest(l))}.`);
  if (l.latest !== null && l.latest < 1440) lines.push(`Nothing after ${clock(l.latest)}.`);
  if (!lines.length) return "";
  return `LIMITS THEY STATED:\n${lines.join(" ")}\nNever suggest, hint at, or ask about using time outside these limits, not even as a backup.`;
}

const NO = /\b(?:no|not|never|without|skip|avoid|out|off)\b|n['’]t\b|\b(?:keep|leave)(?:ing)?\s+(?:your\s+|the\s+)?(?:weekends?|weekdays|\w+days?)\s+(?:free|clear|open)\b/i;
const EVENT = /(?<!practice\s)\b(?:test|exam|final|midterm|quiz|presentation|recital|tryouts?|audition|interview|race|wedding|shower|competition|tournament|concert|game|meet|shift|party|deadline)(?:['’]s|\s+(?:is|are|falls|lands|comes|on|starts))\b|\b(?:due|deadline)\b/i;
const OTHER_CLOCK = /\b(?:school|class|practice|rehearsal|work|shift|bell)\b[^.]{0,20}\b(?:ends?|starts?|begins?|runs?|gets?|until|till|out)\b/i;
const TIMES = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?:\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?)?\s*(am|pm|a\.m\.|p\.m\.)/gi;

/** Every clock time a sentence names, in minutes. */
function timesIn(s: string): number[] {
  const at = (h: string, m: string | undefined, ap: string) => ((Number(h) % 12) + (/^p/i.test(ap) ? 12 : 0)) * 60 + Number(m ?? 0);
  return Array.from(s.matchAll(TIMES)).flatMap((m) => {
    const end = m[6];
    if (!m[4]) return [at(m[1], m[2], m[3] ?? end)];
    const last = at(m[4], m[5], end);
    let first = at(m[1], m[2], m[3] ?? end);
    if (!m[3] && first > last) first = (first + 720) % 1440;
    return [first, last];
  });
}

/** True when a sentence offers time the student ruled out. */
function breaks(sentence: string, l: Limits): boolean {
  const s = sentence.replace(/\bhold(?:ing)?\s+off\b/gi, " ");
  if (NO.test(s) || EVENT.test(s)) return false;
  const named = daysIn(s);
  if (named.some((d) => l.blocked.includes(d)) && (named.length < 7 || /weekend/i.test(s))) return true;
  if (OTHER_CLOCK.test(s)) return false;
  const start = earliest(l, named);
  if (start >= 720 && /\bmornings?\b|\bbefore\s+school\b/i.test(s)) return true;
  return timesIn(s).some((t) => t < start || (l.latest !== null && t > l.latest));
}

/** A reply without the sentences that offer time the student ruled out; never emptied. */
export function keepLimits(text: string, own: readonly string[]): string {
  const l = limitsOf(own);
  if (!l.blocked.length && !l.after.some(Boolean) && l.latest === null) return text;
  const out: string[] = [];
  let cut = false;
  for (const line of text.split("\n")) {
    const parts = line.split(/(?<=[.!?])\s+/);
    const kept = parts.filter((p) => !p.trim() || !breaks(p, l));
    if (kept.length === parts.length) { out.push(line); continue; }
    cut = true;
    if (kept.length && kept.join("").trim()) out.push(kept.join(" "));
  }
  if (!cut) return text;
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() || text;
}
