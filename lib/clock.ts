// The one way Tangent reads a clock time a student typed or said (beta
// feedback, Dec 2026: robotics "4:30 to 6:30" was saved in the morning).
//
// Every entry path used to read times its own way: quick capture took "4:30" as
// 04:30, a range made it give up, and then a model's guess was saved as is.
// They all come here now. No AI, no imports, safe in the client.
//
// With no AM or PM, a student means the afternoon for 1:00 to 7:59 ("practice
// at 4:30") and the clock as written for 8 to 12, unless the words say
// otherwise ("morning run at 6", "tonight at 9"). A leading zero ("04:30") or
// an hour past 12 is a 24-hour time and is kept.

export type StatedClock = {
  /** "HH:MM", 24-hour. */
  start: string;
  /** "HH:MM" when a range was given, else null. */
  end: string | null;
  /** Where the words sit in the text, so a title can drop them. */
  index: number;
  length: number;
};

const H = String.raw`(\d{1,2})(?::([0-5]\d))?`;
const AP = String.raw`(?:\s*(am|pm|a\.m\.?|p\.m\.?|a|p)(?![a-z]))?`;
const RANGE = new RegExp(String.raw`(?<![\w:/.-])(?:from\s+|between\s+|at\s+)?${H}${AP}\s*(?:-|–|—|to|until|till?|and)\s*${H}${AP}(?![\d:/%-])`, "gi");
const SINGLE_AP = new RegExp(String.raw`(?<![\w:/.-])(?:at\s+|by\s+|around\s+|from\s+)?${H}\s*(am|pm|a\.m\.?|p\.m\.?)(?![a-z])`, "gi");
const SINGLE_COLON = /(?<![\w:/.-])(?:at\s+|by\s+|around\s+|from\s+)?(\d{1,2}):([0-5]\d)(?![\d:])/gi;
const SINGLE_AT = /\bat\s+(\d{1,2})(?=\s*$|\s*[,.!;]|\s+(?:on|today|tomorrow|tonight|this|next|every|each|in|for|with|mon|tue|wed|thu|fri|sat|sun))/gi;
const NOON = /\b(?:at\s+)?(noon|midday|midnight)\b/gi;

const MORNING = /\b(?:morning|mornings|breakfast|sunrise|wake|wakeup|waking|before school|zero period)\b/i;
const EVENING = /\b(?:tonight|evening|evenings|night|nights|dinner)\b/i;
/** "ch 4 to 6", "problems 1-20": numbers that count something, not a clock. */
const COUNTED = /\b(?:ch|chapters?|pages?|pp?|problems?|questions?|qs?|exercises?|units?|sections?|lessons?|weeks?|days?|grades?|sets?|reps?|levels?|parts?|steps?|numbers?|#|vs|score[ds]?)\.?\s*#?$/i;
const COUNTED_AFTER = /^\s*(?:hours?|hrs?|minutes?|mins?|days?|weeks?|months?|pages?|problems?|questions?|people|points?|times|reps?|sets?|miles?|km|%)\b/i;
const WHEN_NEAR = /\b(?:from|between|at)\s*$|\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?s?\b|\b(?:today|tomorrow|tonight|daily|every|weekdays|weekends|weeknights|morning|afternoon|evening|after school)\b/i;

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;

function half(ap: string | undefined): "am" | "pm" | null {
  const c = ap?.trim().toLowerCase()[0];
  return c === "a" ? "am" : c === "p" ? "pm" : null;
}

/** Minutes since midnight for one written time, or null when it isn't one. */
function read(rawHour: string, rawMin: string | undefined, ap: "am" | "pm" | null, text: string): number | null {
  const h = Number(rawHour);
  const m = Number(rawMin ?? 0);
  if (h > 23 || m > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    return ((h % 12) + (ap === "pm" ? 12 : 0)) * 60 + m;
  }
  if (h > 12 || h === 0 || (rawHour.length === 2 && rawHour[0] === "0")) return h * 60 + m;
  if (MORNING.test(text)) return (h % 12) * 60 + m + (h === 12 ? 720 : 0);
  if (EVENING.test(text) && h >= 5 && h < 12) return (h + 12) * 60 + m;
  return (h < 8 ? h + 12 : h) * 60 + m;
}

/** "4:30 to 6:30" → 16:30–18:30, "11-1pm" → 11:00–13:00, "8 to 2" → 08:00–14:00. */
export function readRange(h1: string, m1: string | undefined, ap1: string | undefined, h2: string, m2: string | undefined, ap2: string | undefined, text = ""): { start: number; end: number } | null {
  const a = half(ap1);
  const b = half(ap2);
  let end = read(h2, m2, b, text);
  let start = read(h1, m1, a ?? b, text);
  if (start === null || end === null) return null;
  // "4pm to 6": the end is after the start.
  if (a && !b && end <= start && end + 720 < 1440) end += 720;
  // "11-1pm", "8 to 2": the start is the earlier half of the day.
  if (!a && start >= end && start >= 720 && start - 720 < end) start -= 720;
  if (!a && !b && end <= start && end + 720 < 1440) end += 720;
  if (end <= start || end - start > 12 * 60) return null;
  return { start, end };
}

/** Every clock time or range the text names, in order, ranges counted once. */
export function statedClocks(text: string): StatedClock[] {
  const out: StatedClock[] = [];
  const taken = (i: number, len: number) => out.some((c) => i < c.index + c.length && c.index < i + len);
  for (const m of Array.from(text.matchAll(RANGE))) {
    const index = m.index ?? 0;
    const plain = !m[2] && !m[5] && !m[3] && !m[6];
    const before = text.slice(0, index);
    const lead = /^(?:from|between|at)\s/i.test(m[0]);
    if (COUNTED.test(before) || COUNTED_AFTER.test(text.slice(index + m[0].length))) continue;
    // "between 4 and 6" is a range; "4 and 6" isn't.
    if (/\sand\s/i.test(m[0]) && !/^between\s/i.test(m[0])) continue;
    // Two bare numbers ("read 4 to 6") need something nearby that says when.
    if (plain && !lead && !WHEN_NEAR.test(text)) continue;
    const r = readRange(m[1], m[2], m[3], m[4], m[5], m[6], text);
    if (r) out.push({ start: hhmm(r.start), end: hhmm(r.end), index, length: m[0].length });
  }
  const add = (index: number, length: number, min: number | null) => {
    if (min !== null && !taken(index, length)) out.push({ start: hhmm(min), end: null, index, length });
  };
  for (const m of Array.from(text.matchAll(SINGLE_AP))) add(m.index ?? 0, m[0].length, read(m[1], m[2], half(m[3]), text));
  for (const m of Array.from(text.matchAll(SINGLE_COLON))) add(m.index ?? 0, m[0].length, read(m[1], m[2], null, text));
  for (const m of Array.from(text.matchAll(NOON))) add(m.index ?? 0, m[0].length, m[1].toLowerCase() === "midnight" ? 0 : 720);
  for (const m of Array.from(text.matchAll(SINGLE_AT))) add(m.index ?? 0, m[0].length, read(m[1], undefined, null, text));
  return out.sort((a, b) => a.index - b.index);
}

/** The one time (or range) the student named, or null when they named none or
 *  several. What they said beats whatever a model returns. */
export function statedClock(text: string): StatedClock | null {
  const all = statedClocks(text);
  return all.length === 1 ? all[0] : null;
}

/** Whole minutes a stated range lasts, or null for a single time. */
export function clockMinutes(c: Pick<StatedClock, "start" | "end"> | null): number | null {
  if (!c?.end) return null;
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return min(c.end) - min(c.start);
}

/** The other half of the day, when a time is one a student rarely means:
 *  12:00 to 5:59 AM → the same clock time in the afternoon. Null otherwise. */
export function likelyMeant(time: string): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m || Number(m[1]) >= 6) return null;
  return `${pad(Number(m[1]) + 12)}:${m[2]}`;
}

/** A model's time, checked against the student's own words. A time they said
 *  always wins, with its length when they gave a range. When they named several
 *  (two events in one line), the model's pick must be one of them, and a pick
 *  that is one of them in the wrong half of the day is put right. */
export function settleTime(text: string, modelTime: string | null | undefined): { time: string | null; durationMin: number | null } {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(modelTime ?? "");
  const given = m && Number(m[1]) < 24 ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
  const said = statedClocks(text);
  if (said.length === 1) return { time: said[0].start, durationMin: clockMinutes(said[0]) };
  if (said.length > 1 && given) {
    const flipped = `${pad((Number(given.slice(0, 2)) + 12) % 24)}:${given.slice(3)}`;
    const hit = said.find((c) => c.start === given) ?? said.find((c) => c.start === flipped);
    if (hit) return { time: hit.start, durationMin: clockMinutes(hit) };
  }
  return { time: given, durationMin: null };
}

/** For a model that adds several things from one message: its own time, moved
 *  to the half of the day the student meant when only that is wrong. */
export function fixHalf(text: string, time: string | null): string | null {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return time;
  const flipped = `${pad((Number(time.slice(0, 2)) + 12) % 24)}:${time.slice(3)}`;
  const starts = statedClocks(text).map((c) => c.start);
  return !starts.includes(time) && starts.includes(flipped) ? flipped : time;
}

/** The day for a time given without one: today while it is still ahead, else
 *  tomorrow, the way anyone says "robotics at 4:30". */
export function dayForTime(now: { date: string; minutes: number }, time: string): string {
  const at = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  if (at > now.minutes) return now.date;
  const d = new Date(`${now.date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
