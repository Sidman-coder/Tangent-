// Sample data for the development-only previews in app/dev/*. Never imported
// by app code.

import type { AppState } from "@/lib/types";

function ymd(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const t = (id: string, title: string, day: number, time: string, extra: Record<string, unknown> = {}) => ({
  id, title, date: ymd(day), time, completed: false, ...extra,
});

export const SAMPLE_STATE = {
  user: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, displayName: "Juann", onboardedAt: "2026-10-01", preferences: {} },
  plans: [{ id: "p1", title: "Robotics", description: "Intake arm for regionals\nBrief — Deadline: Nov 30 · Hours per week: 4\nAssumed — 45 min sessions · After school on weekdays", taskIds: [], color: "green", createdAt: "", taskCount: 6 }],
  tasks: [
    t("1", "Physics lab writeup", 1, "23:59", { source: "canvas", kind: "school" }),
    t("2", "Study for APUSH quiz", 0, "17:00", { kind: "personal", startAction: "Open chapter 7 and skim the headings" }),
    t("3", "Robotics CAD: intake arm", 3, "16:00", { kind: "academic-ec", planId: "p1" }),
    t("4", "Buy poster board", 5, "12:00", { kind: "personal" }),
    t("5", "Calc problem set 4.3", 6, "23:59", { source: "canvas", kind: "school" }),
    t("6", "Email Dr. Chann about the booth", 0, "09:00", { kind: "academic-ec" }),
    t("7", "Soccer practice", 2, "16:30", { kind: "side-ec", recurring: { enabled: true, frequency: "weekly", parentId: "rec_soccer" } }),
    t("8", "Chem test review", 4, "19:00", { kind: "personal", calendarId: "cal_school" }),
    t("9", "Robotics: order servo motors", 1, "15:00", { kind: "academic-ec", planId: "p1" }),
    t("10", "Dentist", 8, "10:00", { kind: "personal" }),
    t("11", "Robotics: sketch the intake arm", -2, "16:00", { kind: "academic-ec", planId: "p1", completed: true }),
    t("12", "Test the servo travel", 9, "16:30", { kind: "academic-ec", planId: "p1" }),
    t("13", "Practice the regionals run", 18, "16:00", { kind: "academic-ec", planId: "p1" }),
    // Round 5A 4.3: a range task with a length, so the previews show a span.
    t("14", "Science fair poster", 1, "18:00", { kind: "personal", durationMin: 90, endDate: ymd(3) }),
  ],
  calendars: [],
  events: [],
  weeklyPlan: [],
  lastVoiceCommand: null,
  lastVoiceResponse: null,
} as unknown as AppState;
/** /dev/app/calendar-dense: busy days like a real Canvas week (review
 *  2026-11-28), so the month view's "+N more" and clipping can be checked. */
export const DENSE_STATE = {
  ...SAMPLE_STATE,
  tasks: [
    ...SAMPLE_STATE.tasks,
    ...[2, 3, 4, 5, 6, 7].map((n) => t(`d${n}`, `Week 14 practice set ${n} with a longer title`, 2, "23:59", { source: "canvas", kind: "school" })),
    ...[1, 2, 3, 4].map((n) => t(`e${n}`, `Frankenstein timed writing part ${n}`, 4, "23:59", { source: "canvas", kind: "school" })),
    t("f1", "Woodshop tool chart", 8, "08:00", { kind: "school" }),
    t("f2", "Unit 3 binder check", 8, "23:59", { source: "canvas", kind: "school" }),
    t("f3", "MATHCOUNTS", 8, "09:30", { kind: "academic-ec" }),
  ],
} as unknown as AppState;

/** /dev/app/today-big: midterms week, with two steps that slipped (beta
 *  feedback, Dec 2026). */
export const BIG_WEEK_STATE = {
  ...SAMPLE_STATE,
  tasks: [
    t("b1", "Chem midterm", 2, "09:00", { source: "canvas", kind: "school" }),
    t("b2", "Calc BC midterm", 4, "10:30", { source: "canvas", kind: "school" }),
    t("b3", "Lit essay final draft", 3, "23:59", { source: "canvas", kind: "school" }),
    t("b4", "World reading log", 4, "23:59", { source: "canvas", kind: "school" }),
    t("b5", "CSP create task check-in", 4, "23:59", { source: "canvas", kind: "school" }),
    t("b6", "Study for chem: redox practice", 0, "23:30", { kind: "personal", commitment: "flexible" }),
    t("b7", "Buy poster board", 1, "16:00", { kind: "personal", commitment: "flexible" }),
    t("b8", "Sketch the intake arm", 2, "16:00", { kind: "academic-ec", planId: "p1", commitment: "flexible" }),
    t("b9", "Order servo motors", -1, "15:00", { kind: "academic-ec", planId: "p1", commitment: "flexible" }),
    t("b10", "Clean up the wiring diagram", -2, "15:00", { kind: "academic-ec", planId: "p1", commitment: "flexible" }),
    t("b11", "Email Dr. Chann about the booth", 0, "08:00", { kind: "personal", completed: true }),
    t("b12", "Read Hamlet act 3", 0, "17:00", { kind: "personal", commitment: "flexible", completed: true }),
  ],
} as unknown as AppState;

/** /dev/app/today-new: a student's first look at Home, nothing added yet. */
export const NEW_STATE = { ...SAMPLE_STATE, tasks: [], plans: [] } as unknown as AppState;
