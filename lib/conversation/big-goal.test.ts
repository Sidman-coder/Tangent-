// Run with `npm test`. Round 7b FIX 2: big goals ask enough.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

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

void (import("./big-goal") as Promise<typeof import("./big-goal")>).then(({ mustLeft, fillQuestions, dateAsked, isDateQuestion, alreadyAnswered, isTimeQuestion, enoughFor }) => {
  type Slot = import("./domains").SlotDef;
  const slot = (key: string, must: boolean, q: string): Slot => ({ key, stage: "logistics", must, ask: key, kind: "open", q });
  const defs = [slot("date", true, "When is the wedding?"), slot("role", true, "What's your part in it?"), slot("people", true, "Who are you coordinating with?"), slot("budget", false, "Is there a budget you're working with?"), slot("gift", false, "Are you bringing a gift or giving a speech?")];
  const st = (o: Record<string, string>) => new Map(Object.entries(o).map(([k, s]) => [k, { status: s, value: "x" }]));

  test("a big goal's must-have isn't covered by an assumption", () => {
    const s = st({ date: "answered", role: "assume", people: "skipped" });
    assert.deepEqual(mustLeft("big", defs, s), ["role"]);
    assert.deepEqual(mustLeft("medium", defs, s), []);
  });

  test("a big goal's must-have with no value isn't known", () => {
    assert.deepEqual(mustLeft("big", defs, new Map([["date", { status: "known", value: "" }], ["role", { status: "answered", value: "maid of honor" }], ["people", { status: "skipped", value: "" }]])), ["date"]);
  });

  test("the date is asked once, and once more only after a skip or an 'I don't know'", () => {
    const A = (q: string, a: string) => ({ q, a });
    assert.equal(dateAsked([]), false);
    assert.equal(dateAsked([A("How much do you need raised, and by when? / Who can help?", "$600, before the end of January")]), true);
    assert.equal(dateAsked([A("When is the test?", "(skipped, use your best guess)")]), false);
    assert.equal(dateAsked([A("When is the test?", "not sure yet")]), false);
    assert.equal(dateAsked([A("When is the test?", "(skipped, use your best guess)"), A("Roughly when is the test, this month or next?", "idk")]), true);
    assert.equal(dateAsked([A("When are you usually free?", "weekdays")]), false);
  });

  test("what counts as asking the date", () => {
    for (const q of ["What's the date?", "When is it due?", "When's your test?", "Which January weekend looks best?", "How much do you need, and by when?", "Is there a deadline?", "Can you pick between the second and third Saturday?"]) assert.equal(isDateQuestion(q), true, q);
    for (const q of ["When are you usually free?", "Which days each week are already taken, and when are you usually free?", "How many hours a day can you give before the 17th?", "Which days can you train?", "Which weekend days are you free?"]) assert.equal(isDateQuestion(q), false, q);
  });

  test("round 8: how they feel is asked before Ready on a medium goal, even past the minimum", () => {
    const d2 = [...defs, { ...slot("camera", true, "How do you feel about being on camera?"), stage: "fit" as const }];
    const slots = st({ date: "answered", role: "answered", people: "answered", camera: "assume" });
    assert.deepEqual(mustLeft("medium", d2, slots), ["camera"]);
    const base = { size: "medium" as const, defs: d2, slots, askedTexts: [], questions: [], allowed: 2, asked: 3, min: 3 };
    assert.deepEqual(fillQuestions(base).map((q) => q.slot), ["camera"]);
    assert.deepEqual(fillQuestions({ ...base, skips: 2 }), []);
    assert.deepEqual(mustLeft("medium", d2, st({ date: "answered", role: "answered", people: "answered", camera: "answered" })), []);
  });

  test("no model questions left: the open must-haves are asked, two at a time", () => {
    const q = fillQuestions({ size: "big", defs, slots: st({ date: "answered" }), askedTexts: ["When is the wedding?"], questions: [], allowed: 2, asked: 1, min: 6 });
    assert.deepEqual(q.map((x) => x.slot), ["role", "people"]);
    assert.match(q[0].text, /\?$/);
  });

  test("under the minimum, it goes on to the nice-to-haves; at the minimum it stops", () => {
    const slots = st({ date: "answered", role: "answered", people: "answered", budget: "assume" });
    const base = { size: "big" as const, defs, slots, askedTexts: [], questions: [], allowed: 2, min: 6 };
    assert.deepEqual(fillQuestions({ ...base, asked: 4 }).map((x) => x.slot), ["budget", "gift"]);
    assert.deepEqual(fillQuestions({ ...base, asked: 6 }), []);
  });

  test("round 8 loop 2: what they were asked and answered isn't asked again in new words", () => {
    const budget = [{ q: "Do you know roughly what the budget is?", a: "Around $15,000, mostly from my parents." }];
    assert.equal(alreadyAnswered({ text: "Roughly how much does Mom want to put toward the venue?", choices: [] }, budget), true);
    assert.equal(alreadyAnswered({ text: "Roughly what's the budget?", choices: [] }, [{ q: "What's the budget, and how many guests?", a: "It's my older sister's wedding." }]), false);
    const kind = [{ q: "What kind of fundraiser?", a: "Bake sale or a thrift swap, we haven't picked yet. Which would raise more?" }];
    assert.equal(alreadyAnswered({ text: "Which feels more doable?", choices: ["Bake sale", "Thrift swap"] }, kind), true);
    assert.equal(alreadyAnswered({ text: "Which feels more doable?", choices: ["Bake sale", "Car wash"] }, kind), false);
    assert.equal(alreadyAnswered({ text: "Who's in the group?", choices: [] }, kind), false);
  });

  test("round 8 loop 2: a medium goal asks a second open must-have in the same message", () => {
    const own = [{ slot: "role", text: "What's your role?", kind: "open" as const, choices: [] }];
    const base = { size: "medium" as const, defs, askedTexts: [], questions: own, allowed: 2, asked: 1, min: 3 };
    assert.deepEqual(fillQuestions({ ...base, slots: st({ date: "open", role: "open", people: "assume" }) }).map((x) => x.slot), ["role", "date"]);
    assert.deepEqual(fillQuestions({ ...base, slots: st({ date: "answered", role: "open", people: "assume" }) }), own);
  });

  test("round 8 loop 3: a time they already gave isn't asked again, and enough is enough", () => {
    assert.equal(isTimeQuestion("How much time can you realistically give on weekends?"), true);
    assert.equal(isTimeQuestion("How much do you want to raise?"), false);
    assert.equal(isTimeQuestion("How long have you played?"), false);
    assert.equal(enoughFor({ size: "big", mustOpen: 0, confidence: 0.5, minConfidence: 0.7, asked: 6, min: 6 }), true);
    assert.equal(enoughFor({ size: "big", mustOpen: 1, confidence: 0.9, minConfidence: 0.7, asked: 8, min: 6 }), false);
    assert.equal(enoughFor({ size: "medium", mustOpen: 0, confidence: 0.5, minConfidence: 0.7, asked: 3, min: 3 }), false);
    assert.equal(enoughFor({ size: "medium", mustOpen: 0, confidence: 0.5, minConfidence: 0.7, asked: 4, min: 3 }), true);
  });

  test("never re-asks, never touches other sizes, keeps the model's own questions first", () => {
    const own = [{ slot: "role", text: "What's your role?", kind: "open" as const, choices: [] }];
    const slots = st({});
    assert.deepEqual(fillQuestions({ size: "medium", defs, slots, askedTexts: [], questions: own, allowed: 2, asked: 0, min: 3 }).map((x) => x.slot), ["role", "date"], "loop 3: the first message asks two open must-haves");
    const q = fillQuestions({ size: "big", defs, slots, askedTexts: ["When is the wedding?"], questions: own, allowed: 2, asked: 1, min: 6 });
    assert.deepEqual(q.map((x) => x.slot), ["role", "people"]);
  });

  test("a medium goal under its minimum asks a must-have the model only assumed, unless they keep skipping", () => {
    const base = { size: "medium" as const, defs, slots: st({ date: "skipped", role: "assume" }), askedTexts: ["When is the wedding?"], questions: [], allowed: 2, asked: 1, min: 3 };
    assert.deepEqual(fillQuestions({ ...base, skips: 1 }).map((x) => x.slot), ["role", "people"]);
    assert.deepEqual(fillQuestions({ ...base, skips: 2 }), []);
    assert.deepEqual(fillQuestions({ ...base, asked: 3, skips: 0 }), []);
    assert.deepEqual(fillQuestions({ ...base, asked: 0, askedTexts: [], skips: 0 }), [], "a first message that says enough still plans at once");
    assert.deepEqual(fillQuestions({ ...base, size: "small", skips: 0 }), []);
  });
});

void (import("./domains") as Promise<typeof import("./domains")>).then(({ domainFor, sizeHint, orderedSlots, turnSize }) => {
  const cfg = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "config", "discovery.json"), "utf8")) as import("./domains").DiscoveryConfig;

  test("big goals read as big, with their own slots; look-alikes don't", () => {
    const big: [string, string][] = [
      ["I want to plan a wedding", "event"],
      ["I want to start a small business selling stickers", "business"],
      ["help me with my college applications", "college"],
      ["start a robotics club at my school", "club"],
    ];
    for (const [goal, domain] of big) {
      assert.equal(sizeHint(goal, cfg), "big", goal);
      assert.equal(domainFor(goal, cfg), domain, goal);
    }
    for (const goal of ["get better at robotics club", "study for my business class test", "act in the spring play"]) assert.notEqual(sizeHint(goal, cfg), "big", goal);
  });

  test("round 8: a goal keeps its size once asking has started", () => {
    const t = (goal: string, asked: number, model: "small" | "medium" | "big") => turnSize({ goal, domain: domainFor(goal, cfg), asked, model }, cfg);
    assert.equal(t("grow my instagram for my art", 3, "small"), "medium");
    assert.equal(t("grow my instagram for my art", 3, "big"), "medium");
    assert.equal(t("get better at sleeping", 2, "small"), "medium");
    assert.equal(t("get better at sleeping", 0, "small"), "small");
    assert.equal(t("quiz on friday", 1, "big"), "small");
    assert.equal(t("SAT in March", 1, "medium"), "big");
    assert.equal(t("ace my chem test", 0, "small"), "small");
  });

  test("every domain can ask its own questions", () => {
    for (const name of Object.keys(cfg.domains)) for (const s of orderedSlots(name, cfg)) assert.match(s.q ?? "", /\?$/, `${name}.${s.key}`);
  });
});
