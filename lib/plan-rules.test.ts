// Round 8 Step 2 (slips 1-3): the times and days a student names are rules the
// placer keeps, and a plan that runs longer than its week says so.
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
const WEEK = [1, 2, 3, 4, 5];
const MON = "2026-12-07";

void Promise.all([
  import("./plan-constraints") as Promise<typeof import("./plan-constraints")>,
  import("./placement-check") as Promise<typeof import("./placement-check")>,
  import("./load") as Promise<typeof import("./load")>,
]).then(([{ planConstraints, fitHard, ruleWindows, pickedTimesNote, stretchNote, daysLabel }, { checkPlacement }, { spreadSessions, DEFAULT_CAPACITY, DEFAULT_PLACEMENT_RULES }]) => {
  const now = { date: MON, minutes: H(10) };
  const wd = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const cons = (s: string) => planConstraints(s, MON);

  test("slip 2: 'only' days are read as hard days", () => {
    assert.deepEqual(cons("I'm only free weekdays after 4").hardDays, WEEK);
    assert.deepEqual(cons("weekdays only").hardDays, WEEK);
    assert.deepEqual(cons("weekends only please").hardDays, [6, 0]);
    assert.deepEqual(cons("I'm only free on weekends").hardDays, [6, 0]);
    assert.deepEqual(cons("i can only do it on saturday mornings").hardDays, [6]);
    assert.deepEqual(cons("I have a test Friday and I'm only free on weekends").hardDays, [6, 0]);
  });

  test("live check: 'after 6 on those days' is only for the days just named", () => {
    const c = cons("School and swim practice are Mon/Wed/Fri until 6, so I'm pretty much only free after 6 on those days. Weekends are mostly open.");
    assert.deepEqual(c.after, [{ days: [1, 3, 5], start: H(18) }]);
    assert.deepEqual(cons("I'm free after 6 most days").after, [{ days: [0, 1, 2, 3, 4, 5, 6], start: H(18) }]);
  });

  test("live check: 'next Friday' said on a Thursday is not tomorrow", () => {
    const on = (today: string, t: string) => planConstraints(t, today).deadline?.date;
    assert.equal(on("2026-12-03", "Help me get ready for my history quiz next Friday"), "2026-12-11");
    assert.equal(on("2026-12-03", "I have a quiz this Friday"), "2026-12-04");
    assert.equal(on("2026-12-03", "I have a quiz Friday"), "2026-12-04");
    assert.equal(on("2026-12-03", "my quiz is a week from next Friday"), "2026-12-18");
    assert.equal(on(MON, "history quiz next Friday"), "2026-12-11");
  });

  test("slip 2: sentences that only sound like day rules are left alone", () => {
    for (const s of ["I only have practice on weekdays", "I only work Saturdays", "my only test is Friday", "I'm free Saturday", "weekends work best for me", "only 20 minutes a day"]) {
      assert.deepEqual(cons(s).hardDays, [], s);
    }
  });

  test("slip 2: 'not on weekends' is a hard no; a loose 'not' isn't", () => {
    assert.deepEqual(cons("not on weekends").hardNever, [6, 0]);
    assert.deepEqual(cons("I can't do Sundays").hardNever, [0]);
    for (const s of ["I don't have practice on Fridays", "I can't wait till Saturday", "I don't know if Friday works", "not until Friday", "no test Friday"]) {
      assert.deepEqual(cons(s).hardNever, [], s);
    }
  });

  test("loop 3: 'Saturday mornings I can do 2 hours' keeps Saturday steps in the morning", () => {
    const c = (t: string) => planConstraints(t, "2026-12-07").avoid.filter((a) => a.weekday === 6);
    assert.ok(c("Weekdays I can do about 30 minutes, and Saturday mornings I can do like 2 hours.").some((a) => a.start <= 12 * 60 + 15 && a.end === 24 * 60));
    assert.deepEqual(c("Saturday mornings are hard for me."), []);
    assert.deepEqual(c("I have work Saturday mornings.").filter((a) => a.end === 24 * 60), []);
    assert.deepEqual(c("I'm free Saturdays."), []);
    assert.deepEqual(c("The race is Saturday morning."), []);
  });

  test("loop 2: 'till 5:30, so after that' is a start time; 'the end of January' is its last day", () => {
    assert.equal(planConstraints("15 to 20 minutes, probably weekdays. I've got cross country till 5:30 so it'd be after that.", "2026-12-07").after[0]?.start, 17 * 60 + 30);
    assert.deepEqual(planConstraints("I've got cross country till 5:30.", "2026-12-07").after, []);
    assert.equal(planConstraints("Ideally before the end of January.", "2026-12-07").deadline?.date, "2027-01-31");
    assert.equal(planConstraints("Ideally before January.", "2026-12-07").deadline?.date, "2027-01-01");
  });

  test("slip 2: a day kept off or free is a hard no; a day they have off is not", () => {
    for (const s of ["I'd rather keep weekends off", "weekends off please", "keep my weekends free", "I'd like weekends off"]) assert.deepEqual(cons(s).hardNever, [6, 0], s);
    assert.deepEqual(cons("I want Sundays off").hardNever, [0]);
    for (const s of ["I have Friday off so I can work then", "I have weekends off from work", "my weekends are free", "I get Mondays off", "we are off Friday", "I keep weekends free for this project"]) assert.deepEqual(cons(s).hardNever, [], s);
  });

  test("slip 1: clock times the student offers are read", () => {
    assert.deepEqual(cons("I'm only free weekdays after 4").after, [{ days: WEEK, start: H(16) }]);
    assert.deepEqual(cons("anytime after 5:30pm works").after, [{ days: [0, 1, 2, 3, 4, 5, 6], start: H(17, 30) }]);
    for (const s of ["after 4 weeks", "nothing after 9", "I work after 4", "after 3 chapters", "after 2 tries I gave up"]) assert.deepEqual(cons(s).after, [], s);
  });

  test("slip 1: 'after practice' is a time to use, not a busy day", () => {
    const c = cons("I can do 30 min after practice on Tuesday");
    assert.deepEqual(c.busyDays, []);
    assert.deepEqual(c.windows, [{ start: H(17, 30), end: H(22) }]);
    assert.deepEqual(cons("Practice is Mon and Wed till 6, so after practice").windows, [{ start: H(18), end: H(22) }]);
  });

  test("slip 2: the placer and the check keep 'only weekdays after 4'", () => {
    const c = cons("I'm only free weekdays after 4");
    const avoid = [...c.avoid, ...ruleWindows(c)];
    const rules = { ...DEFAULT_PLACEMENT_RULES, avoid };
    const spread = spreadSessions([], ["2026-12-11", "2026-12-12", "2026-12-14"], { now, cap: DEFAULT_CAPACITY, rules });
    for (const s of spread) {
      assert.ok(WEEK.includes(wd(s.date)), `${s.date} is a weekday`);
      assert.ok(min(s.time) >= H(16) && min(s.time) < H(19), `${s.time} is after 4 and not 7 PM`);
    }
    const checked = checkPlacement([{ title: "A", date: "2026-12-12", time: "10:00" }, { title: "B", date: "2026-12-14", time: "15:30" }], { tasks: [], now, cap: DEFAULT_CAPACITY, rules });
    assert.equal(checked.steps.length, 2);
    for (const s of checked.steps) {
      assert.ok(WEEK.includes(wd(s.date)));
      assert.ok(min(s.time) >= H(16));
    }
  });

  test("slip 2: a move they asked for beats their own day rule", () => {
    const c = cons("weekdays only");
    const rules = { ...DEFAULT_PLACEMENT_RULES, avoid: ruleWindows(c, [6]) };
    const checked = checkPlacement([{ title: "A", date: "2026-12-12", time: "10:00" }], { tasks: [], now, cap: DEFAULT_CAPACITY, rules });
    assert.equal(checked.steps[0].date, "2026-12-12");
  });

  test("slip 3: weekends-only steps run past the week, and the plan says so", () => {
    const fit = fitHard(["2026-12-07", "2026-12-10", "2026-12-13"], { only: [6, 0], never: [] }, "2026-12-13");
    assert.deepEqual(fit, { dates: ["2026-12-12", "2026-12-13", "2026-12-19"], until: "2026-12-19", left: 0 });
    assert.equal(stretchNote(daysLabel([6, 0]), fit.until!), "You're only free on weekends, so this takes until Dec 19. Want a shorter version?");
  });

  test("slip 3: a deadline is never passed; what doesn't fit is counted", () => {
    const fit = fitHard(["2026-12-07", "2026-12-09", "2026-12-11"], { only: [6, 0], never: [] }, "2026-12-12", "2026-12-12");
    assert.deepEqual(fit, { dates: ["2026-12-12"], until: null, left: 2 });
    assert.deepEqual(fitHard(["2026-12-07"], { only: [6], never: [] }, "2026-12-09", "2026-12-09"), { dates: [], until: null, left: 1 });
    assert.deepEqual(fitHard(["2026-12-07", "2026-12-08"], { only: [], never: [] }, "2026-12-09"), { dates: ["2026-12-07", "2026-12-08"], until: null, left: 0 });
  });

  test("slip 1: with no times given, steps spread over real free time and the plan says what it picked", () => {
    const dates = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];
    const evenings = { ...DEFAULT_PLACEMENT_RULES, preferredWindows: [{ start: H(19), end: H(22) }] };
    for (const rules of [DEFAULT_PLACEMENT_RULES, evenings]) {
      const out = spreadSessions([], dates, { now, cap: DEFAULT_CAPACITY, rules, vary: true });
      assert.ok(new Set(out.map((s) => s.time)).size > 1, `not all the same: ${out.map((s) => s.time)}`);
    }
    assert.equal(pickedTimesNote(["19:00", "19:30"]), "I picked evenings; change any time.");
    assert.equal(pickedTimesNote(["15:30", "18:30"]), "I picked afternoons and evenings; change any time.");
    assert.equal(pickedTimesNote(["09:30"]), "I picked mornings; change any time.");
  });

  test("labels", () => {
    assert.equal(daysLabel(WEEK), "weekdays");
    assert.equal(daysLabel([1, 3]), "Mon and Wed");
    assert.equal(daysLabel([6]), "Saturdays");
  });
});
