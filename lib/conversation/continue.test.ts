// Run with `npm test`. Round 7b FIX 1: a typed reply to a talk answer or a
// discovery question stays in the same conversation.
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

void Promise.all([import("./continue"), import("./state")]).then(([{ continuedTalk }, { OFFER_AGAIN, OFFER_LINE, OPENER, READY_LEAD, READY_TAIL, parseGoal }]) => {
  const u = (content: string) => ({ role: "user", content });
  const a = (content: string) => ({ role: "assistant", content });
  const calc = [u("I have a Calculus BC test"), a(`BC leans on series and parametrics. Start with convergence tests.\n\n${OFFER_LINE}`)];
  const say = (reply: string, before = calc) => continuedTalk([...before, u(reply)]);

  test("a typed yes, or plan it, starts the questions on the goal", () => {
    for (const t of ["yes", "ok plan it", "sure, go ahead", "plan this"]) {
      const c = say(t);
      assert.equal(c?.kind, "plan", t);
      assert.equal(c?.planGoal, "I have a Calculus BC test", t);
    }
  });

  test("a typed detail carries on with it, never the old cards", () => {
    for (const t of ["it's next Friday, units 9 and 10", "I'm weakest at Taylor series", "friday june 12", "mostly the series part, I get parametrics", "around 40 minutes on weeknights", "I have soccer on Tuesdays so not then"]) {
      const c = say(t);
      assert.equal(c?.kind, "plan", t);
      const st = parseGoal(c?.planGoal ?? "");
      assert.equal(st.goal, "I have a Calculus BC test", t);
      assert.deepEqual(st.answers, [{ q: "", a: t }], t);
    }
  });

  test("a follow-up question is talk about the same goal", () => {
    const c = say("is an hour a day enough?");
    assert.equal(c?.kind, "talk");
    assert.equal(c?.planGoal, "I have a Calculus BC test");
    const later = continuedTalk([...calc, u("is an hour a day enough?"), a(`Yes, for most people.\n\n${OFFER_LINE}`), u("ok let's do it")]);
    assert.equal(later?.kind, "plan");
    assert.equal(later?.planGoal, "I have a Calculus BC test");
  });

  test("slip 4: yes works under the second offer too, which is worded differently", () => {
    assert.ok(!OFFER_AGAIN.includes(OFFER_LINE));
    const later = continuedTalk([...calc, u("is an hour a day enough?"), a(`Yes, for most people.\n\n${OFFER_AGAIN}`), u("ok let's do it")]);
    assert.equal(later?.kind, "plan");
    assert.equal(later?.planGoal, "I have a Calculus BC test");
  });

  test("no thanks is talk with no offer", () => {
    for (const t of ["no thanks", "not now", "nah", "maybe later", "thanks"]) {
      const c = say(t);
      assert.equal(c?.kind, "talk", t);
      assert.equal(c?.planGoal, null, t);
    }
  });

  test("a nod is talk, the offer stays", () => {
    for (const t of ["cool", "that makes sense", "interesting", "oh nice", "haha ok cool"]) {
      const c = say(t);
      assert.equal(c?.kind, "talk", t);
      assert.equal(c?.planGoal, "I have a Calculus BC test", t);
    }
  });

  test("commands, captures and new goals leave the conversation", () => {
    for (const t of ["delete all my tasks", "dentist Fri 3pm", "math hw due Thu", "add chem quiz friday", "remind me to buy milk", "buy poster board", "I want to plan a wedding", "what's on my calendar today?", "move my dentist to monday"]) {
      assert.equal(say(t), null, t);
    }
  });

  test("not under an offer: nothing to continue", () => {
    assert.equal(continuedTalk([u("I have a Calculus BC test")]), null);
    assert.equal(continuedTalk([u("hi"), a("Hi! What's up?"), u("not much")]), null);
  });

  test("the client lost the pending question: the goal and answers are rebuilt", () => {
    const q1 = `A BC test is very plannable.\n\n${OPENER}.\n\nWhen is it?`;
    const q2 = "Which units does it cover?";
    const c = continuedTalk([...calc, u("Plan this into my calendar"), a(q1), u("next friday"), a(q2), u("9 and 10")]);
    assert.equal(c?.kind, "plan");
    assert.deepEqual(parseGoal(c?.planGoal ?? ""), { goal: "I have a Calculus BC test", answers: [{ q: "When is it?", a: "next friday" }] });
    assert.deepEqual(c?.kind === "plan" ? c.planAnswer : null, { question: q2, answer: "9 and 10" });

    const ready = `${READY_LEAD}\n- Two practice sets\n\n${READY_TAIL}`;
    const go = continuedTalk([...calc, u("yes"), a(q1), u("next friday"), a(ready), u("nope that's it")]);
    assert.deepEqual(go?.kind === "plan" ? go.planAnswer : null, { question: ready, answer: "nope that's it" });
  });

  test("a detail typed under the offer is kept when rebuilding", () => {
    const q1 = `${OPENER}.\n\nWhich units does it cover?`;
    const c = continuedTalk([...calc, u("it's next friday"), a(q1), u("9 and 10")]);
    assert.deepEqual(parseGoal(c?.planGoal ?? ""), { goal: "I have a Calculus BC test", answers: [{ q: "", a: "it's next friday" }] });
  });

  test("a bulk command in the middle of the questions still leaves", () => {
    const q1 = `${OPENER}.\n\nWhen is it?`;
    assert.equal(continuedTalk([...calc, u("yes"), a(q1), u("delete all my tasks")]), null);
  });
});
