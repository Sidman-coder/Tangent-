// Run with `npm test`. Round 6 (item 2): busy times and deadlines typed in a
// request are read in code, from the sims' exact sentences (2026-11-22).
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try { return next(`${specifier}.ts`, context); } catch { /* fall through */ }
    }
    return next(specifier, context);
  },
});

const H = (h: number, m = 0) => h * 60 + m;

void (import("./plan-constraints") as Promise<typeof import("./plan-constraints")>).then(
  ({ busyWindows, deadlineFrom, planConstraints, daysOf, latestEndFrom, deadlineNote, deadlineFromNotes, busyDays, statedDays, statedWindows, fitDays, studentSide }) => {
    test("Round 7b: Tangent's own replies are never the student's rules", () => {
      const chat = [
        "User: Can you make sure it works around soccer on Tuesday and Thursday? Evenings are my best time to run.",
        "Assistant: Tuesdays and Thursdays are soccer, so the runs go on Mon, Wed and Sat, with evenings as your main window.",
        "- Round 1 (this week): three short runs on Mon, Wed and Sat evenings.",
        "User: Sounds good, that works for me.",
      ].join("\n");
      assert.deepEqual(busyDays(studentSide(chat)).sort(), [2, 4]);
      assert.ok(!studentSide(chat).includes("Mon, Wed and Sat"));
      assert.equal(studentSide("ound 1: runs on Wed.\nUser: I have soccer Tuesday."), "I have soccer Tuesday.", "a cut-off start has no known speaker");
      assert.equal(studentSide("How round 1 went: I have soccer Tuesday."), "How round 1 went: I have soccer Tuesday.", "no speakers: unchanged");
    });
    test("Priya: the bakery shifts are busy, and the essay deadline is Jan 5", () => {
      const c = planConstraints("ED II supplemental essay #1 draft, need it ready before Jan 5. I work at the bakery Wed 4-9pm and Sat-Sun 8am-2pm", "2026-11-23");
      assert.deepEqual(c.busy, [
        { weekday: 3, start: H(16), end: H(21), label: "bakery shifts" },
        { weekday: 6, start: H(8), end: H(14), label: "bakery shifts" },
        { weekday: 0, start: H(8), end: H(14), label: "bakery shifts" },
      ]);
      assert.deepEqual(c.deadline, { date: "2027-01-05", label: "the deadline" });
      const e2n = planConstraints(
        "ED II application due Jan 5: Common App essay (650 words), 2 supplementals, teacher rec still pending. I work at the bakery Wed 4-9pm and Sat-Sun 8am-2pm",
        "2026-11-23"
      );
      assert.equal(e2n.busy.length, 3);
      assert.equal(e2n.deadline?.date, "2027-01-05");
    });

    test("Leo: 'test Friday' is the deadline, said on a Monday", () => {
      assert.deepEqual(deadlineFrom("Algebra 2 test Friday on exponentials and logs, need to study but I'm also editing Sunday's video", "2026-11-23"), {
        date: "2026-11-27",
        label: "your test",
      });
      assert.equal(deadlineFrom("Algebra test Friday, need to get ready, and I still have to film and edit Sunday's video", "2026-11-23")?.date, "2026-11-27");
      assert.equal(busyWindows("Algebra 2 test Friday on exponentials and logs").length, 0);
    });

    test("Maya: debate Tue 3:30-5, nothing after 11pm, final Thu Dec 17", () => {
      const c = planConstraints(
        "the final is Thu Dec 17 not tomorrow. spread study sessions over the weeks before it, not tue 3:30-5 (debate) and nothing after 11pm",
        "2026-11-22"
      );
      assert.deepEqual(c.busy, [{ weekday: 2, start: H(15, 30), end: H(17), label: "debate" }]);
      assert.equal(c.latestEnd, H(23));
      assert.deepEqual(c.deadline, { date: "2026-12-17", label: "your final" });
      assert.ok(c.avoid.some((w) => w.weekday === 2 && w.start === H(15, 30) && w.end === H(17)));
      assert.equal(c.avoid.filter((w) => w.start === H(23)).length, 7);
      assert.equal(deadlineFrom("AP Chem final is Thu Dec 17. make me a study plan before it", "2026-11-22")?.date, "2026-12-17");
    });

    test("other wordings: soccer Mon–Fri, Tue and Thu, weekends; a time to use is not busy", () => {
      assert.equal(busyWindows("soccer Mon–Fri 3:30–5:30, help me plan my robotics build").length, 5);
      assert.deepEqual(
        busyWindows("I have chess club Tue and Thu 4-5:30pm").map((w) => [w.weekday, w.label]),
        [
          [2, "chess club"],
          [4, "chess club"],
        ]
      );
      assert.deepEqual(daysOf("weekends"), [6, 0]);
      assert.deepEqual(daysOf("Sat-Sun"), [6, 0]);
      assert.deepEqual(daysOf("mon to wed"), [1, 2, 3]);
      assert.deepEqual(busyWindows("study tue 3:30-5 and work on essay wed 4-5"), []);
      assert.deepEqual(busyWindows("I'm free sat 10-12"), []);
      assert.equal(latestEndFrom("no sessions past 9:30"), H(21, 30));
    });

    test("Round 7 Phase 4: busy days without a time, the days and hours they said work", () => {
      // The 5K student's own words (eval transcript after-0, 2026-11-30).
      const words = "3 days a week is what I can do. Soccer's Tuesday and Thursday after school, so I'd be doing the runs on other days.\nYeah, my shins get sore sometimes, and I can only run in the evenings since mornings are impossible. Can the plan account for that?\nEvening runs on Mon/Wed/Fri works for me.";
      assert.deepEqual(busyDays(words), [2, 4]);
      assert.deepEqual(statedDays(words), [1, 3, 5]);
      assert.deepEqual(statedWindows(words), [{ start: H(19), end: H(22) }]);
      assert.deepEqual(busyDays("I work Saturdays"), [6]);
      assert.deepEqual(busyDays("soccer Mon–Fri 3:30–5:30"), [], "a busy time with hours is a window, not a whole day");
      assert.deepEqual(busyDays("test Friday, study Tue and Thu"), []);
      assert.deepEqual(statedDays("my test is Friday"), [], "a deadline day isn't a session day");
      assert.deepEqual(statedDays("weekends work best for me"), [6, 0]);
      assert.deepEqual(statedWindows("weeknights after dinner"), [{ start: H(19), end: H(22) }]);
      assert.deepEqual(statedWindows("mornings before school are best"), [{ start: H(6), end: H(9) }]);
      assert.deepEqual(statedWindows("not a morning person"), [{ start: H(15), end: H(22) }], "no mornings: after school or evening");
      assert.deepEqual(statedWindows("Soccer's Tuesday after school"), null, "a busy activity's time isn't a preference");
      assert.equal(statedWindows("help me learn guitar"), null);
      // Round 7b FIX 5 (r7b-1, 5k): "work best" read as a job, so a run landed at 9:30 AM.
      assert.deepEqual(statedWindows("Evenings after school work best for me"), [{ start: H(15), end: H(18) }, { start: H(19), end: H(22) }]);
      assert.deepEqual(statedWindows("evenings work for me"), [{ start: H(19), end: H(22) }]);
      assert.equal(statedWindows("I work evenings"), null, "a job is busy, not a preference");
      const c = planConstraints(words, "2026-11-30");
      assert.deepEqual(c.busyDays, [2, 4]);
      assert.deepEqual(c.days, [1, 3, 5]);
    });

    test("Round 7 Phase 4: fitDays moves round dates onto the days that work, never past the last day", () => {
      // Mon Nov 30 .. Sun Dec 6.
      assert.deepEqual(fitDays(["2026-11-30", "2026-12-03", "2026-12-06"], { only: [1, 3, 5], never: [2, 4] }, "2026-12-06"), ["2026-11-30", "2026-12-02", "2026-12-04"]);
      assert.deepEqual(fitDays(["2026-11-30", "2026-12-01", "2026-12-03"], { only: [], never: [2, 4] }, "2026-12-06"), ["2026-11-30", "2026-12-02", "2026-12-04"]);
      // Not enough allowed days before the last day: keep what fits, then the originals.
      assert.deepEqual(fitDays(["2026-11-30", "2026-12-01"], { only: [1], never: [] }, "2026-12-03"), ["2026-11-30", "2026-12-01"]);
      assert.deepEqual(fitDays(["2026-11-30"], { only: [], never: [] }, "2026-12-06"), ["2026-11-30"]);
    });

    test("Round 7 Phase 4: a race, a wedding or a fair on a date is the deadline", () => {
      assert.deepEqual(deadlineFrom("The charity 5K is April 18 and I want to run the whole thing.", "2026-11-30"), { date: "2027-04-18", label: "your 5k" });
      assert.equal(deadlineFrom("the wedding is June 13 next year", "2026-11-30")?.date, "2027-06-13");
      assert.equal(deadlineFrom("science fair is March 5", "2026-11-30")?.date, "2027-03-05");
    });

    test("deadlines: none in the past, none without an exam or due word; notes round-trip", () => {
      assert.equal(deadlineFrom("plan my week", "2026-11-23"), null);
      assert.equal(deadlineFrom("from Dec 28 to Jan 4 I want to learn chess", "2026-11-23"), null);
      assert.equal(deadlineFrom("my essay is due Mon", "2026-11-23")?.date, "2026-11-30");
      assert.equal(deadlineFrom("bio quiz tomorrow", "2026-11-23")?.date, "2026-11-24");
      const d = { date: "2026-12-17", label: "your final" };
      assert.deepEqual(deadlineFromNotes(`Goal: ace it\n${deadlineNote(d)}`), d);
    });

    test("Round 7 Phase 4 loop 2: weekdays plus a Saturday keeps both; one day's morning is not every day's", () => {
      const sat = "I can do about 30 min on weekdays and 2 hrs Saturday morning, so roughly 4 to 5 hours a week.";
      assert.deepEqual(statedDays(sat), [1, 2, 3, 4, 5, 6]);
      assert.equal(statedWindows(sat), null);
      assert.deepEqual(statedWindows("about 40 minutes on weeknights after dinner, and weekends are free."), [{ start: H(19), end: H(22) }]);
      assert.deepEqual(daysOf("weeknights"), [1, 2, 3, 4, 5]);
    });

    test("Round 7 loop 3 (D62): the sims' after-2 words", () => {
      // Wedding: the days come before the activity.
      const wed = "Mon/Wed/Fri I've got school and swim practice till 6, so those are basically out. Weekends are mostly free.";
      assert.deepEqual(busyDays(wed), [1, 3, 5]);
      // SAT: a length on a day offers it; "packed with school and practice" takes the after-school block.
      const sat = "About 30 min on weekdays, and 2 hours Saturday morning. Weekdays are mostly packed with school and practice, so that's what I can actually do.";
      assert.deepEqual(statedDays(sat), [1, 2, 3, 4, 5, 6]);
      assert.deepEqual(planConstraints(sat, "2026-11-30").avoid.filter((w) => w.start === H(15)).map((w) => [w.weekday, w.end]), [[1, H(18)], [2, H(18)], [3, H(18)], [4, H(18)], [5, H(18)]]);
      // "the SAT in March … It's Saturday, March 13": the dated mention wins.
      assert.equal(deadlineFrom("get ready for the SAT in March\nMid March. It's Saturday, March 13.", "2026-11-30")?.date, "2027-03-13");
      assert.equal(deadlineFrom("get ready for the SAT in March", "2026-11-30")?.date, "2027-03-01");
      // Calc: "a week from this friday", said on Monday Nov 30.
      assert.equal(deadlineFrom("I have a Calculus BC test. the test is a week from this friday.", "2026-11-30")?.date, "2026-12-11");
      assert.equal(deadlineFrom("bio test friday", "2026-11-30")?.date, "2026-12-04");
      // Unchanged: an evening preference is not a taken day.
      assert.deepEqual(busyDays("Evening runs on Mon/Wed/Fri works for me."), []);
      assert.deepEqual(busyDays("Saturday I study"), []);
    });

    test("Round 7 loop 4 (D66): 'weekends are free' offers the weekend", () => {
      assert.deepEqual(statedDays("Weekends are free."), [6, 0]);
      // Calc after-3: weeknights plus free weekends is every day, so no day is ruled out.
      assert.deepEqual(statedDays("For time, I can do about 40 minutes on weeknights after dinner. Weekends are free."), []);
      // Wedding after-3: the same sentence names school and swim, so only the busy days count.
      const wed = "For my schedule, I've got school and swim practice Mon/Wed/Fri until 6, so weekends are mostly free.";
      assert.deepEqual(statedDays(wed), []);
      assert.deepEqual(busyDays(wed), [1, 3, 5]);
    });
  }
);
