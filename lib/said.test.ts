// Round 8 slip 5: "you said" only for what they said outright; a hedge is "you mentioned".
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

void (import("./said") as Promise<typeof import("./said")>).then(({ honestSaid, groundedSaid, isHedged, isTheirs }) => {
  test("round 8: a note about them in words that aren't theirs is a guess", () => {
    const chat = "I'd rather keep weekends off. Priya's been doing her part, but Marcus hasn't answered. I don't want to get Marcus in trouble.";
    assert.equal(isTheirs("You're the one tracking this and trying to keep the project on track while Priya is doing her share", chat), false);
    assert.equal(isTheirs("You don't want to get Marcus in trouble", chat), true);
    assert.equal(isTheirs("You'd rather keep weekends off", chat), true);
    assert.equal(isTheirs("", chat), false);
  });

  test("round 8: a reason's 'you said' about words that aren't theirs loses the claim, not the point", () => {
    const words = "like 40 min on weeknights after dinner. weekends are free so i can do more then.";
    assert.equal(groundedSaid("Saturday has the longer block you said weekends allow, and it fits.", words), "Saturday has the longer block weekends allow, and it fits.");
    assert.equal(groundedSaid("You said Priya handles design, so this is first.", words), "Priya handles design, so this is first.");
    assert.equal(groundedSaid("Since you said weekends are free, this is longer.", words), "Since you said weekends are free, this is longer.");
    assert.equal(groundedSaid("you said “weekends are free”", words), "you said “weekends are free”");
  });

  const own = "help me study for chem\nProbably more on Thursday.\nI have soccer Tuesdays. I think unit 4 is the hardest.\nmaybe 30 minutes a night\nMy test is Friday.";

  test("slip 5: a hedged answer is never 'you said'", () => {
    assert.equal(honestSaid("Since you said you'd have more on Thursday, the long set goes there.", own), "Since you mentioned you'd have more on Thursday, the long set goes there.");
    assert.equal(honestSaid("you said “more on Thursday”", own), "you mentioned “more on Thursday”");
    assert.equal(honestSaid("You said unit 4 is the hardest.", own), "You mentioned unit 4 is the hardest.");
    assert.equal(honestSaid("Because you told me 30 minutes a night, each set is short.", own), "Because you mentioned 30 minutes a night, each set is short.");
  });

  test("slip 5: a plain statement keeps 'you said'", () => {
    for (const s of ["Since you said soccer is Tuesdays, this sits on Wednesday.", "you said “My test is Friday”", "Solves the problems you missed."]) assert.equal(honestSaid(s, own), s);
  });

  test("slip 5: each claim in a text is checked on its own", () => {
    assert.equal(honestSaid("You said your test is Friday. You said unit 4 is the hardest.", own), "You said your test is Friday. You mentioned unit 4 is the hardest.");
  });

  test("slip 5: hedge words", () => {
    for (const s of ["Probably more on Thursday", "maybe Saturday", "I think so", "idk, like 3 hours?", "not sure, Friday i guess", "might be unit 5", "It could be Thursday", "kinda shy"]) assert.equal(isHedged(s), true, s);
    // "I think" about a feeling or "I don't think" is still a hedge; these aren't hedges at all.
    for (const s of ["My test is Friday", "I have soccer Tuesdays", "I like thinking out loud", "I could run a mile last year", "May 5"]) assert.equal(isHedged(s), false, s);
  });
});
