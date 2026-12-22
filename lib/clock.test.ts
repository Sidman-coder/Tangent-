import test from "node:test";
import assert from "node:assert/strict";

type Mod = typeof import("./clock");

void (import("./clock.ts" as string) as Promise<Mod>).then(({ clockMinutes, dayForTime, fixHalf, likelyMeant, settleTime, statedClock, statedClocks }) => {
const span = (s: string) => {
  const c = statedClock(s);
  return c ? `${c.start}${c.end ? `-${c.end}` : ""}` : null;
};

test("a student's 4:30 to 6:30 is the afternoon, however it's written", () => {
  for (const s of [
    "robotics 4:30 to 6:30",
    "robotics 4:30-6:30 every tuesday and thursday",
    "robotics every tuesday 4:30 to 6:30",
    "I have robotics from 4:30 to 6:30",
    "robotics on mondays from 4:30 till 6:30 pm",
    "robotics club 4:30pm to 6:30pm every monday",
    "robotics tomorrow 4:30 – 6:30",
    "robotics 16:30 to 18:30",
  ]) assert.equal(span(s), "16:30-18:30", s);
});

test("ranges that cross noon, and a morning that says so", () => {
  assert.equal(span("work 8 to 2 on saturdays"), "08:00-14:00");
  assert.equal(span("lunch shift 11-1pm friday"), "11:00-13:00");
  assert.equal(span("i work sat 8am-2pm"), "08:00-14:00");
  assert.equal(span("practice 4pm to 6"), "16:00-18:00");
  assert.equal(span("morning run 6:30 to 7:15"), "06:30-07:15");
  assert.equal(span("soccer 5-7 on wednesdays"), "17:00-19:00");
  assert.equal(span("free between 4 and 6"), "16:00-18:00");
});

test("single times", () => {
  assert.equal(span("robotics tomorrow at 4:30"), "16:30");
  assert.equal(span("dentist at 4 tomorrow"), "16:00");
  assert.equal(span("zoom at 9:15"), "09:15");
  assert.equal(span("call mom tonight at 9:15"), "21:15");
  assert.equal(span("wake up 6:45"), "06:45");
  assert.equal(span("train at 04:30"), "04:30");
  assert.equal(span("dentist 3pm"), "15:00");
  assert.equal(span("meet at noon"), "12:00");
});

test("numbers that aren't a clock are left alone", () => {
  for (const s of ["read chapters 4 to 6", "problems 1-20", "study 2 to 3 hours", "AP Lang essay", "do 3 sets", "unit 4-6 review friday", "meet on 12/16", "due 2026-12-21", "read 4 to 6", "SAT practice test"]) {
    assert.equal(span(s), null, s);
  }
});

test("two different times are nobody's single answer", () => {
  assert.equal(statedClock("bio at 3pm and chem at 5pm"), null);
  assert.equal(statedClocks("bio at 3pm and chem at 5pm").length, 2);
});

test("length of a range, and the time a student rarely means", () => {
  assert.equal(clockMinutes(statedClock("robotics 4:30 to 6:30")), 120);
  assert.equal(clockMinutes(statedClock("robotics at 4:30")), null);
  assert.equal(likelyMeant("04:30"), "16:30");
  assert.equal(likelyMeant("06:30"), null);
  assert.equal(likelyMeant("16:30"), null);
});

test("a time with no day is today while it's ahead, else tomorrow, never dropped", () => {
  assert.equal(dayForTime({ date: "2026-12-21", minutes: 9 * 60 }, "16:30"), "2026-12-21");
  assert.equal(dayForTime({ date: "2026-12-31", minutes: 20 * 60 }, "16:30"), "2027-01-01");
});

test("what the student said beats a model's time", () => {
  assert.deepEqual(settleTime("I have robotics from 4:30 to 6:30", "08:00"), { time: "16:30", durationMin: 120 });
  assert.deepEqual(settleTime("bio at 3pm and chem at 5pm", "05:00"), { time: "17:00", durationMin: null });
  assert.deepEqual(settleTime("gym in the morning", "7:00"), { time: "07:00", durationMin: null });
  assert.deepEqual(settleTime("gym", "nonsense"), { time: null, durationMin: null });
  assert.equal(fixHalf("robotics 4:30 to 6:30, then buy glue", "04:30"), "16:30");
  assert.equal(fixHalf("robotics 4:30 to 6:30, then buy glue", "19:00"), "19:00");
});
});
