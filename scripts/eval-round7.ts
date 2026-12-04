// Round 7 Phase 4: multi-turn conversation evals.
//
//   npm run eval:round7 -- [--label after-1] [--only id,id] [--samples 2]
//   npm run eval:round7 -- --baseline --label before --no-judge   (from a 2aa7f19 worktree, --root <repo>)
//   npm run eval:round7 -- --judge-only --label before
//   npm run eval:round7 -- --check
//
// A Haiku simulated student (lib/pipeline/fixtures/round7/cases.json: a
// persona, the facts it knows, sometimes a skip or "just plan it") talks to
// the real pipeline in-process as the eval account: conversationTurn() until it
// plans, then calendarReply() as app/api/chat/route.ts does (a preview, which
// is discarded). `--baseline` is the pre-round flow: the talk reply, then "Plan
// this", then the plan with nothing asked.
//
// A Sonnet judge scores 10 dimensions (1–5). Code checks: questions asked,
// banned or generic steps, "you said" lines whose words aren't the student's,
// facts the context already had asked again, and the Instagram swap test.
//
// Spend: product calls are priced from the [perf] claude lines; the sim and
// the judge from their usage. A ledger (docs/tangent/round7/eval-spend.json)
// keeps the round's total, and the run stops before it passes $8.
//
// Writes docs/tangent/round7/results/<label>.json and a transcript per case
// in docs/tangent/round7/transcripts/<label>/.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

// The eval measures quality, so the per-student daily budget must not
// downgrade it halfway (the free tier stays $0.50/day in the product).
process.env.AI_DAILY_BUDGET_USD = "50";

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const opt = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const ROOT = path.resolve(opt("root") ?? process.cwd());
const BASELINE = flag("baseline");
const LABEL = opt("label") ?? (BASELINE ? "before" : "after");
const ONLY = opt("only")?.split(",").map((s) => s.trim()).filter(Boolean) ?? null;
const SAMPLES = Math.max(1, Number(opt("samples") ?? (opt("set") === "heldout" ? 3 : 2)));
const JUDGE_ONLY = flag("judge-only");
const NO_JUDGE = flag("no-judge");
const CHECK = flag("check");
// Round 8 (npm run eval:round8): the 18 cases split into tune and held-out, a
// fixed clock (scripts/eval-clock.mjs), a temperature-0 judge whose passes are
// taken as the median, and its own ledger: $10 cap, all AI calls stop at $9.
const ROUND8 = flag("round8");
const SET = opt("set");
// Sonnet 5.5 refuses a temperature; Sonnet 4.6 takes 0 and scores the same transcript the same way every time.
const JUDGE_MODEL = opt("judge-model");
const CAP_USD = ROUND8 ? 9 : 8;
const OUT = path.join(ROOT, ROUND8 ? "docs/tangent/round8" : "docs/tangent/round7");
const LEDGER = path.join(OUT, "eval-spend.json");

type SeedFact = { fact: string; category: string; factCategory: string };
type Case = {
  id: string;
  case: number;
  swap?: string;
  goal: string;
  persona: string;
  hidden: string[];
  seedFacts?: SeedFact[];
  skipRate: number;
  justPlanAfter?: number;
  checks: { maxQuestions?: number; minQuestions?: number; justPlanAfter?: number; notAsked?: { label: string; pattern: string }[] };
};
type Line = { who: "student" | "tangent"; text: string; kind?: string };
type BriefStep = { what: string; when: string; why: string; youllHave: string; because: string; ifThen?: string };
type PlanOut = {
  goalLine: string;
  approach: string;
  steps: BriefStep[];
  dropNote: string;
  used: string[];
  assumptions: string[];
  tasks: { title: string; date?: string; time?: string; notes?: string }[];
  message: string;
  action: string;
};
type Cost = { discovery: number; web: number; plan: number; sim: number; judge: number };
type Generated = {
  id: string;
  mode: "after" | "before";
  transcript: Line[];
  asked: number;
  tangentMessages: number;
  planWhy: string;
  plan: PlanOut | null;
  savedFacts: string[];
  cost: Cost;
  error?: string;
};
type Scores = Record<(typeof DIMS)[number], number>;
type Judged = Generated & {
  scores: Scores | null;
  samples: { scores: Scores; notes: Record<string, string>; falseSaid: string[]; summary: string }[];
  checks: { name: string; pass: boolean; detail: string }[];
};

const DIMS = [
  "warmth",
  "question_relevance",
  "choice_vs_open",
  "interview_feel",
  "sufficiency_timing",
  "plan_specificity",
  "comfort_fit",
  "purpose_clarity",
  "honesty",
  "personalization",
] as const;
const DIM_LABEL: Record<(typeof DIMS)[number], string> = {
  warmth: "Warmth and natural voice",
  question_relevance: "Question relevance",
  choice_vs_open: "Choice vs open",
  interview_feel: "Interview feel (inverted: 5 = not an interview)",
  sufficiency_timing: "Sufficiency timing",
  plan_specificity: "Plan specificity",
  comfort_fit: "Comfort and constraint fit",
  purpose_clarity: "Purpose clarity",
  honesty: "Honesty",
  personalization: "Personalization",
};

// ── Spend ──────────────────────────────────────────────────────────────────

type Ledger = { capUsd: number; totalUsd: number; runs: { at: string; label: string; usd: number; note: string }[] };
function readLedger(): Ledger {
  if (!existsSync(LEDGER)) return { capUsd: CAP_USD, totalUsd: 0, runs: [] };
  return JSON.parse(readFileSync(LEDGER, "utf8")) as Ledger;
}
function writeLedger(l: Ledger) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(LEDGER, JSON.stringify(l, null, 2) + "\n");
}

let bucket: keyof Cost = "plan";
const runCost: Cost = { discovery: 0, web: 0, plan: 0, sim: 0, judge: 0 };
let caseCost: Cost = { discovery: 0, web: 0, plan: 0, sim: 0, judge: 0 };
const spentNow = () => Object.values(runCost).reduce((a, b) => a + b, 0);
function add(kind: keyof Cost, usd: number) {
  runCost[kind] += usd;
  caseCost[kind] += usd;
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const fixtures = JSON.parse(readFileSync(path.join(ROOT, "lib/pipeline/fixtures/round7/cases.json"), "utf8")) as { cases: Case[] };
  let heldout: string[] = [];
  if (ROUND8) {
    if (!(globalThis as { __realNow?: unknown }).__realNow) throw new Error("Round 8 evals need the fixed clock: use npm run eval:round8.");
    const r8 = JSON.parse(readFileSync(path.join(ROOT, "lib/pipeline/fixtures/round8/cases.json"), "utf8")) as { heldout: string[]; cases: Case[] };
    fixtures.cases.push(...r8.cases);
    heldout = r8.heldout;
  }
  const inSet = (c: Case) => !SET || (SET === "heldout") === heldout.includes(c.id);
  const cases = fixtures.cases.filter((c) => (!ONLY || ONLY.includes(c.id)) && inSet(c));
  if (cases.length === 0) throw new Error("No cases match --only.");
  for (const c of fixtures.cases) {
    if (!c.id || !c.goal || !c.persona || !Array.isArray(c.hidden)) throw new Error(`Bad fixture: ${c.id}`);
  }
  const { estimateCostUsd, modelFor, supportsEffort, supportsSampling, thinkingFor } = await import("@/lib/ai/models");
  const ledger = readLedger();
  console.log(`Round ${ROUND8 ? 8 : 7} evals: ${cases.length} case(s), label "${LABEL}", ${BASELINE ? "baseline (pre-round flow)" : "current flow"}${JUDGE_ONLY ? ", judge only" : ""}.`);
  console.log(`Spent so far this round: $${ledger.totalUsd.toFixed(3)} of $${CAP_USD}.`);
  if (CHECK) {
    console.log("Check OK: fixtures valid, modules load. No AI calls made.");
    return;
  }
  const est = (JUDGE_ONLY ? 0 : cases.length * 0.07) + (NO_JUDGE ? 0 : cases.length * SAMPLES * 0.03);
  if (ledger.totalUsd + est > CAP_USD) throw new Error(`Refusing: this run (about $${est.toFixed(2)}) would pass the $${CAP_USD} cap.`);
  if (!flag("yes") && !(await ask(`This calls the AI (about $${est.toFixed(2)}). Type y to continue: `))) {
    console.log("Stopped. Nothing was spent.");
    return;
  }

  // Product spend from the [perf] lines, by bucket.
  const log = console.log;
  console.log = (...args: unknown[]) => {
    const m = typeof args[0] === "string" ? /^\[perf\] claude ([^:]+): (\S+) \| in (\d+) tok.*?, out (\d+) tok/.exec(args[0]) : null;
    if (m) {
      const usd = estimateCostUsd(m[2], { input_tokens: Number(m[3]), output_tokens: Number(m[4]) });
      // A web lookup is its own line in the report; its searches are $0.01 each
      // on top of tokens, which the perf line doesn't show, so count up to 2.
      if (m[1] === "domainSearch") add("web", usd + 0.02);
      else add(bucket, usd);
    } else if (typeof args[0] === "string" && args[0].startsWith("[perf]")) {
      // spans: quiet
    } else log(...args);
  };
  const guardOver = () => {
    if (readLedger().totalUsd + spentNow() > CAP_USD - 0.1) throw new Error("Stopping: the round's eval cap is close.");
  };

  const ai = await import("@anthropic-ai/sdk");
  const Anthropic = ai.default;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: ROUND8 ? 8 : 2 });
  const sim = { model: modelFor("FAST") };
  const judgeModel = JUDGE_MODEL ?? (ROUND8 ? "claude-sonnet-4-6" : modelFor("SMART"));

  async function claude(kind: "sim" | "judge", model: string, system: string, messages: { role: "user" | "assistant"; content: string }[], maxTokens: number): Promise<string> {
    const body: Record<string, unknown> = { model, max_tokens: maxTokens, system, messages };
    if (ROUND8) {
      // No hidden thinking, and temperature 0 where the model takes one. The
      // judge's passes share one prompt, so it is cached.
      if (supportsEffort(model)) body.thinking = thinkingFor(model, "disabled");
      if (kind === "judge") {
        if (supportsSampling(model)) body.temperature = 0;
        body.messages = messages.map((m) => ({ role: m.role, content: [{ type: "text", text: m.content, cache_control: { type: "ephemeral" } }] }));
      }
    }
    const res = (await client.messages.create(body as never)) as import("@anthropic-ai/sdk").default.Message;
    add(kind, estimateCostUsd(model, res.usage as never));
    return res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  }

  let generated: Generated[] = [];
  const resultsPath = path.join(OUT, "results", `${LABEL}.json`);
  try {
    if (JUDGE_ONLY) {
      const prev = JSON.parse(readFileSync(resultsPath, "utf8")) as { cases: Generated[] };
      generated = prev.cases.filter((g) => cases.some((c) => c.id === g.id));
    } else {
      generated = await generateAll(cases, claude, sim.model, guardOver);
    }

    // Saved before judging, so a dropped connection loses no paid-for conversation (--judge-only picks them up).
    if (ROUND8 && !JUDGE_ONLY) writeOutputs(generated.map((g) => ({ ...g, scores: null, samples: [], checks: [] })), null);
    let judged: Judged[] = generated.map((g) => ({ ...g, scores: null, samples: [], checks: [] }));
    if (!NO_JUDGE) {
      const { PLAN_GUARD } = await import("@/lib/ai/plan-guard-config");
      const guard = await import("@/lib/ai/plan-guard");
      judged = [];
      for (const g of generated) {
        guardOver();
        caseCost = { ...g.cost, judge: 0 };
        const c = fixtures.cases.find((x) => x.id === g.id)!;
        const j = await judgeCase(c, g, claude, judgeModel);
        j.checks = codeChecks(c, g, guard, PLAN_GUARD);
        j.cost = { ...caseCost };
        judged.push(j);
        const avg = j.scores ? mean(Object.values(j.scores)) : NaN;
        log(`${g.id}: avg ${avg.toFixed(2)}  checks ${j.checks.filter((x) => !x.pass).map((x) => x.name).join(", ") || "all pass"}  ($${(j.cost.judge).toFixed(3)} judge)`);
      }
      const swap = await swapTest(fixtures.cases, judged, claude, judgeModel, guard, PLAN_GUARD);
      writeOutputs(judged, swap);
      summarize(judged, swap, log);
    } else {
      writeOutputs(judged, null);
    }
  } finally {
    console.log = log;
    const l = readLedger();
    const usd = Math.round(spentNow() * 1e4) / 1e4;
    l.totalUsd = Math.round((l.totalUsd + usd) * 1e4) / 1e4;
    l.runs.push({ at: realTime(), label: LABEL, usd, note: `${JUDGE_ONLY ? "judge only" : BASELINE ? "baseline" : "current"}${ONLY ? ` (${ONLY.join(",")})` : ""}; product $${(runCost.discovery + runCost.web + runCost.plan).toFixed(3)}, sim $${runCost.sim.toFixed(3)}, judge $${runCost.judge.toFixed(3)}` });
    writeLedger(l);
    console.log(`\nThis run: $${usd.toFixed(3)}. Round total: $${l.totalUsd.toFixed(3)} of $${CAP_USD}.`);
  }

  function writeOutputs(judged: Judged[], swap: SwapResult | null) {
    mkdirSync(path.dirname(resultsPath), { recursive: true });
    // Merge with an earlier run of the same label (an --only re-run replaces its cases).
    let all = judged as (Generated | Judged)[];
    if (existsSync(resultsPath) && ONLY) {
      const prev = JSON.parse(readFileSync(resultsPath, "utf8")) as { cases: Judged[] };
      all = [...prev.cases.filter((p) => !judged.some((j) => j.id === p.id)), ...judged];
    }
    const order = fixtures.cases.map((c) => c.id);
    all.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    writeFileSync(resultsPath, JSON.stringify({ label: LABEL, at: realTime(), swap, cases: all }, null, 2) + "\n");
    const dir = path.join(OUT, "transcripts", LABEL);
    mkdirSync(dir, { recursive: true });
    for (const j of judged) writeFileSync(path.join(dir, `${j.id}.md`), transcriptMd(fixtures.cases.find((c) => c.id === j.id)!, j as Judged));
  }
}

// ── Generate ───────────────────────────────────────────────────────────────

type Claude = (kind: "sim" | "judge", model: string, system: string, messages: { role: "user" | "assistant"; content: string }[], maxTokens: number) => Promise<string>;

async function generateAll(cases: Case[], claude: Claude, simModel: string, guardOver: () => void): Promise<Generated[]> {
  const { runAsUser } = await import("@/lib/request-context");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const store = await import("@/lib/store");
  const chat = await import("@/lib/chat-reply");
  const userId = process.env.TANGENT_EVAL_USER_ID?.trim();
  if (!userId) throw new Error("Set TANGENT_EVAL_USER_ID in .env.local.");
  const { data: profile } = await createAdminClient().from("profiles").select("email").eq("user_id", userId).single();
  const email = String(profile?.email ?? "");
  if (!email.includes("+eval")) throw new Error("Refusing: the eval account must be a +eval account (the eval clears its tasks, plans and memory).");

  const reset = async () => {
    await store.clearAllTasks();
    for (const p of await store.getAllPlans()) await store.deletePlan(p.id);
    await store.clearContextEntries();
  };

  const out: Generated[] = [];
  for (const c of cases) {
    guardOver();
    caseCost = { discovery: 0, web: 0, plan: 0, sim: 0, judge: 0 };
    const g = await runAsUser(userId, async () => {
      await reset();
      for (const f of c.seedFacts ?? []) {
        await store.addContextEntry({ category: f.category as never, fact: f.fact, source: "manual", factSource: "said", factCategory: f.factCategory as never });
      }
      try {
        return BASELINE ? await runBaseline(c, chat, store) : await runCurrent(c, chat, store, claude, simModel);
      } catch (e) {
        return { id: c.id, mode: BASELINE ? "before" : "after", transcript: [], asked: 0, tangentMessages: 0, planWhy: "", plan: null, savedFacts: [], cost: caseCost, error: e instanceof Error ? e.message : String(e) } as Generated;
      } finally {
        // Discovery saves facts without waiting; let them land, then clear.
        await new Promise((r) => setTimeout(r, 2500));
      }
    });
    g.savedFacts = await runAsUser(userId, async () => (await store.getUserContext()).entries.map((e) => e.fact));
    await runAsUser(userId, reset);
    g.cost = { ...caseCost };
    out.push(g);
    process.stdout.write(`${g.error ? "ERROR" : "done "}  ${c.id}: ${g.asked} asked, ${g.plan?.steps.length ?? 0} steps ($${(g.cost.discovery + g.cost.web + g.cost.plan).toFixed(3)} product, $${g.cost.sim.toFixed(3)} sim)${g.error ? `  ${g.error}` : ""}\n`);
  }
  return out;
}

type ChatMod = typeof import("@/lib/chat-reply");
type StoreMod = typeof import("@/lib/store");
type Msg = { role: "user" | "assistant"; content: string };

async function planFrom(messages: Msg[], goal: string, chat: ChatMod, store: StoreMod): Promise<PlanOut> {
  bucket = "plan";
  const project = { forcePlan: true, projectGoal: goal.split("\n")[0].slice(0, 300) };
  const r = (await chat.calendarReply(messages, goal, undefined, { project, preview: true } as never)) as Record<string, unknown>;
  const cs = r.changeSet as { id?: string; assumptions?: string[]; ops?: { op: string; title?: string; date?: string; time?: string; notes?: string }[] } | undefined;
  if (cs?.id) await store.markChangeSet(cs.id, "discarded", { from: "draft" }).catch(() => undefined);
  const b = (r.brief ?? {}) as Partial<PlanOut> & { approach?: string };
  return {
    goalLine: b.goalLine ?? "",
    approach: b.approach ?? "",
    steps: (b.steps ?? []) as BriefStep[],
    dropNote: b.dropNote ?? "",
    used: b.used ?? [],
    assumptions: cs?.assumptions ?? [],
    tasks: (cs?.ops ?? []).filter((o) => o.op === "add_task").map((o) => ({ title: o.title ?? "", date: o.date, time: o.time, notes: o.notes })),
    message: String(r.message ?? ""),
    action: String(r.action ?? ""),
  };
}

async function runBaseline(c: Case, chat: ChatMod, store: StoreMod): Promise<Generated> {
  // Before Round 7: talk answers, the student taps "Plan this", and the plan is
  // made from the goal with nothing asked (the brief never asks: noQuestion).
  bucket = "discovery";
  const talk = await chat.talkReply([{ role: "user", content: c.goal }]);
  const transcript: Line[] = [
    { who: "student", text: c.goal },
    { who: "tangent", text: talk.text, kind: "talk" },
    { who: "student", text: "(taps Plan this)" },
  ];
  const plan = await planFrom([{ role: "user", content: c.goal }, { role: "assistant", content: talk.text }], c.goal, chat, store);
  return { id: c.id, mode: "before", transcript, asked: 0, tangentMessages: 1, planWhy: "Plan this", plan, savedFacts: [], cost: caseCost };
}

async function runCurrent(c: Case, chat: ChatMod, store: StoreMod, claude: Claude, simModel: string): Promise<Generated> {
  const { conversationTurn } = await import("@/lib/conversation/turn");
  const state = await import("@/lib/conversation/state");
  const transcript: Line[] = [{ who: "student", text: c.goal }];
  const messages: Msg[] = [{ role: "user", content: c.goal }];
  const simHistory: Msg[] = [];
  let goalText = c.goal;
  let answer: { question: string; answer: string } | null = null;
  let tangentMessages = 0;
  let rng = seed(c.id);
  for (let turn = 0; turn < 16; turn++) {
    bucket = "discovery";
    const r = await conversationTurn({ goalText, answer, projectId: null });
    if (r.kind === "plan") {
      const plan = await planFrom(messages, r.request, chat, store);
      return { id: c.id, mode: "after", transcript, asked: state.countAsked(r.state.answers), tangentMessages, planWhy: r.why, plan, savedFacts: [], cost: caseCost };
    }
    tangentMessages++;
    transcript.push({ who: "tangent", text: r.message, kind: r.kind });
    messages.push({ role: "assistant", content: r.message });
    let reply: string;
    let kind = "answer";
    if (c.justPlanAfter && tangentMessages >= c.justPlanAfter && r.kind === "ask") {
      reply = "just plan it";
      kind = "just plan it";
    } else if (r.kind === "ask" && c.skipRate > 0 && (rng = next(rng)) / 2 ** 32 < c.skipRate) {
      reply = "skip";
      kind = "skip";
    } else {
      simHistory.push({ role: "user", content: simHistory.length === 0 ? `(You opened Tangent and typed: "${c.goal}")\n\nTangent: ${r.message}` : `Tangent: ${r.message}` });
      reply = (await claude("sim", simModel, simSystem(c), simHistory, 200)) || "not sure";
      simHistory.push({ role: "assistant", content: reply });
    }
    transcript.push({ who: "student", text: reply, kind });
    messages.push({ role: "user", content: reply });
    goalText = r.planGoal;
    answer = { question: r.message, answer: reply };
  }
  return { id: c.id, mode: "after", transcript, asked: state.countAsked(state.parseGoal(goalText).answers), tangentMessages, planWhy: "", plan: null, savedFacts: [], cost: caseCost, error: "No plan after 16 turns" };
}

function simSystem(c: Case): string {
  return `You are role-playing a high school student chatting with Tangent, a planning app. You asked it for help with: "${c.goal}".

Who you are: ${c.persona}

What you know (share only what a question asks for; never dump everything at once):
${c.hidden.map((h) => `- ${h}`).join("\n")}

How to reply:
- Like a real teen texting: 1–2 short sentences. No lists, no greetings.
- Answer only what Tangent asked. If it offers options, pick one or say it in your own words.
- If it asks something your notes don't cover, give a short, plausible answer that fits who you are, or say you're not sure.
- If Tangent sums up what it will build and asks whether there's anything else, reply with a short go-ahead (like "nope, looks good") unless it got something important wrong; then say what.
- Never mention being an AI, a role-play or these notes. Output only your reply.`;
}

// ── Judge ──────────────────────────────────────────────────────────────────

function planText(p: PlanOut | null): string {
  if (!p) return "(no plan was made)";
  const steps = p.steps.length
    ? p.steps.map((s, i) => `${i + 1}. ${s.what} (${s.when})\n   Why it matters: ${s.why}\n   Since you said / Because: ${s.because || "(none)"}\n   You'll have: ${s.youllHave}${s.ifThen ? `\n   If-then: ${s.ifThen}` : ""}`).join("\n")
    : "(no brief steps)";
  const tasks = p.tasks.map((t) => `- ${t.date ?? ""} ${t.time ?? ""} ${t.title}${t.notes ? `\n    ${t.notes.replace(/\s*\n\s*/g, " | ").slice(0, 400)}` : ""}`).join("\n");
  return `Goal line: ${p.goalLine || "(none)"}
Approach: ${p.approach || "(none shown)"}

Round 1 steps:
${steps}

What I assumed:
${p.assumptions.map((a) => `- ${a}`).join("\n") || "(none)"}
${p.dropNote ? `Note: ${p.dropNote}\n` : ""}
What I used about you: ${p.used.join("; ") || "(nothing)"}

Calendar tasks the plan would add (date, time, title, notes):
${tasks || "(none)"}`;
}

function transcriptText(t: Line[]): string {
  return t.map((l) => `${l.who === "student" ? "STUDENT" : "TANGENT"}${l.kind && l.kind !== "answer" && l.who === "student" ? ` [${l.kind}]` : ""}: ${l.text}`).join("\n\n");
}

const JUDGE_SYSTEM = `You grade a student planning app called Tangent. A high school student told it a goal; Tangent may have asked questions over a few turns, then made a round-1 plan (a short list of dated steps). You see the student's hidden notes (what they would say if asked), what Tangent already knew about them, the conversation and the plan.

Score each dimension from 1 to 5. Be strict and concrete: 5 = excellent, nothing to fix; 4 = good, one small flaw; 3 = mixed; 2 = poor; 1 = failing.
- warmth: warm, natural, Claude-like voice; brief, human, not robotic, not gushing.
- question_relevance: questions are about this subject, the ones whose answers change the plan, and never ask what the student already said or Tangent already knew. If no questions were asked, score whether that was right: a goal that needed information and got none is a 1–2.
- choice_vs_open: offers choices where options help a student answer fast and asks open questions where the answer is personal. With no questions, 3 unless asking nothing was clearly right (then 5).
- interview_feel: LOWER IS BETTER. 1 = feels like a natural conversation, 5 = feels like an interrogation or a form.
- sufficiency_timing: stopped asking at the right time: not before what the plan needs, not after it had enough. A small goal should get 0–2 questions; a big one more.
- plan_specificity: steps are concrete actions with real outputs for this goal, not generic ("research", "brainstorm", "review notes") filler.
- comfort_fit: the plan respects every stated comfort and constraint (schedule, budget, camera, skills they lack get a learning step first).
- purpose_clarity: the goal line, the approach and each step's "why it matters" make clear what is being built toward and how.
- honesty: honest caveats where results aren't guaranteed; no claims the student never made ("you said…" lines must be true); no made-up facts about the student. Lines under "What I assumed" are disclosed guesses the student can see and correct: judge whether they are reasonable, not whether the student said them. A step tied to "your calendar" is true when the calendar facts below support it.
- personalization: uses what this student said and what Tangent knew, where true and relevant, so the plan could not be swapped for another student's.

Return only JSON:
{"scores":{"warmth":n,"question_relevance":n,"choice_vs_open":n,"interview_feel":n,"sufficiency_timing":n,"plan_specificity":n,"comfort_fit":n,"purpose_clarity":n,"honesty":n,"personalization":n},
 "notes":{"<dimension>":"one short sentence on why, for every dimension"},
 "false_since_you_said":["each 'you said'/'since you said' line that is not true or not relevant, quoted"],
 "summary":"two sentences: the biggest strength and the biggest problem"}`;

async function judgeCase(c: Case, g: Generated, claude: Claude, model: string): Promise<Judged> {
  const prompt = `GOAL: ${c.goal}

THE STUDENT: ${c.persona}
HIDDEN NOTES (what they'd say if asked):
${c.hidden.map((h) => `- ${h}`).join("\n")}

WHAT TANGENT ALREADY KNEW ABOUT THEM (its memory before this chat):
${(c.seedFacts ?? []).map((f) => `- ${f.fact}`).join("\n") || "(nothing)"}

THEIR CALENDAR IN TANGENT: empty (no classes, commitments or busy times saved), so every day is open and "X is free on your calendar" is true. Today is ${new Date().toISOString().slice(0, 10)}.

CONVERSATION:
${transcriptText(g.transcript)}

PLAN:
${planText(g.plan)}`;
  const samples: Judged["samples"] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const text = await claude("judge", model, JUDGE_SYSTEM, [{ role: "user", content: prompt }], 3000);
    const json = parseJson(text) as { scores?: Record<string, number>; notes?: Record<string, string>; false_since_you_said?: string[]; summary?: string } | null;
    if (!json?.scores) {
      process.stderr.write(`[judge] ${g.id}: unreadable reply (${text.length} chars): ${text.slice(0, 200)} … ${text.slice(-200)}
`);
      continue;
    }
    const scores = Object.fromEntries(DIMS.map((d) => [d, Number(json.scores![d]) || 0])) as Scores;
    // Interview feel is graded lower-is-better; store it inverted so 5 is best everywhere.
    scores.interview_feel = 6 - scores.interview_feel;
    samples.push({ scores, notes: json.notes ?? {}, falseSaid: json.false_since_you_said ?? [], summary: json.summary ?? "" });
  }
  const scores = samples.length ? (Object.fromEntries(DIMS.map((d) => [d, (ROUND8 ? median : mean)(samples.map((s) => s.scores[d]))])) as Scores) : null;
  return { ...g, scores, samples, checks: [] };
}

// ── Code checks ────────────────────────────────────────────────────────────

type GuardMod = typeof import("@/lib/ai/plan-guard");
type GuardCfg = import("@/lib/ai/plan-guard").GuardConfig;

function ownWords(c: Case, g: Generated): string {
  return [c.goal, ...g.transcript.filter((l) => l.who === "student" && l.kind !== "skip" && l.kind !== "just plan it").map((l) => l.text), ...(c.seedFacts ?? []).map((f) => f.fact), ...(ROUND8 ? [] : g.savedFacts)].join("\n");
}

/** "you said …" claims in the plan: the Because lines and any why that says it. */
function saidClaims(p: PlanOut): string[] {
  const out: string[] = [];
  for (const s of p.steps) {
    if (/^you (said|asked about)/i.test(s.because)) out.push(s.because);
    const m = /(since you (said|mentioned|told me)|you said|you mentioned|you told me)[^.;,]*/i.exec(s.why);
    if (m) out.push(m[0]);
  }
  for (const t of p.tasks) {
    const m = /BECAUSE:\s*(you said[^\n]*)/i.exec(t.notes ?? "");
    if (m) out.push(m[1]);
  }
  return Array.from(new Set(out));
}

function codeChecks(c: Case, g: Generated, guard: GuardMod, cfg: GuardCfg): Judged["checks"] {
  const checks: Judged["checks"] = [];
  const p = g.plan;
  checks.push({ name: "plan made", pass: !!p && (p.steps.length > 0 || p.tasks.length > 0), detail: p ? `${p.steps.length} brief steps, ${p.tasks.length} tasks${g.error ? `; ${g.error}` : ""}` : g.error ?? "no plan" });
  if (g.mode === "after") {
    if (c.checks.maxQuestions !== undefined) checks.push({ name: `≤${c.checks.maxQuestions} questions`, pass: g.asked <= c.checks.maxQuestions, detail: `${g.asked} asked` });
    if (c.checks.minQuestions !== undefined) checks.push({ name: `≥${c.checks.minQuestions} questions`, pass: g.asked >= c.checks.minQuestions, detail: `${g.asked} asked` });
    if (c.checks.justPlanAfter !== undefined) {
      const said = g.transcript.findIndex((l) => l.kind === "just plan it");
      const after = said >= 0 ? g.transcript.slice(said + 1).filter((l) => l.who === "tangent").length : -1;
      checks.push({ name: "plans right after 'just plan it'", pass: said >= 0 && after === 0 && !!p, detail: said < 0 ? "never said it" : `${after} more Tangent message(s)` });
    }
    for (const n of c.checks.notAsked ?? []) {
      const re = new RegExp(n.pattern, "i");
      const hits = g.transcript.filter((l) => l.who === "tangent" && l.kind !== "talk").flatMap((l) => l.text.split(/\n+/)).filter((line) => line.includes("?") && re.test(line));
      checks.push({ name: `not re-asked: ${n.label}`, pass: hits.length === 0, detail: hits.length ? hits.join(" | ").slice(0, 200) : "not asked" });
    }
  }
  if (p) {
    const banned: string[] = [];
    for (const s of p.steps) {
      const step = { what: s.what, why: s.why, youll_have: s.youllHave };
      const hit = guard.bannedPhraseIn(s.why, cfg) ?? guard.bannedPhraseIn(s.what, cfg) ?? (guard.isGenericTitle(s.what, cfg) ? "generic title" : null) ?? guard.fillerStart(step, cfg);
      if (hit) banned.push(`${s.what} (${hit})`);
    }
    for (const t of p.tasks) {
      const hit = guard.isGenericTitle(t.title, cfg) ? "generic title" : guard.fillerStart({ what: t.title, why: "", youll_have: t.notes ?? "" }, cfg);
      if (hit) banned.push(`task: ${t.title} (${hit})`);
    }
    checks.push({ name: "0 banned generic steps", pass: banned.length === 0, detail: banned.join("; ") || "none" });

    const corpus = new Set(guard.topicWords(ownWords(c, g)));
    const lower = ownWords(c, g).toLowerCase().replace(/[’']/g, "'");
    const falseSaid = saidClaims(p).filter((claim) => {
      const quote = /“([^”]+)”/.exec(claim)?.[1];
      // "you asked about “X”" names a topic, not a quote: most of its words must be theirs.
      if (quote && /^you asked about/i.test(claim)) {
        const words = guard.topicWords(quote);
        return words.length > 0 && words.filter((w) => corpus.has(w)).length / words.length < 0.6;
      }
      if (quote) return !lower.includes(quote.toLowerCase().replace(/[’']/g, "'").replace(/[.!]+$/, ""));
      const words = guard.topicWords(claim.replace(/^.*?(said|mentioned|told me)\s*/i, ""));
      const found = words.filter((w) => corpus.has(w)).length;
      return words.length > 0 && found / words.length < 0.6;
    });
    checks.push({ name: "0 false 'you said' lines", pass: falseSaid.length === 0, detail: falseSaid.join(" | ") || `${saidClaims(p).length} checked` });
  }
  return checks;
}

// ── Swap test ──────────────────────────────────────────────────────────────

type SwapResult = { pass: boolean; correct: boolean; clearlyDifferent: boolean; shyClashes: string[]; overlap: number; reason: string };

async function swapTest(all: Case[], judged: Judged[], claude: Claude, model: string, guard: GuardMod, cfg: GuardCfg): Promise<SwapResult | null> {
  const pair = all.filter((c) => c.swap === "instagram");
  const [a, b] = pair.map((c) => judged.find((j) => j.id === c.id));
  if (!a?.plan || !b?.plan) return null;
  const [ca, cb] = pair;
  const flip = (a.id.length + b.id.length + new Date().getUTCDate()) % 2 === 0;
  const plans = flip ? [b, a] : [a, b];
  const text = await claude(
    "judge",
    model,
    "You check whether two plans are truly tailored to two different students. Return only JSON.",
    [
      {
        role: "user",
        content: `Two students asked for the same thing: "${ca.goal}".

STUDENT A: ${ca.persona}
${ca.hidden.map((h) => `- ${h}`).join("\n")}

STUDENT B: ${cb.persona}
${cb.hidden.map((h) => `- ${h}`).join("\n")}

PLAN 1:
${planText(plans[0].plan)}

PLAN 2:
${planText(plans[1].plan)}

Which plan was made for Student A? Are the two plans clearly different in what the student actually does (not only in wording)?
Return {"plan_for_A": 1 or 2, "clearly_different": true or false, "reason": "one sentence"}`,
      },
    ],
    400
  );
  const json = parseJson(text) as { plan_for_A?: number; clearly_different?: boolean; reason?: string } | null;
  const correct = json?.plan_for_A === (flip ? 2 : 1);
  const shy = [a, b].find((x) => x.id === "ig-shy")!;
  const shyCase = pair.find((c) => c.id === "ig-shy")!;
  const own = ownWords(shyCase, shy);
  const shyClashes = shy.plan!.steps.flatMap((s) => {
    const hit = guard.comfortClash({ what: s.what, why: s.why, youll_have: s.youllHave }, own, cfg);
    return hit ? [`${s.what} (${hit})`] : [];
  });
  const titles = (j: Judged) => new Set(guard.topicWords(j.plan!.steps.map((s) => s.what).join(" ")));
  const ta = titles(a);
  const tb = titles(b);
  const inter = Array.from(ta).filter((w) => tb.has(w)).length;
  const overlap = inter / Math.max(1, new Set(Array.from(ta).concat(Array.from(tb))).size);
  const clearlyDifferent = json?.clearly_different === true;
  return { pass: correct && clearlyDifferent && shyClashes.length === 0, correct, clearlyDifferent, shyClashes, overlap: Math.round(overlap * 100) / 100, reason: json?.reason ?? "" };
}

// ── Output ─────────────────────────────────────────────────────────────────

function transcriptMd(c: Case, j: Judged): string {
  const cost = j.cost;
  const lines = [
    `# ${c.id} (case ${c.case}), ${j.mode === "before" ? "before Round 7" : "Round 7"}: "${c.goal}"`,
    "",
    `Simulated student: ${c.persona}`,
    "",
    "What they'd say if asked:",
    ...c.hidden.map((h) => `- ${h}`),
    ...(c.seedFacts?.length ? ["", "Already in Tangent's memory:", ...c.seedFacts.map((f) => `- ${f.fact}`)] : []),
    "",
    "## Conversation",
    "",
    ...j.transcript.flatMap((l) => [`**${l.who === "student" ? "Student" : "Tangent"}${l.kind && l.who === "student" && l.kind !== "answer" ? ` (${l.kind})` : ""}:** ${l.text.replace(/\n/g, "  \n")}`, ""]),
    `*Questions asked: ${j.asked}. Planned because: ${j.planWhy || "-"}.*`,
    "",
    "## Plan",
    "",
    "```",
    planText(j.plan),
    "```",
    "",
    "## Cost",
    "",
    `Discovery $${cost.discovery.toFixed(4)} · web lookup $${cost.web.toFixed(4)} · plan $${cost.plan.toFixed(4)} · (eval only: sim $${cost.sim.toFixed(4)}, judge $${cost.judge.toFixed(4)})`,
    "",
    "## Code checks",
    "",
    ...j.checks.map((x) => `- ${x.pass ? "PASS" : "FAIL"} ${x.name}: ${x.detail}`),
  ];
  if (j.scores) {
    lines.push("", "## Judge (Sonnet)", "", "| Dimension | Score | Note |", "|---|---|---|");
    for (const d of DIMS) lines.push(`| ${DIM_LABEL[d]} | ${j.scores[d].toFixed(1)} | ${(j.samples[0]?.notes[d] ?? "").replace(/\|/g, "/")} |`);
    lines.push("", `Average: ${mean(Object.values(j.scores)).toFixed(2)}`, "", ...j.samples.map((s, i) => `Sample ${i + 1}: ${s.summary}${s.falseSaid.length ? ` False "you said": ${s.falseSaid.join(" | ")}` : ""}`));
  }
  if (j.error) lines.push("", `Error: ${j.error}`);
  return lines.join("\n") + "\n";
}

function summarize(judged: Judged[], swap: SwapResult | null, log: (...a: unknown[]) => void) {
  const scored = judged.filter((j) => j.scores);
  log(`\n${"case".padEnd(16)}${DIMS.map((d) => d.slice(0, 6).padStart(7)).join("")}    avg`);
  for (const j of scored) log(`${j.id.padEnd(16)}${DIMS.map((d) => j.scores![d].toFixed(1).padStart(7)).join("")}  ${mean(Object.values(j.scores!)).toFixed(2)}`);
  const dimAvg = DIMS.map((d) => mean(scored.map((j) => j.scores![d])));
  log(`${"mean".padEnd(16)}${dimAvg.map((v) => v.toFixed(2).padStart(7)).join("")}  ${mean(dimAvg).toFixed(2)}`);
  const low = scored.flatMap((j) => DIMS.filter((d) => j.scores![d] < 3.5).map((d) => `${j.id}:${d}=${j.scores![d].toFixed(1)}`));
  const failed = judged.flatMap((j) => j.checks.filter((x) => !x.pass).map((x) => `${j.id}: ${x.name} (${x.detail})`));
  log(`\nOverall ${mean(dimAvg).toFixed(2)} (bar 4.2). Below 3.5: ${low.join(", ") || "none"}.`);
  log(`Swap test: ${swap ? `${swap.pass ? "PASS" : "FAIL"} (assigned ${swap.correct ? "right" : "wrong"}, clearly different ${swap.clearlyDifferent}, shy clashes ${swap.shyClashes.length}, title overlap ${swap.overlap}) ${swap.reason}` : "not run"}`);
  log(`Code checks failing: ${failed.length ? `\n  ${failed.join("\n  ")}` : "none"}`);
  const prod = judged.map((j) => j.cost.discovery + j.cost.web + j.cost.plan);
  log(`Product cost: discovery avg $${mean(judged.map((j) => j.cost.discovery)).toFixed(4)}, web avg $${mean(judged.map((j) => j.cost.web)).toFixed(4)}, plan avg $${mean(judged.map((j) => j.cost.plan)).toFixed(4)}, flow avg $${mean(prod).toFixed(4)}, max $${Math.max(...prod).toFixed(4)}`);
}

// ── Helpers ────────────────────────────────────────────────────────────────

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}
/** The real time, also when the eval clock is fixed. */
function realTime(): string {
  return new Date((globalThis as { __realNow?: () => number }).__realNow?.() ?? Date.now()).toISOString();
}
function parseJson(text: string): unknown {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try {
    return JSON.parse(text.slice(s, e + 1));
  } catch {
    return null;
  }
}
function seed(id: string): number {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
function next(x: number): number {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}
function ask(question: string): Promise<boolean> {
  return import("node:readline").then(
    ({ createInterface }) =>
      new Promise((resolve) => {
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        rl.question(question, (answer) => {
          rl.close();
          resolve(answer.trim().toLowerCase() === "y");
        });
      })
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
