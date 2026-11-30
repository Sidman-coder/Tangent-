// Run with `npm test`. Same resolve hook as router-quick.test.ts.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(`../${specifier.slice(2)}`, import.meta.url).href;
    if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

type Mod = typeof import("./agent-route");
void (import("./agent-route") as Promise<Mod>).then(({ needsAgentTools, needsDataTools, agentToolsFor, ownWords }) => {
  // Bug bash B24: "Plan this into my calendar" under "How do I get better at
  // public speaking? I get nervous presenting in class." went to the tool loop
  // ("class" + "?"), which only replied, so the student got a question, not a plan.
  test("a plan they asked for uses live data only for a named source", () => {
    const goal = "How do I get better at public speaking? I get nervous presenting in class.";
    assert.equal(agentToolsFor(goal, { forcePlan: true }), false);
    assert.equal(agentToolsFor("What should I do about my homework due Friday?", { forcePlan: true }), false);
    assert.equal(agentToolsFor("plan my week around my canvas assignments", { forcePlan: true }), true);
    // Unchanged: a task uses the narrow check, anything else the broad one.
    assert.equal(agentToolsFor("move my homework to friday", { forceTask: true }), false);
    assert.equal(agentToolsFor(goal), true);
    assert.equal(agentToolsFor("what's due tomorrow?"), true);
  });

  // Bug bash B27: "plan this" in a step's own chat. The server appends the
  // step's note, whose tidy notes said "from your teacher or syllabus", so the
  // request went to the tool loop, which only described a plan and asked.
  test("the step note the server appends is not the student's words", () => {
    const brief =
      '(The student is asking about this one task: "Algebra test", 2026-12-04 at 15:30. Help them plan, break down, think through or do it.)\n' +
      "Notes: GOAL: Ready for the test. FOCUS: Pull the topics the test covers from your teacher or syllabus; redo the practice problems.";
    assert.equal(ownWords(`plan this\n\n${brief}`), "plan this");
    assert.equal(agentToolsFor(`plan this\n\n${brief}`, { forcePlan: true }), false);
    assert.equal(agentToolsFor(`plan it around my canvas assignments\n\n${brief}`, { forcePlan: true }), true);
  });

  // Round 7 Phase 2: the topic brief (full of "exam", "deadline", "email")
  // and the Ready lines ride on a plan request; neither is the student's words.
  test("the round 7 plan request sections are not the student's words", () => {
    const req = "grow my art instagram\n\nWhat you said you'd build for me:\n- Three faceless reels a week\n\nAbout this topic (Tangent's notes, not from the student):\nTopic: Instagram growth\nAsk first: email brands? deadlines?";
    assert.equal(ownWords(req), "grow my art instagram");
    assert.equal(needsDataTools(req), false);
  });

  // Overnight 2 eval: plain captures were sent to the Sonnet tool loop because
  // they contained "homework", "due" or "meeting".
  test("a capture that names homework, a due date or a meeting stays on the single call", () => {
    assert.equal(needsAgentTools("hey can you add bio homework tomorrow at 5"), false);
    assert.equal(needsAgentTools("calc test friday and english essay due monday"), false);
    assert.equal(needsAgentTools("cancel my robotics meeting"), false);
  });

  test("a lookup or a named source still gets live data", () => {
    assert.equal(needsAgentTools("what homework do I have this week"), true);
    assert.equal(needsAgentTools("what's due tomorrow?"), true);
    assert.equal(needsAgentTools("what do i have on friday"), true);
    assert.equal(needsAgentTools("add my canvas assignments"), true);
    assert.equal(needsAgentTools("check my email from coach"), true);
  });

  test("a routed task command uses data tools only for Gmail or Canvas", () => {
    assert.equal(needsDataTools("cancel the robotics meeting"), false);
    assert.equal(needsDataTools("move my homework to friday"), false);
    assert.equal(needsDataTools("add the canvas essay to friday"), true);
  });

  // Overnight 2 eval voice-email-teacher: "email" as the thing to do went to the
  // Gmail tool loop, which drafted the reminder 7 to 12 times.
  test("emailing someone is a to-do; reading email is a lookup", () => {
    assert.equal(needsAgentTools("remind me to email mister patel tomorrow morning"), false);
    assert.equal(needsDataTools("remind me to email mister patel tomorrow morning"), false);
    assert.equal(needsAgentTools("email coach about practice tonight"), false);
    assert.equal(needsAgentTools("did mister patel email me?"), true);
    assert.equal(needsAgentTools("remind me to answer the emails from coach"), true);
    assert.equal(needsAgentTools("check my email from coach"), true);
  });
});
