// Bug bash K18: "no school Friday" is a day off the student states. Pure, so
// the chat route can take that day's School block off without a model call.

import { currentInstant, getUserToday, resolveRelativeDate, ymdFromParts } from "./time";

const SAYS_NO_SCHOOL =
  /\b(?:no school|school(?:'s| is)? (?:off|closed|cancell?ed)|(?:day )?off (?:from |of )?school|school holiday)\b(?! (?:work|stuff|tonight|today work|assignments?|projects?))/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_DAY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/i;
const SLASH = /\b(\d{1,2})\/(\d{1,2})\b/;

/** The date a "no school …" statement names, or null (a question, no day, or other school talk). */
export function statedNoSchoolDay(text: string, tz: string, at: Date = currentInstant()): string | null {
  const s = text.trim();
  if (!SAYS_NO_SCHOOL.test(s) || /\?\s*$/.test(s) || /^(?:is|are|do|does|will|when|what)\b/i.test(s)) return null;
  const today = getUserToday(tz, at);
  const nextYearIfPast = (y: number, m: number, d: number) => {
    const date = ymdFromParts(y, m - 1, d);
    return date < today ? ymdFromParts(y + 1, m - 1, d) : date;
  };
  const year = Number(today.slice(0, 4));
  const md = MONTH_DAY.exec(s);
  if (md) return nextYearIfPast(year, MONTHS.indexOf(md[1].slice(0, 3).toLowerCase()) + 1, Number(md[2]));
  const sl = SLASH.exec(s);
  if (sl && Number(sl[1]) <= 12 && Number(sl[2]) <= 31) return nextYearIfPast(year, Number(sl[1]), Number(sl[2]));
  return resolveRelativeDate(s, tz, at);
}
