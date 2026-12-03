// Run with `npm test`. Round 7b FIX 3: near-duplicate facts are one fact.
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

void (import("./same-fact") as Promise<typeof import("./same-fact")>).then(({ sameFact, saysMore }) => {
  const same: [string, string][] = [
    ["You have 40 minutes on weeknights after dinner", "You can study about 40 minutes on weeknights, after dinner"],
    ["You can work 40 min after dinner on weeknights", "You're free for 40 minutes after dinner on school nights"],
    ["You're camera shy", "You're shy on camera"],
    ["You focus for about 45 minutes", "You can focus for about 45 minutes at a time"],
    ["You have swim practice Mon, Wed and Fri", "You've got swim practice on Monday, Wednesday and Friday"],
  ];
  const different: [string, string][] = [
    ["You have 40 minutes on weeknights after dinner", "You have 60 minutes on weeknights after dinner"],
    ["You have soccer practice on Tuesday", "You have soccer practice on Thursday"],
    ["You struggle with derivatives in Calc BC", "You struggle with integrals in Calc BC"],
    ["You like working in the morning", "You don't like working in the morning"],
    ["You do your best work late at night", "You do your best work early in the morning"],
    ["You study before dinner on weeknights", "You study after dinner on weeknights"],
    ["You're in band", "You're in debate"],
    ["You take AP Calc", "You take AP Calc and struggle with Taylor series"],
  ];
  test("same-fact: rewordings are the same fact", () => {
    for (const [a, b] of same) {
      assert.equal(sameFact(a, b), true, `${a} / ${b}`);
      assert.equal(sameFact(b, a), true, `${b} / ${a}`);
    }
  });
  test("same-fact: a different number, day, topic or a 'not' is another fact", () => {
    for (const [a, b] of different) {
      assert.equal(sameFact(a, b), false, `${a} / ${b}`);
      assert.equal(sameFact(b, a), false, `${b} / ${a}`);
    }
  });
  test("same-fact: the wording that says more wins", () => {
    assert.equal(saysMore("You have soccer practice on Tuesday", "You have soccer practice"), true);
    assert.equal(saysMore("You have soccer practice", "You have soccer practice on Tuesday"), false);
    assert.equal(saysMore("You have 40 minutes after dinner on weeknights", "You can study 40 minutes on weeknights after dinner"), false);
  });
});
