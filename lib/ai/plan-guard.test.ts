import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { GuardConfig, GuardContext } from "./plan-guard";

type Mod = typeof import("./plan-guard");

void (import("./plan-guard.ts" as string) as Promise<Mod>).then(({ checkStep, dropNote, isGenericTitle, timeClash, topicWords, fillerStart, comfortClash, lackedSkills, missingSkill, saidByStudent, gateSteps, MAX_FIXES, inventedSpecific, generalise, generaliseTasks, restatesStep, whyMismatch, freeDayClash, plainWhy }) => {

const cfg = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "config", "plan-guard.json"), "utf8")) as GuardConfig;

const ctx: GuardContext = {
  factIds: ["f1", "f2"],
  dates: ["2026-11-16", "2026-11-17"],
  topicText: "help me get better at competitive programming for USACO silver",
};

const good = {
  what: "Solve 3 USACO Bronze prefix-sum problems",
  why: "You said Tuesdays are light after soccer, so this gets the longer block.",
  why_ref: { kind: "fact" as const, ref: "f1" },
};

test("plan-guard: a specific step tied to a real fact passes", () => {
  assert.deepEqual(checkStep(good, ctx, cfg), { ok: true });
});

test("plan-guard: banned boilerplate in the reason fails", () => {
  const r = checkStep({ ...good, why: "You're aiming for a top result, so stay consistent every day." }, ctx, cfg);
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, "banned_phrase");
});

test("plan-guard: the written tasks lose made-up counts too, and keep their own amounts (7b)", () => {
  const known = "I want to plan a wedding. Email 4 venues\na list of 4 venues";
  const out = generaliseTasks(
    [
      { title: "Email 4 venues", notes: "Email the four venues on your list." },
      { title: "Compare the six venues", notes: "Put the six venues in a table. | YOU'LL HAVE: a table" },
      { title: "Solve 10 problems", notes: "Check all 10 problems when done." },
      { title: "Rest", notes: undefined },
    ],
    known
  );
  assert.equal(out[0].notes, "Email the four venues on your list.");
  assert.equal(out[1].title, "Compare the venues");
  assert.equal(out[1].notes, "Put the venues in a table. | YOU'LL HAVE: a table");
  assert.equal(out[2].notes, "Check all 10 problems when done.");
  assert.equal(out[3].notes, undefined);
});

test("plan-guard: a title of only generic words fails", () => {
  assert.equal(isGenericTitle("Practice problems", cfg), true);
  assert.equal(isGenericTitle("Study session 2", cfg), true);
  assert.equal(isGenericTitle("Solve 3 USACO prefix-sum problems", cfg), false);
  const r = checkStep({ ...good, what: "Practice problems" }, ctx, cfg);
  assert.equal(!r.ok && r.reason, "generic_title");
});

test("plan-guard: a too-short reason fails", () => {
  const r = checkStep({ ...good, why: "Good practice." }, ctx, cfg);
  assert.equal(!r.ok && r.reason, "short_why");
});

test("plan-guard: refs must point at something real", () => {
  assert.equal((r => !r.ok && r.reason)(checkStep({ ...good, why_ref: { kind: "fact", ref: "f9" } }, ctx, cfg)), "unknown_fact");
  assert.equal((r => !r.ok && r.reason)(checkStep({ ...good, why_ref: null }, ctx, cfg)), "no_ref");
  assert.equal((r => !r.ok && r.reason)(checkStep({ ...good, why_ref: { kind: "calendar", ref: "2026-12-01" } }, ctx, cfg)), "unknown_date");
  // Round 7: a calendar or topic ref carries a why that doesn't claim "you said".
  const plain = "Tuesday is light after soccer, so this gets the longer block.";
  assert.deepEqual(checkStep({ ...good, why: plain, why_ref: { kind: "calendar", ref: "2026-11-17" } }, ctx, cfg), { ok: true });
  assert.equal((r => !r.ok && r.reason)(checkStep({ ...good, why_ref: { kind: "topic", ref: "chemistry titration" } }, ctx, cfg)), "off_topic");
  assert.deepEqual(checkStep({ ...good, why: plain, why_ref: { kind: "topic", ref: "USACO silver contest" } }, ctx, cfg), { ok: true });
});

test("plan-guard: topic words drop filler and fold plurals", () => {
  assert.deepEqual(topicWords("Help me get better at the problems"), ["problem"]);
});

test("plan-guard: a reason can't put the session in another part of the day (overnight 2 L2)", () => {
  const late = "You said you do your best work late at night, so a 45-minute hashing block fits";
  assert.equal(timeClash(late, "15:30") !== null, true);
  assert.equal(timeClash(late, "21:30"), null);
  assert.equal(timeClash("Saturday morning is wide open, so the timed contest goes here.", "09:30"), null);
  assert.equal(timeClash("Saturday morning is wide open, so the timed contest goes here.", "16:00") !== null, true);
  assert.equal(timeClash("A short block after school before soccer on Tuesday.", "15:30"), null);
  assert.equal(timeClash("Not in the morning since you're sleepy then; this evening slot is lighter.", "19:00"), null);
  assert.equal(timeClash("Prefix sums are the first real algorithm trick.", "15:30"), null);
  assert.equal(timeClash(late, undefined), null);
  const r = checkStep({ ...good, why: late, time: "15:30" }, ctx, cfg);
  assert.equal(!r.ok && r.reason, "time_clash");
});

test("plan-guard: drop note wording", () => {
  assert.equal(dropNote(0), "");
  assert.match(dropNote(1), /one step/);
  assert.match(dropNote(2), /2 steps/);
  assert.doesNotMatch(dropNote(1), /too vague/, "Round 7: a step can be dropped for not fitting, not only for vagueness");
});

// ── Round 7 3.2: the step quality gate ──
const insta = "grow my instagram to 1k followers. I'm camera shy, I'd rather not show my face. I don't know how to edit videos.";
const ictx: GuardContext = { factIds: [], dates: ["2026-11-16"], topicText: `${insta} Faceless reels`, ownText: insta };
const reel = (what: string, extra: Record<string, unknown> = {}) => ({
  what,
  why: "Reels get pushed to non-followers, which is how a small account finds its first 1k.",
  why_ref: { kind: "topic" as const, ref: "instagram followers" },
  ...extra,
});

test("gate: filler titles fail unless they name a concrete output", () => {
  assert.equal(fillerStart(reel("Research trending audio"), cfg), "research");
  assert.equal(fillerStart(reel("Brainstorm ideas"), cfg), "brainstorm");
  assert.equal(fillerStart(reel("Think about your niche"), cfg), "think about");
  assert.equal(fillerStart(reel("Brainstorm 10 hook lines"), cfg), null, "a number is a concrete output");
  assert.equal(fillerStart(reel("Brainstorm hooks", { youll_have: "a list of hooks for your first reels" }), cfg), null);
  assert.equal(fillerStart(reel("Script your first reel"), cfg), null);
  const r = checkStep(reel("Research Instagram growth"), ictx, cfg);
  assert.equal(!r.ok && r.reason, "filler");
});

test("gate: a camera-shy student never gets a talking-head step", () => {
  assert.equal(comfortClash(reel("Film a talking-head intro reel"), insta, cfg), "camera-shy");
  assert.equal(comfortClash(reel("Record yourself talking about your niche"), insta, cfg), "camera-shy");
  assert.equal(comfortClash(reel("Make a faceless voiceover reel"), insta, cfg), null, "faceless is the fix");
  assert.equal(comfortClash(reel("Film a talking-head intro reel"), "grow my instagram, I love being on camera", cfg), null);
  assert.equal(comfortClash(reel("Film a talking-head reel"), "I'm camera shy but I want to get over it", cfg), null, "they asked to work on it");
  const r = checkStep(reel("Film a talking-head intro reel"), ictx, cfg);
  assert.equal(!r.ok && r.reason, "comfort_clash");
});

test("gate: a skill they lack needs a learning step first", () => {
  assert.deepEqual(lackedSkills(insta), [["edit", "video"]]);
  assert.equal(missingSkill(reel("Edit your first faceless reel"), insta, [], cfg), "edit video");
  assert.equal(missingSkill(reel("Watch a 10-minute CapCut editing tutorial"), insta, [], cfg), null, "the learning step itself");
  const learn = reel("Watch a 10-minute CapCut editing tutorial");
  assert.equal(missingSkill(reel("Edit your first faceless reel"), insta, [learn], cfg), null, "learned first");
  const r = checkStep(reel("Edit your first faceless reel"), ictx, cfg);
  assert.equal(!r.ok && r.reason, "missing_skill");
  assert.deepEqual(checkStep(reel("Edit your first faceless reel"), { ...ictx, prior: [learn] }, cfg), { ok: true });
});

test("gate: 'since you said' must be their words and point at them", () => {
  assert.equal(saidByStudent("rather not show my face", insta), true);
  assert.equal(saidByStudent("I love dancing on camera", insta), false);
  const ok = reel("Make a faceless voiceover reel", {
    why: "Since you said you'd rather not show your face, this one is a voiceover over B-roll.",
    why_ref: { kind: "said", ref: "rather not show my face" },
  });
  assert.deepEqual(checkStep(ok, ictx, cfg), { ok: true });
  const invented = { ...ok, why_ref: { kind: "said" as const, ref: "you love trending dances" } };
  assert.equal((r => !r.ok && r.reason)(checkStep(invented, ictx, cfg)), "false_said");
  const unbacked = { ...ok, why_ref: { kind: "topic" as const, ref: "instagram" } };
  assert.equal((r => !r.ok && r.reason)(checkStep(unbacked, ictx, cfg)), "false_said", "a 'since you said' that points at the topic");
});
test("gate loop: rewrites up to twice, then drops with the slot kept in order", async () => {
  assert.equal(MAX_FIXES, 2);
  const steps = [
    { ...reel("Make a faceless voiceover reel"), time: "16:00" },
    { ...reel("Research Instagram growth"), time: "17:00" },
    { ...reel("Film a talking-head intro reel"), time: "18:00" },
  ];
  let calls = 0;
  // The fixer repairs the filler step on its second try and never fixes the clash.
  const fix = async (fail: { step: (typeof steps)[number]; reason: string }[]) => {
    calls++;
    return fail.map((f) => (f.step.what.startsWith("Research") && calls === 2 ? { ...reel("Write 10 hook lines for reels") } : f.step));
  };
  const { slots, rounds } = await gateSteps(steps, ictx, cfg, fix as never);
  assert.equal(rounds, 2, "two rewrite rounds, no more");
  assert.equal(calls, 2);
  assert.equal(slots[0]?.what, "Make a faceless voiceover reel");
  assert.equal(slots[1]?.what, "Write 10 hook lines for reels");
  assert.equal(slots[1]?.time, "17:00", "a rewrite keeps its slot's time");
  assert.equal(slots[2], null, "still clashing after two rewrites: dropped");
});

test("gate loop: a learning step earlier in the round unlocks the skill step; dropping it drops the dependent", async () => {
  const learn = reel("Watch a 10-minute CapCut editing tutorial");
  const edit = reel("Edit your first faceless reel");
  const ok = await gateSteps([learn, edit], ictx, cfg, async (f) => f.map((x) => x.step));
  assert.equal(ok.rounds, 0);
  assert.deepEqual(ok.slots.map((s) => s?.what), [learn.what, edit.what]);
  const badLearn = { ...learn, why: "short" };
  const gone = await gateSteps([badLearn, edit], ictx, cfg, async (f) => f.map((x) => x.step), 0);
  assert.deepEqual(gone.slots, [null, null], "the skill step can't lean on a dropped learning step");
});

// ── Round 7b FIX 2: never invent specifics ──────────────────────────────────

const known = "I want to plan a wedding\nSat June 13\nmaid of honor\nvenue, bridal shower and day-of schedule, we have 3 venues in mind\nTopic notes: the 4 main vendors are venue, catering, photo and music";
const wed = (what: string, youll_have = "a short list", why = "The venue decides the date everything else hangs on.") => ({ what, youll_have, why, why_ref: { kind: "topic" as const, ref: "wedding" } });

test("invented: a count of things nobody mentioned", () => {
  assert.match(inventedSpecific(wed("Compare the six venues"), known, []) ?? "", /six venues/);
  assert.match(inventedSpecific(wed("Call venues", "notes", "Your 8 bridesmaids need a date to hold."), known, []) ?? "", /8 bridesmaids/);
});

test("invented: counts from the conversation, the topic notes, an earlier step or its own work amount are fine", () => {
  assert.equal(inventedSpecific(wed("Compare the three venues"), known, []), null);
  assert.equal(inventedSpecific(wed("Price the 4 main vendors"), known, []), null);
  assert.equal(inventedSpecific(wed("Compare the six caterers"), known, [wed("List 6 caterers to call", "6 caterers with phone numbers")]), null);
  assert.equal(inventedSpecific(wed("Write 10 shower game ideas", "the 10 ideas in one note"), known, []), null);
  assert.equal(inventedSpecific(wed("Draft the day-of schedule", "a schedule", "The first 2 hours decide the rest, and the 3 sessions this week cover it."), known, []), null);
});

test("invented: people, places and amounts nobody mentioned", () => {
  assert.match(inventedSpecific(wed("Email Rosewood Hall about June"), known, []) ?? "", /Rosewood Hall/);
  assert.match(inventedSpecific(wed("Ask Mrs. Patel for the list"), known, []) ?? "", /Patel/);
  assert.match(inventedSpecific(wed("Set the $500 shower budget"), known, []) ?? "", /\$500/);
  assert.match(inventedSpecific(wed("Seat the 120 guests"), known, []) ?? "", /120 guests/);
  assert.equal(inventedSpecific(wed("Make a shared list in Google Docs"), known, []), null, "common tools are fine");
  assert.equal(inventedSpecific(wed("Draft the Bridal Shower invite"), known, []), null, "their own words, capitalised");
});

test("invented: the gate rejects it, and it is phrased generally when two rewrites don't help", async () => {
  const ctxW = { factIds: [], dates: ["2026-12-07"], topicText: known, ownText: known, knownText: known };
  const r = checkStep(wed("Compare the six venues"), ctxW, cfg);
  assert.equal(!r.ok && r.reason, "invented_specific");
  assert.equal(generalise(wed("Compare the six venues"), known, []).what, "Compare the venues");
  const { slots, rounds } = await gateSteps([wed("Compare the six venues")], ctxW, cfg, async (f) => f.map((x) => x.step));
  assert.equal(rounds, 2);
  assert.equal(slots[0]?.what, "Compare the venues");
});

// ── Round 7b FIX 4: every "why" is real ─────────────────────────────────────

const calc = "I have a Calculus BC test Friday Dec 11, Taylor series and polar area are the shaky parts";
const calcCtx: GuardContext = { factIds: ["f1"], dates: ["2026-12-05", "2026-12-06"], topicText: calc, ownText: calc, knownText: calc, goalLine: "Feel ready for your Calculus BC test", today: "2026-12-03" };
const taylor = (why: string, date = "2026-12-06", ref: { kind: "topic" | "calendar"; ref: string } = { kind: "topic", ref: "Taylor series" }) => ({ what: "Solve 5 Taylor problems", youll_have: "5 solved Taylor problems and a formula sheet", why, why_ref: ref, date });

test("whys: one that only restates the step fails (Round 7 live)", () => {
  for (const why of ["This step gets you 5 solved Taylor problems and a short formula sheet.", "You'll have 5 solved Taylor problems and a formula sheet.", "Solving Taylor problems gives you solved Taylor problems."]) {
    const r = checkStep(taylor(why), calcCtx, cfg);
    assert.equal(!r.ok && r.reason, "restates_step", why);
  }
  for (const why of ["Taylor series is one of the parts you called shaky, so it gets the first long session.", "A formula sheet saves time on the test, so you can spend it on polar area."]) {
    assert.equal(restatesStep(taylor(why)), false, why);
    assert.deepEqual(checkStep(taylor(why), calcCtx, cfg), { ok: true }, why);
  }
});

test("whys: one that doesn't match its step fails", () => {
  const other = { what: "Pick sketchbook pages", youll_have: "3 pages photographed in good light", why: "x" };
  const steps = [taylor("ok"), other];
  const r = checkStep(taylor("Photographed sketchbook pages look consistent."), { ...calcCtx, round: { steps, at: 0 } }, cfg);
  assert.equal(!r.ok && r.reason, "why_mismatch");
  assert.match(whyMismatch(taylor("Dogs make wonderful loyal companions."), calcCtx) ?? "", /nothing in the why/);
  assert.equal(whyMismatch(taylor("Polar area is the other shaky part, and this clears the way."), calcCtx), null, "about the goal is fine");
  const strum = { what: "Drill down-up strumming pattern", youll_have: "a steady six-stroke pattern on G", why: "Rhythm is what makes chords sound like music, and Saturday morning is wide open for slow, careful reps.", why_ref: { kind: "topic" as const, ref: "guitar chords" } };
  const shapes = { what: "Learn the G, C and D chords", youll_have: "three chords shapes, slow and clean", why: "x" };
  assert.equal(whyMismatch(strum, { ...calcCtx, topicText: "learn guitar chords", round: { steps: [shapes, strum], at: 1 } }), null, "a shared word or two isn't a mismatch");
  // A reason may name the step it sets up.
  const budget = { what: "Draft budget and guest range", youll_have: "a one-page budget", why: "The venue short list only works if it fits a head count.", why_ref: { kind: "topic" as const, ref: "wedding" } };
  const venue = { what: "Build a short list of venues", youll_have: "a ranked list", why: "x" };
  assert.equal(whyMismatch(budget, { ...calcCtx, topicText: "plan a wedding", round: { steps: [budget, venue], at: 0 } }), null);
});

test("whys: a day called free must be the step's own day", () => {
  const sat = "Because Saturday is free, this is the long Taylor session you need.";
  assert.equal((checkStep(taylor(sat, "2026-12-06"), calcCtx, cfg) as { reason?: string }).reason, "day_mismatch");
  assert.deepEqual(checkStep(taylor(sat, "2026-12-05"), calcCtx, cfg), { ok: true });
  const ref = checkStep(taylor("The weekend gives Taylor series a longer block.", "2026-12-06", { kind: "calendar", ref: "2026-12-05" }), calcCtx, cfg);
  assert.equal(!ref.ok && ref.reason, "day_mismatch", "the day it points at isn't its day");
  assert.ok(freeDayClash("Sat, Dec 5 is free on your calendar", "2026-12-06"));
  assert.ok(freeDayClash("Sun, Dec 13 is free on your calendar", "2026-12-06"));
  assert.ok(freeDayClash("today is your free day before the quiz", "2026-12-06", "2026-12-03"));
  assert.equal(freeDayClash("today is your free day before the quiz", "2026-12-03", "2026-12-03"), null);
  assert.equal(freeDayClash("Sunday morning is wide open", "2026-12-06"), null);
  assert.equal(freeDayClash("Weekends are open for you", "2026-12-09"), null);
  assert.equal(freeDayClash("Friday's quiz is close", "2026-12-06"), null);
  assert.equal(freeDayClash("confirming that Saturday June 13 is open cuts the short list", "2026-12-12"), null, "a venue's date, not their week");
});

test("whys: after two rewrites the step keeps its place with a plain honest why", async () => {
  const bad = taylor("This step gets you 5 solved Taylor problems and a formula sheet.");
  let calls = 0;
  const same = await gateSteps([bad], calcCtx, cfg, async (f) => {
    calls++;
    return f.map((x) => x.step);
  });
  assert.equal(calls, MAX_FIXES);
  assert.equal(same.slots[0]?.what, bad.what, "not dropped");
  assert.equal(same.slots[0]?.why, "One step toward your goal: Feel ready for your Calculus BC test.");
  const next = { ...taylor("A timed Taylor set shows what to fix before the test."), what: "Take a timed Taylor set" };
  const two = await gateSteps([bad, next], calcCtx, cfg, async (f) => f.map((x) => x.step));
  assert.equal(two.slots[0]?.why, "Comes before “Take a timed Taylor set”, which uses it.");
  const fixed = await gateSteps([bad], calcCtx, cfg, async () => [{ ...taylor("Taylor series is one of your shaky parts, so it goes first.", "") }]);
  assert.equal(fixed.rounds, 1);
  assert.equal(fixed.slots[0]?.date, "2026-12-06", "a rewrite keeps its day");
  assert.equal(plainWhy({ what: "Tune up" }, undefined, ""), "");
});
});
