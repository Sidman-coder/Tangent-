// Run with `npm test`. Round 7b FIX 1: goals talk first, dated to-dos stay captures.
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

void (import("./goal-talk") as Promise<typeof import("./goal-talk")>).then(({ hasWhen, isGoalMessage, isUndatedExam }) => {
  test("hasWhen: a day or a clock time, not a month, a vague week or the SAT", () => {
    for (const t of ["chem quiz friday", "math hw due Thu", "dentist Fri 3pm", "test on Dec 11", "test 12/11", "due tomorrow", "exam in 5 days", "practice sat 9am", "due sat", "this saturday", "lab on 2026-12-11", "party on the 14th"]) {
      assert.equal(hasWhen(t), true, t);
    }
    for (const t of ["I have a Calculus BC test", "take the SAT", "SAT practice", "run a 5k in March", "I have a chem test next week", "units 9 and 10", "the sun project", "may I ask"]) {
      assert.equal(hasWhen(t), false, t);
    }
  });

  test("an undated test is talk; a dated one, or work for a test, is not", () => {
    for (const t of ["I have a Calculus BC test", "i've got a chem quiz", "AP Chem final", "my bio midterm", "I have a Calc BC test coming up", "I have a chem test next week", "SAT", "we have a physics exam soon", "there's a spanish quiz", "add my AP Chem final"]) {
      assert.equal(isUndatedExam(t), true, t);
    }
    for (const t of ["chem quiz friday", "study for chem test", "SAT practice test", "final draft", "test the robot", "finish take-home exam", "print the quiz", "register for the SAT", "read english chapter 6", "email Ms Lee about the test", "buy test prep book", "AP Chem final Dec 17 8am", "take the trash out", "act"]) {
      assert.equal(isUndatedExam(t), false, t);
    }
  });

  test("goals, wishes, plans and projects are talk", () => {
    for (const t of [
      "I want to plan a wedding",
      "I want to start an Instagram account",
      "i wanna learn guitar",
      "I'd like to run a 5k in spring",
      "I need to pass AP Bio",
      "plan a wedding",
      "plan a birthday party for my mom",
      "plan for prom",
      "learn guitar",
      "get better at chess",
      "start a business",
      "start a robotics club",
      "build my first robot",
      "train for a 5k",
      "college apps",
      "my college applications",
      "science fair",
      "science fair project",
      "I have a history project",
      "I have a piano recital coming up",
      "I want to be a better writer",
      "I want to plan a wedding on June 13",
      "I need help with my essay",
      "study for the SAT",
      "I have a big test next week and I'm stressed",
      "I want to get a summer job",
      "organize a charity fundraiser",
      "start a project about bees",
      "write my college essay",
    ]) {
      assert.equal(isGoalMessage(t), true, t);
    }
  });

  test("to-dos, commands, dated things and lists are not goals", () => {
    for (const t of [
      "dentist Fri 3pm",
      "math hw due Thu",
      "chem quiz friday",
      "buy poster board",
      "call grandma tomorrow",
      "finish lab report by thursday",
      "I need to buy milk",
      "I want to finish my essay tonight",
      "I need to email Ms Lee",
      "I want to move my dentist appointment",
      "I have a dentist appointment",
      "start reading Gatsby",
      "history essay",
      "I have a history project due Friday",
      "soccer every wednesday 5-7",
      "I need to clean my room",
      "I want to watch Dune on Friday",
      "plan lunch with Mia friday 12pm",
      "remind me to plan a party",
      "finish science fair poster",
      "I have soccer practice at 5pm",
      "I want to add a chem quiz",
      "study for my history test on friday",
      "get a haircut",
      "make a poster",
    ]) {
      assert.equal(isGoalMessage(t), false, t);
    }
  });
});
