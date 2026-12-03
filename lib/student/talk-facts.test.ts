// Run with `npm test`. Round 7b FIX 3: talk only uses facts about the topic or how they work.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";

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

void (import("./talk-facts") as Promise<typeof import("./talk-facts")>).then(({ factForTalk, aboutThemselves, summaryForTalk }) => {
  const art = "I want to start an Instagram account for my art, but I'm camera shy";
  const fact = (text: string, factCategory?: string) => ({ text, factCategory }) as never;
  test("talk facts: an unrelated stored goal never reaches an art account (Round 7 live)", () => {
    assert.equal(factForTalk(fact("You want to get better at public speaking", "goals"), art), false);
    assert.equal(factForTalk(fact("You're working toward public speaking in debate", "how_you_work"), art), false);
    assert.equal(factForTalk(fact("You want a 5 on AP Calculus", "goals"), art), false);
    assert.equal(factForTalk(fact("You can give 4 hrs a week to Chess club"), art), false);
    assert.equal(factForTalk(fact("You struggle with Taylor series", "whats_hard"), art), false);
    assert.equal(factForTalk(fact("You want to go to MIT", "future"), art), false);
  });
  test("talk facts: how they work, and the topic itself, do", () => {
    assert.equal(factForTalk(fact("You do your best work late at night", "how_you_work"), art), true);
    assert.equal(factForTalk(fact("You have 40 minutes on weeknights after dinner", "schedule"), art), true);
    assert.equal(factForTalk(fact("You're too sleepy to think in the morning"), art), true);
    assert.equal(factForTalk(fact("You're shy on camera", "whats_hard"), art), true);
    assert.equal(factForTalk(fact("You paint and draw art on your iPad", "identity"), art), true);
    assert.equal(factForTalk(fact("You want a 5 on AP Calculus", "goals"), "I have a Calc BC test"), true);
    assert.equal(factForTalk(fact("You want to go to MIT", "future"), "help me with college apps"), true);
  });
  test("talk facts: a question about themselves sees everything", () => {
    assert.equal(aboutThemselves("what are my goals?"), true);
    assert.equal(aboutThemselves("what should I work on this week?"), true);
    assert.equal(aboutThemselves("how am I doing?"), true);
    assert.equal(aboutThemselves(art), false);
    assert.equal(factForTalk(fact("You want to get better at public speaking", "goals"), "what are my goals?"), true);
  });
  test("talk facts: the old-conversation summary keeps only lines that fit", () => {
    assert.equal(summaryForTalk("You want to get better at public speaking. You work best at night.", art), "You work best at night.");
  });
});
