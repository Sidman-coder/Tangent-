// Run with `npm test`. Round 7b FIX 2: the plan keeps what was said.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

void (import("./plan-details") as Promise<typeof import("./plan-details")>).then(({ statedDates, keepDetails }) => {
  const own = "I want to plan a wedding\nSat June 13\nmaid of honor\nvenue, bridal shower, and the day-of schedule";
  const items = [
    { detail: "Sat June 13", kind: "date" as const },
    { detail: "maid of honor", kind: "role" as const },
    { detail: "venue", kind: "responsibility" as const },
    { detail: "bridal shower", kind: "responsibility" as const },
    { detail: "day-of schedule", kind: "responsibility" as const },
  ];

  test("exact dates are found in their words", () => {
    assert.deepEqual(statedDates("it's Sat June 13, and the shower is 5/30"), ["Sat June 13", "5/30"]);
    assert.deepEqual(statedDates("maybe in june, I have 13 cousins"), []);
  });

  test("what the plan doesn't mention is added in plain words", () => {
    const out = keepDetails({ goal_line: "Plan the wedding", approach: "Start with the venue.", steps: ["List 4 venues to call"], own, items });
    assert.match(out.approach, /^Start with the venue\./);
    assert.match(out.approach, /Sat June 13/);
    assert.match(out.approach, /maid of honor/);
    assert.match(out.approach, /later rounds: bridal shower and day-of schedule/);
    assert.ok(!/rounds: .*venue/.test(out.approach));
  });

  test("nothing is added when it's all there (any date spelling)", () => {
    const approach = "You're maid of honor for June 13th. The bridal shower and day-of schedule follow the venue.";
    assert.equal(keepDetails({ goal_line: "Wedding on June 13", approach, steps: [], own, items }).approach, approach);
  });

  test("a detail they never said is ignored", () => {
    const out = keepDetails({ goal_line: "g", approach: "A.", steps: ["June 13 venue, bridal shower, day-of schedule, maid of honor"], own, items: [{ detail: "find a florist", kind: "responsibility" }] });
    assert.equal(out.approach, "A.");
  });

  // Round 7b FIX 5 (r7b-1): a quiz brief said "Coming in later rounds: ordering stuff.", a run "… finish without walking".
  test("a role is theirs, not somebody else's", () => {
    const out = keepDetails({ goal_line: "g", approach: "A.", steps: [], own: "Ms. Park, the physics teacher, would be a good fit. There's a form with a signature line.", items: [{ detail: "physics teacher", kind: "role" }, { detail: "form with a signature line", kind: "responsibility" }] });
    assert.equal(out.approach, "A.");
    const captain = keepDetails({ goal_line: "g", approach: "A.", steps: [], own: "I'm co-captain of the team", items: [{ detail: "co-captain", kind: "role" }] });
    assert.match(captain.approach, /co-captain/);
  });

  test("only someone with a role has responsibilities to carry over", () => {
    const item = (detail: string) => ({ detail, kind: "responsibility" as const });
    assert.equal(keepDetails({ goal_line: "g", approach: "A.", steps: [], own: "probably the ordering stuff", items: [item("ordering stuff")] }).approach, "A.");
    assert.equal(keepDetails({ goal_line: "g", approach: "A.", steps: [], own: "finish without walking, starting from scratch", items: [item("finish without walking"), item("starting from scratch")] }).approach, "A.");
    const club = keepDetails({ goal_line: "g", approach: "A.", steps: [], own: "I'm the president, I do recruiting, not the budget", items: [{ detail: "president", kind: "role" }, item("recruiting"), item("not the budget")] });
    assert.match(club.approach, /later rounds: recruiting\./);
  });

  test("a date they said is kept even when the model listed nothing", () => {
    assert.match(keepDetails({ goal_line: "Wedding", approach: "", steps: [], own, items: [] }).approach, /Sat June 13/);
  });
});
