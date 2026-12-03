// Run with `npm test`. Resolves extensionless relative imports (as goal-slots.test.ts).
import * as nodeModule from "node:module";
import { readFileSync } from "node:fs";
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

type Compose = typeof import("./compose");
type Domains = typeof import("./domains");
type State = typeof import("./state");

void Promise.all([
  import("./compose.ts" as string) as Promise<Compose>,
  import("./domains.ts" as string) as Promise<Domains>,
  import("./state.ts" as string) as Promise<State>,
]).then(([c, d, s]) => {
  const cfg = JSON.parse(readFileSync(new URL("../../config/discovery.json", import.meta.url), "utf8"));

  test("config: budgets by size, at most 2 per message", () => {
    assert.deepEqual(cfg.sizes, { small: { min: 0, max: 2 }, medium: { min: 3, max: 6 }, big: { min: 6, max: 12 } });
    assert.equal(cfg.perMessage, 2);
  });

  test("config: every domain asks in order and has a must-have", () => {
    for (const [name, dom] of Object.entries(cfg.domains) as [string, { slots: { stage: string; must: boolean }[] }][]) {
      const order = dom.slots.map((x) => d.STAGES.indexOf(x.stage as never));
      assert.deepEqual(order, [...order].sort((a, b) => a - b), `${name} slots out of order`);
      assert.ok(dom.slots.some((x) => x.must), `${name} has no must-have`);
    }
  });

  test("domainFor: the round 7 goals land in the right domain", () => {
    const cases: [string, string][] = [
      ["Ace my Calc BC unit test", "exam"],
      ["Grow my Instagram for my art", "creator"],
      ["I'm a bridesmaid at my sister's wedding in June", "event"],
      ["Get my robotics club going", "club"],
      ["SAT in March", "sat"],
      ["Build my first robot for the science fair", "build"],
      ["Run a 5K by spring", "fitness"],
      ["Learn to juggle", "skill"],
      ["Eat healthier", "general"],
      ["my history group project has a flaky teammate", "group"],
      ["plan a fundraiser for our environmental club", "fundraiser"],
      ["write my history essay", "essay"],
      ["study for my spanish test", "exam"],
      ["learn to code a game", "build"],
      ["finish my college essay", "college"],
      ["AP Chem exam in May", "exam"],
    ];
    for (const [goal, want] of cases) assert.equal(d.domainFor(goal, cfg), want, goal);
  });

  test("sizeHint: whole words only; wedding big, quiz small", () => {
    assert.equal(d.sizeHint("my cousin's wedding", cfg), "big");
    assert.equal(d.sizeHint("Quiz on Friday", cfg), "small");
    assert.equal(d.sizeHint("SAT in March", cfg), "big");
    assert.equal(d.sizeHint("practice on Saturday", cfg), null);
    assert.equal(d.sizeHint("Ace my Calc BC test", cfg), null);
  });

  test("gateQuestions: drops known slots, re-asks and extras; fixes kinds", () => {
    const raw = [
      { slot: "date", text: "When is the test?", kind: "open", choices: [] },
      { slot: "scope", text: "Which units will the test cover?", kind: "choice+other", choices: ["Limits", "Series"] },
      { slot: "level", text: "How do you feel about each unit?", kind: "choice", choices: ["Shaky"] },
      { slot: "time", text: "How long a day?", kind: "choice", choices: ["20 min", "45 min"] },
    ];
    const out = c.gateQuestions(raw, { asked: ["Which units does the test cover?"], closed: new Set(["date"]), allowed: 2 });
    assert.equal(out.length, 2);
    assert.equal(out[0].slot, "level");
    assert.equal(out[0].kind, "open", "one choice is not a choice");
    assert.deepEqual(out[0].choices, []);
    assert.equal(out[1].slot, "time");
    assert.equal(c.gateQuestions(raw, { asked: [], closed: new Set(), allowed: 0 }).length, 0);
  });

  test("renderQuestion: choices inline, 'or something else' for choice+other", () => {
    assert.equal(c.renderQuestion({ slot: "camera", text: "How do you feel about being on camera", kind: "choice", choices: ["Love it", "Fine", "Rather not"] }), "How do you feel about being on camera? (Love it / Fine / Rather not)");
    assert.equal(c.renderQuestion({ slot: "s", text: "Which units?", kind: "choice+other", choices: ["Limits", "Series"] }), "Which units? (Limits / Series, or something else)");
    assert.equal(c.renderQuestion({ slot: "why", text: "What do you want it to do for you?", kind: "open", choices: [] }), "What do you want it to do for you?");
  });

  test("composeMessage: the opener on the first turn, each question its own paragraph, the lead never asks", () => {
    const q = [
      { slot: "a", text: "When is it?", kind: "open" as const, choices: [] },
      { slot: "b", text: "Which units?", kind: "choice" as const, choices: ["Limits", "Series"] },
    ];
    const first = c.composeMessage("ask", { lead: "Calc BC is a good one to start early. Ready to go?", firstTurn: true, questions: q, summary: [] });
    assert.ok(first.startsWith(`Calc BC is a good one to start early. ${s.OPENER}.`), first);
    assert.deepEqual(s.questionsIn(first), ["When is it?", "Which units?"]);
    const later = c.composeMessage("ask", { lead: "Series it is.", firstTurn: false, questions: q.slice(0, 1), summary: [] });
    assert.ok(!later.includes(s.OPENER));
  });

  test("composeMessage: Ready says what it'll build and asks for anything else", () => {
    const ready = c.composeMessage("ready", { lead: "That's plenty.", firstTurn: false, questions: [], summary: ["Two series sessions", "One timed FRQ set"] });
    assert.ok(s.isReadyMessage(ready));
    assert.ok(ready.includes(s.READY_LEAD) && ready.endsWith(s.READY_TAIL));
    assert.deepEqual(s.readySummary(ready), ["Two series sessions", "One timed FRQ set"]);
    assert.deepEqual(s.questionsIn(ready), []);
  });
});
