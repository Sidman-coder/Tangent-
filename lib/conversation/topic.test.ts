// Run with `npm test`. Round 7 Phase 2: search queries are topic-only.
import { test } from "node:test";
import assert from "node:assert/strict";

void (import("./topic.ts" as string) as Promise<typeof import("./topic")>).then(({ briefBlock, safeQuery, tidyBrief, topicKey, usualPhrase, withoutDates }) => {

test("round 8: a looked-up date never reaches the planner", () => {
  assert.equal(withoutDates("Session 1 is on May 10, 2027 in the morning."), "Session 1 is on the official date in the morning.");
  assert.equal(withoutDates("Tests run May 3-14, 2027; register by Feb. 5."), "Tests run the official date; register by the official date.");
  assert.equal(withoutDates("Part A has 30 questions and you may 2x check."), "Part A has 30 questions and you may 2x check.");
  assert.ok(!tidyBrief("Involves: the March 13, 2027 sitting.").includes("13"));
});


test("tidyBrief: plain lines, cut at a sentence, never mid-word", () => {
  assert.equal(tidyBrief("**Involves:** practice.\n\n\n\n## Pitfalls\nRushing."), "Involves: practice.\n\nPitfalls\nRushing.");
  const long = `Involves: one. ${"Units are many and varied. ".repeat(10)}Good looks like confident handling of series`;
  const cut = tidyBrief(long, 200);
  assert.ok(cut.length <= 200 && cut.endsWith("."), cut);
});

test("safeQuery: a topic goes out, anything personal never does", () => {
  assert.equal(safeQuery("AP Calculus BC units"), "AP Calculus BC units");
  assert.equal(safeQuery("Instagram reels discovery 2026"), "Instagram reels discovery 2026");
  assert.equal(safeQuery("my sister's wedding checklist"), null);
  assert.equal(safeQuery("bridesmaid duties for my sister"), null);
  assert.equal(safeQuery("email jane@school.org"), null);
  assert.equal(safeQuery("call 555-1234"), null);
  assert.equal(safeQuery("Lincoln High AP Calc BC syllabus", ["Lincoln"]), null, "a word from their context");
  assert.equal(safeQuery(""), null);
});

test("topicKey: the same topic in other words hits the same cache entry", () => {
  assert.equal(topicKey("AP Calculus BC exam"), topicKey("exam: ap calculus bc"));
  assert.notEqual(topicKey("AP Calculus BC exam"), topicKey("AP Calculus AB exam"));
});

test("usual wording when the brief is knowledge only and unsure", () => {
  assert.equal(usualPhrase("Calc BC units"), "based on the usual Calc BC units");
  const unsure = briefBlock({ topic: "Calc BC units", text: "Units 1-10.", source: "knowledge", sure: false });
  assert.ok(unsure.includes('say "based on the usual Calc BC units"'), unsure);
  assert.ok(!briefBlock({ topic: "Calc BC units", text: "x", source: "web", sure: false }).includes("based on the usual"));
  assert.ok(!briefBlock({ topic: "Calc BC units", text: "x", source: "knowledge", sure: true }).includes("based on the usual"));
});
});
