// Round 8 slip 4: the same line or fact never shows twice.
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

void (import("./repeats") as Promise<typeof import("./repeats")>).then(({ sameLine, freshLines, freshText, oncePerBrief, freshReply }) => {
  test("slip 4: the same line in near-identical words", () => {
    assert.ok(sameLine("Two 30-minute FRQ sets on weekdays.", "two 30-minute FRQ sets on weekdays"));
    assert.ok(sameLine("A 30-minute practice set on Tuesday and Thursday", "A 30-minute practice set Tuesday and Thursday"));
    // A different number, day or a "not" is a different line.
    assert.ok(!sameLine("Two 30-minute FRQ sets on weekdays", "Two 45-minute FRQ sets on weekdays"));
    assert.ok(!sameLine("A long set on Saturday morning", "A long set on Sunday morning"));
    assert.ok(!sameLine("You can film on your phone", "You can't film on your phone"));
    assert.ok(!sameLine("Got it.", "Got that."));
  });

  test("slip 4: lines already said are dropped", () => {
    const said = ["I think I have what I need. Here's what I'll build for you:\n- Two 30-minute FRQ sets on weekdays\n- A mock test on Saturday\n\nAnything else I should know?"];
    assert.deepEqual(freshLines(["Two 30-minute FRQ sets on weekdays.", "A mock test on Sunday"], said), ["A mock test on Sunday"]);
    assert.deepEqual(freshLines(["A set of 5 limits problems", "a set of 5 limits problems"], []), ["A set of 5 limits problems"]);
  });

  test("slip 4: a sentence already said is dropped from a reply", () => {
    const said = ["Six weeks is a good runway for Calc BC.\n\nWhen is the test?"];
    assert.equal(freshText("Six weeks is a good runway for Calc BC. Evenings it is.", said), "Evenings it is.");
    assert.equal(freshText("Evenings it is.", said), "Evenings it is.");
    // Short stock words are not facts.
    assert.equal(freshText("Got it.", ["Got it.\n\nWhen?"]), "Got it.");
  });

  test("slip 4: one brief says a fact once", () => {
    const steps = [
      { why: "Since you said you're shy on camera, this one is a voiceover.", because: "you said “shy on camera”" },
      { why: "Since you said you're shy on camera, pick faceless clips.", because: "you said “shy on camera”" },
      { why: "Feeds the edit on Sunday.", because: "you said “shy on camera”" },
      { why: "Feeds the edit on Sunday.", because: "" },
    ];
    const out = oncePerBrief(steps);
    assert.equal(out[0].why, steps[0].why);
    // The why already carries it, so the fact line doesn't repeat it.
    assert.equal(out[0].because, "");
    assert.equal(out[1].why, "Pick faceless clips.");
    assert.equal(out[1].because, "");
    assert.equal(out[2].because, "");
    assert.equal(out[2].why, "Feeds the edit on Sunday.");
    assert.equal(out[3].why, "");
  });

  test("slip 4: a calendar line shows once per day, and different facts all stay", () => {
    const out = oncePerBrief([
      { why: "Gets the misses sorted.", because: "Soccer ends at 5:30 PM on Tue, Dec 8" },
      { why: "Builds on the sorted misses.", because: "Soccer ends at 5:30 PM on Thu, Dec 10" },
      { why: "A full run before test day.", because: "you said “my test is Friday”" },
    ]);
    assert.deepEqual(out.map((s) => s.because), ["Soccer ends at 5:30 PM on Tue, Dec 8", "Soccer ends at 5:30 PM on Thu, Dec 10", "you said “my test is Friday”"]);
  });

  test("slip 4: a talk reply drops what an earlier reply said, and keeps its layout", () => {
    const said = ["Grammar points pay off faster than vocab on the SAT.\n\n- Do one timed section a week"];
    assert.equal(freshReply("Grammar points pay off faster than vocab on the SAT. Start there.\n\n- Do one timed section a week\n- Log every miss", said), "Start there.\n\n- Log every miss");
    assert.equal(freshReply("**Start here**\n\n1. Log every miss in a notebook", said), "**Start here**\n\n1. Log every miss in a notebook");
    // Never an empty reply.
    assert.equal(freshReply("Grammar points pay off faster than vocab on the SAT.", said), "Grammar points pay off faster than vocab on the SAT.");
  });
});
