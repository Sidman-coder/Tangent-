import { test } from "node:test";
import assert from "node:assert/strict";

type Mod = typeof import("./state");

void (import("./state.ts" as string) as Promise<Mod>).then((s) => {
  const discovery = `Calc BC is a big one, and a smart one to start early. ${s.OPENER}.

Which units does the test cover? (Limits / Derivatives / Integrals / Series, or something else)

How do you feel about each one right now?`;

  test("questionsIn: one question per paragraph, options dropped", () => {
    assert.deepEqual(s.questionsIn(discovery), ["Which units does the test cover?", "How do you feel about each one right now?"]);
  });

  test("questionsIn: Ready's 'Anything else' is not a question", () => {
    const ready = `${s.READY_LEAD}\n- Two weeks of series practice\n- One timed FRQ set\n\n${s.READY_TAIL}`;
    assert.deepEqual(s.questionsIn(ready), []);
    assert.equal(s.isReadyMessage(ready), true);
  });

  test("planGoal round-trips the goal and answers", () => {
    let st = s.parseGoal("Ace my Calc BC test");
    assert.deepEqual(st, { goal: "Ace my Calc BC test", answers: [] });
    st = s.withAnswer(st, discovery, "series and polar, I'm shaky on series", "answer");
    const text = s.formatGoal(st);
    assert.match(text, /My answers to your questions:\n- Which units does the test cover\? \/ How do you feel about each one right now\? → series and polar/);
    assert.deepEqual(s.parseGoal(text), st);
    assert.equal(s.countAsked(st.answers), 2);
  });

  test("a skipped question is kept as skipped and still counts", () => {
    const st = s.withAnswer({ goal: "g", answers: [] }, "When is it?", "idk", "skip");
    assert.equal(st.answers[0].a, "(skipped, use your best guess)");
    assert.equal(s.countAsked(st.answers), 1);
  });

  test("an extra after Ready counts as no question", () => {
    const st = s.withAnswer({ goal: "g", answers: [{ q: "When?", a: "Friday" }] }, "Anything else I should know?", "I'm busy Sunday", "extra");
    assert.equal(s.countAsked(st.answers), 1);
    assert.equal(st.answers.length, 2);
  });

  test("the old one-answer planRequestText format still reads", () => {
    const st = s.parseGoal("Learn guitar\n\nMy answers to your questions:\n- How long a day? 20 minutes");
    assert.equal(st.goal, "Learn guitar");
    assert.equal(st.answers.length, 1);
  });

  test("go words, nothing-else, just plan it and skip", () => {
    for (const t of ["go", "yes", "Yeah", "sounds good!", "ok plan it", "let's go", "yep, do it"]) assert.equal(s.isGoWord(t), true, t);
    for (const t of ["yes I have soccer on tuesday", "no", "I want to learn calc"]) assert.equal(s.isGoWord(t), false, t);
    for (const t of ["nope", "no that's it", "nothing else", "that's all"]) assert.equal(s.isNothingElse(t), true, t);
    for (const t of ["just plan it", "can you just make the plan", "skip the questions", s.SKIP_LINK_ANSWER]) assert.equal(s.isJustPlanIt(t), true, t);
    for (const t of ["skip", "idk", "not sure", "no idea", "you pick"]) assert.equal(s.isSkipWord(t), true, t);
    assert.equal(s.isSkipWord("not sure about series but polar is fine"), false);
  });

  test("classifyAnswer: 'no' is a go only after Ready", () => {
    assert.equal(s.classifyAnswer("no", true), "go");
    assert.equal(s.classifyAnswer("no", false), "answer");
    assert.equal(s.classifyAnswer("also I work Saturdays", true), "extra");
    assert.equal(s.classifyAnswer("just plan it", false), "just_plan");
    assert.equal(s.classifyAnswer("idk", false), "skip");
  });

  test("Round 7 Phase 4: after Ready, a go in a teen's own words plans; an approval with a detail plans with the detail", () => {
    for (const t of ["nope, sounds good", "nah, that's good. thanks", "nope, looks good. thanks", "nah, that works", "no thanks", "that works, thanks!", "nope all good", "looks good to me", "perfect, go ahead", "looks good 👍", "sounds good!! 🙌"]) {
      assert.equal(s.classifyAnswer(t, true), "go", t);
    }
    // Approval first, then a detail: plan now, with the detail kept.
    assert.equal(s.classifyAnswer("nope, looks good. I've got Quizlet so I can do the batches there.", true), "go_extra");
    assert.equal(s.readyGoExtra("nope, looks good. I've got Quizlet so I can do the batches there."), "I've got Quizlet so I can do the batches there.");
    const st = s.withAnswer({ goal: "g", answers: [] }, "Anything else I should know?", "nope, looks good. I've got Quizlet.", "go_extra");
    assert.deepEqual(st.answers.map((a) => a.a), ["I've got Quizlet."]);
    assert.equal(s.countAsked(st.answers), 0);
    // "Yes, …" or "no, …" with new information is an extra: Ready shows the update first.
    assert.equal(s.classifyAnswer("yes, I have soccer on tuesday", true), "extra");
    assert.equal(s.classifyAnswer("no, I also work Saturdays", true), "extra");
    // Before Ready these are ordinary answers.
    assert.equal(s.classifyAnswer("nope, sounds good", false), "answer");
  });

  test("acceptedOffer: a typed yes under the offer plans the goal before it", () => {
    const msgs = [
      { role: "user", content: "I want to grow my instagram" },
      { role: "assistant", content: `Here's how growth usually works…\n\n${s.OFFER_LINE}` },
      { role: "user", content: "yes" },
    ];
    assert.equal(s.acceptedOffer(msgs), "I want to grow my instagram");
    assert.equal(s.acceptedOffer([...msgs.slice(0, 2), { role: "user", content: "what about tiktok?" }]), null);
    assert.equal(s.acceptedOffer([{ role: "assistant", content: "hi" }, { role: "user", content: "yes" }]), null);
  });

  test("decide: asks up to the minimum, stops at the max, plans on an explicit first turn", () => {
    const medium = { min: 3, max: 6 };
    assert.equal(s.decide({ asked: 0, budget: medium, sufficient: false, questionsLeft: 2, firstTurn: true, afterReady: false }), "ask");
    assert.equal(s.decide({ asked: 2, budget: medium, sufficient: true, questionsLeft: 1, firstTurn: false, afterReady: false }), "ask");
    assert.equal(s.decide({ asked: 4, budget: medium, sufficient: true, questionsLeft: 1, firstTurn: false, afterReady: false }), "ready");
    assert.equal(s.decide({ asked: 6, budget: medium, sufficient: false, questionsLeft: 2, firstTurn: false, afterReady: false }), "ready");
    assert.equal(s.decide({ asked: 0, budget: { min: 0, max: 2 }, sufficient: true, questionsLeft: 0, firstTurn: true, afterReady: false }), "plan");
    assert.equal(s.decide({ asked: 1, budget: medium, sufficient: false, questionsLeft: 0, firstTurn: false, afterReady: false }), "ready");
    assert.equal(s.decide({ asked: 2, budget: medium, sufficient: false, questionsLeft: 2, firstTurn: false, afterReady: true }), "ready");
  });

  test("questionsAllowed: never more than 2, never past the max", () => {
    assert.equal(s.questionsAllowed(0, { min: 6, max: 12 }), 2);
    assert.equal(s.questionsAllowed(11, { min: 6, max: 12 }), 1);
    assert.equal(s.questionsAllowed(2, { min: 0, max: 2 }), 0);
  });

  test("goalOnly: the plan's echoed goal never carries the request's extra sections", () => {
    const goal = "Ace my Calc BC test";
    assert.equal(s.goalOnly(`${goal}\n\n${s.ANSWERS_HEAD}\n- Units? → 8-10`), goal);
    assert.equal(s.goalOnly(`${goal}\n\n${s.ASSUME_HEAD} 45-minute sessions.`), goal);
    assert.equal(s.goalOnly(`${goal}\n\n${s.PROMISED_HEAD}\n- Two series sessions\n\n${s.BRIEF_HEAD}\nTopic: AP Calculus BC exam`), goal);
    assert.equal(s.goalOnly(goal), goal);
  });

  // Round 7b FIX 5 (r7b-1, ig-camera): excitement after the yes got the same Ready again.
  test("after Ready, excitement after a yes is a go", () => {
    assert.equal(s.classifyAnswer("nope, looks good! 🙌 Can't wait to start filming 🍝", true), "go");
    assert.equal(s.classifyAnswer("looks good, so excited!!", true), "go");
    assert.equal(s.classifyAnswer("looks good, can't wait, but not on Fridays", true), "extra");
    assert.equal(s.classifyAnswer("looks good, can you move it to Sunday", true), "extra");
    // Round 8: the regex held a stray backspace byte, so any "can't wait" plus a detail read as a change.
    assert.equal(s.classifyAnswer("looks good, can't wait! Also I have a Quizlet set", true), "go_extra");
  });

  // Round 7b FIX 5 (r7b-1, context-half): three "which units" questions in a row.
  test("sameQuestion: which units, asked again", () => {
    const first = "Which units does your course actually cover, and have you already finished all of them in class?";
    const again = "Which units has your class already covered, and which are still coming up?";
    assert.equal(s.sameQuestion(first, again), true);
    assert.equal(s.sameQuestion(first, "Roughly how many weeks of class have you covered so far, or is the course mostly finished?"), true);
    assert.equal(s.sameQuestion(again, "Which of the remaining units are still ahead of you, and how far into Unit 5 is your class?"), true);
    assert.equal(s.sameQuestion("What score would you be happy with?", "Which part feels weakest right now?"), false);
  });

  test("sameQuestion catches a re-ask in new words", () => {
    assert.equal(s.sameQuestion("When is the test?", "What date is the test on?"), false);
    assert.equal(s.sameQuestion("Which units does the test cover?", "Which units will the test cover?"), true);
    assert.equal(s.sameQuestion("How do you feel about being on camera?", "Are you comfortable being on camera?"), true);
  });
  test("Round 7: studentWords keeps only the student's own words; capacityText adds the Ready summary", () => {
    const req = [
      "grow my instagram",
      "",
      `${s.ANSWERS_HEAD}`,
      "- How do you feel about being on camera? → I'd rather not show my face",
      `- How much time do you have? → ${s.SKIP_LINK_ANSWER}`,
      "",
      `${s.PROMISED_HEAD}`,
      "- Three faceless reels a week",
      "",
      `${s.ASSUME_HEAD}`,
      "- 20 minutes a day",
      "",
      `${s.BRIEF_HEAD}`,
      "Talking-head reels get the most reach.",
    ].join("\n");
    const own = s.studentWords(req);
    assert.match(own, /grow my instagram/);
    assert.match(own, /rather not show my face/);
    assert.doesNotMatch(own, /How do you feel/, "never Tangent's question");
    assert.doesNotMatch(own, /best guess/, "a skipped answer isn't their words");
    assert.doesNotMatch(own, /Talking-head|faceless reels a week|20 minutes/, "never the summary, assumptions or topic notes");
    const cap = s.capacityText(req);
    assert.match(cap, /Three faceless reels a week/);
    assert.match(cap, /20 minutes a day/);
    assert.doesNotMatch(cap, /Talking-head/);
  });

  test("Round 7 Phase 4: one updated Ready at most; its summary still reads", () => {
    const g = { goal: "Run a 5K in April", answers: [] };
    assert.equal(s.hasExtra(g), false);
    const once = s.withAnswer(g, `${s.READY_LEAD}\n- Easy runs`, "my knee gets sore on hills", "extra");
    assert.equal(s.hasExtra(once), true);
    const updated = `Got it, flat routes only.\n\n${s.READY_UPDATE_LEAD}\n- Easy flat runs\n- Three a week\n\n${s.READY_TAIL}`;
    assert.equal(s.isReadyMessage(updated), true);
    assert.deepEqual(s.readySummary(updated), ["Easy flat runs", "Three a week"]);
  });
});
