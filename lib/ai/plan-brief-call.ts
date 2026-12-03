// Round 5A 2.2 (Sid, Q1): the plan's reasoning step, a separate brief-building
// call that runs before any step is written. It reads the student's week and
// what they've told Tangent, then decides what each session is for and why,
// tied to something real: a day in their week, a fact (by id) or the topic.
// The quality guard (lib/ai/plan-guard.ts) checks every step; failing steps are
// rewritten up to twice (planFix, Round 7 3.2) and dropped if they still fail. The kept steps feed
// generatePlan (lib/ai/plan.ts), and each "why" is saved on its task as a
// WHY: note line (lib/note-parts.ts).

import type Anthropic from "@anthropic-ai/sdk";
import { callClaude, messageText } from "./call";
import { clipSentences, dropNote, exactQuote, factBehind, gateSteps, type GuardConfig, type GuardContext, type WhyRef } from "./plan-guard";
import type { RecallFact } from "../student/recall";
import { VOICE_GUIDE } from "../conversation/voice";
import { studentWords } from "../conversation/state";
import { keepDetails, type Detail } from "../conversation/plan-details";

export type StepIntent = {
  what: string;
  when_hint: string;
  why: string;
  why_ref: WhyRef | null;
  youll_have: string;
  /** Its day (Round 7b FIX 4), so the guard can check a "Saturday is free" why. */
  date?: string;
  /** The session's fixed "HH:MM" (overnight 2 L2), so the guard can check the why against it. */
  time?: string;
};

export type PlanBrief = {
  goal_line: string;
  /** Round 7 3.1: the approach in 2 to 4 sentences, with an honest caveat where results aren't guaranteed. */
  approach: string;
  assumptions: string[];
  /** One question, only when the answer would change the plan. */
  question: string | null;
  steps: StepIntent[];
  /** Index (into the requested dates) of each kept step, so dates line up. */
  kept: number[];
  /** Plain sentence for the brief when steps were dropped, or "". */
  dropNote: string;
  /** Ids of facts the kept steps lean on ("What I used about you"). */
  factIds: string[];
};

export type BriefInput = {
  request: string;
  dateContext: string;
  /** "Mon 16 Nov: soccer 4–6pm, 2 tasks" lines for the planning window. */
  weekSummary: string;
  facts: readonly RecallFact[];
  /** Session dates the plan will use (YYYY-MM-DD). */
  dates: readonly string[];
  /** Overnight 2 (L2): each date's fixed start time ("HH:MM"), same order, when the spacing found one. */
  times?: readonly (string | undefined)[];
  /** The student already answered the brief's question: never ask again. */
  noQuestion?: boolean;
  /** Round 7b FIX 4: today (YYYY-MM-DD), for a why that says "today is free". */
  today?: string;
  guard: GuardConfig;
};

const REF_SCHEMA = {
  type: "object",
  properties: { kind: { type: "string", enum: ["calendar", "fact", "topic", "said"] }, ref: { type: "string" } },
  required: ["kind", "ref"],
  additionalProperties: false,
} as const;

const STEP_SCHEMA = {
  type: "object",
  properties: {
    what: { type: "string" },
    when_hint: { type: "string" },
    why: { type: "string" },
    why_ref: REF_SCHEMA,
    youll_have: { type: "string" },
  },
  required: ["what", "when_hint", "why", "why_ref", "youll_have"],
  additionalProperties: false,
} as const;

const BRIEF_SCHEMA = {
  type: "object",
  properties: {
    goal_line: { type: "string" },
    approach: { type: "string" },
    assumptions: { type: "array", items: { type: "string" } },
    question: { type: "string" },
    details: {
      type: "array",
      items: {
        type: "object",
        properties: { detail: { type: "string" }, kind: { type: "string", enum: ["date", "role", "responsibility"] } },
        required: ["detail", "kind"],
        additionalProperties: false,
      },
    },
    step_intents: { type: "array", items: STEP_SCHEMA },
  },
  required: ["goal_line", "approach", "assumptions", "question", "details", "step_intents"],
  additionalProperties: false,
} as const;

const FIX_SCHEMA = {
  type: "object",
  properties: { step_intents: { type: "array", items: STEP_SCHEMA } },
  required: ["step_intents"],
  additionalProperties: false,
} as const;

const STEP_RULES = `Each step:
- what: 2 to 6 words, starts with a verb, names the real thing ("Solve 3 USACO prefix-sum problems", "Draft the Common App intro"). Never only generic words like "Practice problems" or "Study session".
- when_hint: which day and part of day, from their week ("Tue after soccer", "Sat morning").
- why: one plain sentence (25 to 160 characters): why it matters, meaning what it builds toward (the next step or the goal), for THIS student. Tie it to a real thing: a busy or free day in their week, something they told you, or the topic itself. When you use something they told you, say so ("Since you said you'd rather not be on camera, this one is a voiceover."). Only use what they said when it's true and about this step, this goal or how they work; never stretch an unrelated fact to sound personal (no "since you prefer starting early, this polish pass catches broken links"). A real calendar reason or the topic is better than a forced "since you said". Facts are dated "(said YYYY-MM-DD)": read "next week" or "on Saturday" from that date, and skip anything already past.
- why_ref: what the why points at: {"kind":"said","ref":"<2 to 8 of their exact words>"} for something they said in this request (their goal or their answers; never Tangent's questions, its "What you said you'd build" summary, its assumptions or the topic notes), {"kind":"fact","ref":"<fact id>"} for something stored about them (only ids listed below), {"kind":"calendar","ref":"YYYY-MM-DD"} for a day in the window, or {"kind":"topic","ref":"<words from their request>"}. A why that says "since you said" or "you mentioned" must point at "said" or "fact".
- youll_have: under 12 words, the concrete result ("a solved set of 3 prefix-sum problems").
The quality gate rejects a step that:
- is filler: "Research X", "Brainstorm ideas", "Think about…", "Look into…", "Explore…", unless it names a concrete output ("Brainstorm 10 hook lines", you'll have "a list of 10 hooks") and is truly the next step.
- clashes with a comfort or constraint they stated: camera-shy means no talking-head, on-camera or "show your face" step (use faceless, voiceover, hands-only or text-on-screen); no budget means nothing to buy; hates calls means email or text.
- needs a skill or thing they said they don't have, without a learning step first ("Watch a 10-minute CapCut basics tutorial" before "Edit your first reel").
- has a why that only says the step or its result again ("This step gets you 5 solved problems"), is about a different step, or calls a day free that isn't this session's own date.
- has no real why, or a "since you said" that isn't true or isn't relevant to the step.
If you're not sure they'll actually do a step (new to them, uncomfortable, or big), make it a small explicit "Try …" step (15 to 20 minutes, low stakes) instead.
Hold to what they told you:
- A session length they gave ("40 minutes", "an hour") is the cap for every step, including timed sets; never write a longer timer.
- A tool, resource or material they named (Quizlet, a review packet, their notes, Khan Academy) is used by name in the steps it fits.
- A day or kind of session they asked for ("full timed tests on Saturdays", "short sessions on weekdays") is kept: those steps sit on those days.
- Never invent a specific. A count of things ("the six venues"), a person, a place, a price or a score goes in a step only when it is in the request, their week, their facts or the topic notes, or an earlier step makes it; otherwise say it generally ("the venues you like"). How much to do in the step ("list 4 venues", "solve 6 problems") is yours to choose.
- Numbers match: "4 series" lists four, a "6-problem set" is six.
- Each item in "What you said you'd build for me" is kept: a step this round does it, or the approach says it comes in the next round. Never promise it and drop it.
- Never say which part is weak or strong, or where the gap is, unless they said it. When it is unknown, the first step finds it out (sort the misses, a short diagnostic).
- Something this plan rests on that they were asked and didn't know (the test date, which units are on it) is found out in step 1: say who or where to check (the syllabus, the teacher).
- Nothing is used before it exists: a clip is filmed before it is edited, a part is in hand before it is wired.
- A step that needs someone at school (asking a teacher) sits on a school day.
- Never state as fact something they were not asked and did not say ("guest count isn't set"); leave it out, or make finding it out a step.
Never write boilerplate: no "stay consistent", "work hard", "you're aiming for a top result", "build momentum", "you've got this".`;

/** "15:30" → "3:30 PM". */
function time12(t: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return t;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** "2026-11-24 at 3:30 PM, …" when the times are known; plain dates otherwise. */
export function sessionLine(dates: readonly string[], times?: readonly (string | undefined)[]): string {
  return dates.map((d, i) => (times?.[i] ? `${d} at ${time12(times[i]!)}` : d)).join(", ");
}

const clip = (s: unknown, max: number): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

function readRef(raw: unknown): WhyRef | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const kind = r.kind === "calendar" || r.kind === "fact" || r.kind === "topic" || r.kind === "said" ? r.kind : null;
  const ref = clip(r.ref, 80);
  return kind && ref ? { kind, ref } : null;
}

export function readSteps(raw: unknown): StepIntent[] {
  return (Array.isArray(raw) ? raw : [])
    .map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : {}))
    .map((s) => ({
      what: clip(s.what, 80),
      when_hint: clip(s.when_hint, 60),
      why: clip(s.why, 200),
      why_ref: readRef(s.why_ref),
      youll_have: clip(s.youll_have, 120).replace(/^you'?ll have:?\s*/i, "").replace(/\.$/, ""),
    }))
    .filter((s) => s.what);
}

/** Round 7b FIX 5: a "you said" about a saved fact points at that fact, so it shows under "What I used". */
function withFacts(steps: StepIntent[], facts: readonly RecallFact[]): StepIntent[] {
  return steps.map((s) => {
    if (s.why_ref?.kind === "fact" || s.why_ref?.kind === "said") return s;
    const id = factBehind(s.why, facts);
    return id ? { ...s, why_ref: { kind: "fact" as const, ref: id } } : s;
  });
}

function factLines(facts: readonly RecallFact[]): string {
  return facts.length ? facts.map((f) => `- [${f.id}] ${f.text}`).join("\n") : "(nothing yet)";
}

/** The brief, or null when the model failed (the caller plans without it). */
export async function buildPlanBrief(input: BriefInput): Promise<PlanBrief | null> {
  const n = input.dates.length;
  const system = `You are Tangent's planner. Before any session is written, you decide what each session is for and why, for this one student.
${input.dateContext}
The plan has ${n} session${n === 1 ? "" : "s"} on these dates: ${sessionLine(input.dates, input.times)}.${input.times?.some(Boolean) ? "\nThose times are fixed. Never describe a session's part of day differently from its time (no \"late at night\" for a 3:30 PM session), and don't call a day free if you also call it busy." : ""}

THEIR WEEK:
${input.weekSummary || "(nothing scheduled)"}

WHAT THEY'VE TOLD YOU (id, then their words):
${factLines(input.facts)}

Return:
- goal_line: what we're building toward, one line in the student's own terms (their words for the goal, its target and date when they gave them), under 110 characters. Not a summary of the steps.
- approach: 2 to 4 sentences: the approach, the formula that most reliably works for this kind of goal, fitted to what they told you. When the result isn't fully in their control (followers, views, scores, wins, admissions, a race time), add one honest caveat: what isn't guaranteed and why this is still the most reliable path for them. Example: "Faceless reels with a strong hook in the first 2 seconds, posted 3 times a week, then double down on whatever gets saves. Going viral isn't guaranteed, but this is the most reliable path for a creator who'd rather not be on camera." No caveat for something fully in their control.
- assumptions: 0 to 4 short lines, each a default you chose because it wasn't known or they skipped it ("45-minute sessions", "Starting from Bronze level"). Include each item the request lists under "For anything I didn't say, assume".
- question: ${input.noQuestion ? 'always "".' : 'one short question ONLY if the answer would change the plan and nothing above answers it; otherwise "". Never ask what they already told you.'}
- details: every concrete detail in the student's own words that a plan must not lose: exact dates ("Sat June 13"), their role ("maid of honor"), and each thing they're responsible for ("venue", "bridal shower", "day-of schedule"), each in 1 to 5 of their own words. [] when there are none. Keep the exact date and their role in the goal line or the approach; each responsibility is a step this round or named in the approach as coming next.
- step_intents: exactly ${n}, in date order, building on each other: round 1 of the approach. Fewer, better steps: each is the real next thing, sized to the time they said they have.${n === 1 ? "\n  There is only this one session before the deadline: make its step cover everything they need by then (its parts in order, with rough minutes in youll_have), and never say a part comes later." : ""}

${STEP_RULES}

The request may end with "About this topic (Tangent's notes, not from the student)": background on the subject (its real units, stages, pitfalls). Use it to make steps specific to the subject. It is never something the student said: never cite it as "since you said" and never point a why_ref fact at it.

Write the goal line, the approach, each why and the assumptions in Tangent's voice:
${VOICE_GUIDE}`;
  const r = await callClaude(
    "planBrief",
    { system, messages: [{ role: "user", content: `Request: ${input.request}` }] },
    { format: { type: "json_schema", schema: BRIEF_SCHEMA } as Anthropic.JSONOutputFormat, label: "plan brief" }
  );
  if (!r.ok) return null;
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(messageText(r.message)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const ctx: GuardContext = {
    factIds: input.facts.map((f) => f.id),
    dates: input.dates,
    topicText: `${input.request} ${clip(json.goal_line, 240)}`,
    ownText: studentWords(input.request),
    // Round 7b FIX 2: everything a step's counts and names may come from.
    knownText: [input.request, input.weekSummary, ...input.facts.map((f) => f.text), clip(json.goal_line, 240)].join("\n"),
    goalLine: clip(json.goal_line, 240),
    today: input.today,
  };
  const steps: StepIntent[] = withFacts(readSteps(json.step_intents), input.facts).slice(0, n).map((s, i) => ({ ...s, date: input.dates[i], ...(input.times?.[i] ? { time: input.times[i] } : {}) }));
  const gated = await gateSteps(steps, ctx, input.guard, (fail) => fixSteps(fail, ctx, input));
  const rounds = gated.rounds;
  // Round 7b FIX 5: a "you said" quote is shown word for word, so it must be their words.
  const slots = gated.slots.map((s) => {
    if (s?.why_ref?.kind !== "said") return s;
    const ref = exactQuote(s.why_ref.ref, ctx.ownText ?? "");
    return { ...s, why_ref: ref ? { kind: "said" as const, ref } : null };
  });
  const kept = slots.flatMap((s, i) => (s ? [i] : []));
  const pass = slots.filter((s): s is StepIntent => !!s);
  const dropped = steps.length - pass.length;
  if (rounds > 0 || dropped > 0) console.log(`[plan-brief] gate: ${rounds} rewrite round(s), ${dropped} dropped of ${steps.length}`);
  const question = input.noQuestion ? null : clip(json.question, 200) || null;
  const factIds = Array.from(new Set(pass.filter((s) => s.why_ref?.kind === "fact").map((s) => s.why_ref!.ref)));
  const details = (Array.isArray(json.details) ? json.details : [])
    .map((d) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {}))
    .map((d) => ({ detail: clip(d.detail, 80), kind: d.kind === "date" || d.kind === "role" ? d.kind : "responsibility" }) as Detail)
    .filter((d) => d.detail)
    .slice(0, 12);
  const { approach } = keepDetails({
    goal_line: clip(json.goal_line, 240),
    approach: clipSentences(clip(json.approach, 2000), 600),
    steps: pass.map((s) => `${s.what}\n${s.youll_have}`),
    own: ctx.ownText ?? "",
    items: details,
  });
  return {
    goal_line: clip(json.goal_line, 240),
    approach,
    assumptions: (Array.isArray(json.assumptions) ? json.assumptions : []).map((a) => clip(a, 120)).filter(Boolean).slice(0, 4),
    question,
    steps: pass,
    kept,
    dropNote: dropNote(dropped),
    factIds,
  };
}

/** One rewrite of the failing steps (same count, same order). */
async function fixSteps(fail: { step: StepIntent; reason: string }[], ctx: GuardContext, input: BriefInput): Promise<StepIntent[]> {
  const system = `You fix steps in a student's plan that failed a quality check. Rewrite each one so it passes, keeping its day and purpose.
${input.dateContext}
Valid fact ids: ${ctx.factIds.join(", ") || "(none)"}. Valid dates: ${ctx.dates.join(", ")}.
A step's "time" and "date" are fixed: its why must not put it in another part of the day, or call another day free.
For an invented specific, say it generally ("the venues you like", not "the six venues"). For filler, name the concrete output. For a comfort clash, keep the purpose but do it their way (camera-shy: faceless or voiceover). For a missing skill, make this slot the small learning or "Try …" step. For a false "since you said", quote only their own words from the request (kind "said") or drop the claim. For a why that restates the step, say what the result is for (the next step, the weak spot, the deadline), not the result again. For a day mismatch, use the step's own day or leave the day out. For a why that doesn't match its step, write one about this step.
WHAT THEY'VE TOLD YOU:
${factLines(input.facts)}

${STEP_RULES}
Return exactly ${fail.length} step_intents, in the same order.`;
  const body = fail.map((f, i) => `${i + 1}. ${JSON.stringify(f.step)} — failed: ${f.reason}`).join("\n");
  const r = await callClaude(
    "planFix",
    { system, messages: [{ role: "user", content: `Request: ${input.request}\n\nSteps to fix:\n${body}` }] },
    { format: { type: "json_schema", schema: FIX_SCHEMA } as Anthropic.JSONOutputFormat, label: "plan fix" }
  );
  if (!r.ok) return fail.map((f) => f.step);
  try {
    const out = withFacts(readSteps((JSON.parse(messageText(r.message)) as { step_intents?: unknown }).step_intents), input.facts);
    return fail.map((f, i) => out[i] ?? f.step);
  } catch {
    return fail.map((f) => f.step);
  }
}

/** The kept steps as guidance for generatePlan's session writer. */
export function briefGuidance(brief: PlanBrief): string {
  if (brief.steps.length === 0) return "";
  return [
    `PLAN BRIEF (decided already; write the sessions to match, one per step, same order):`,
    `Goal: ${brief.goal_line}`,
    ...brief.steps.map((s, i) => `${i + 1}. ${s.what} (${s.when_hint}). Why: ${s.why} You'll have: ${s.youll_have}.`),
  ].join("\n");
}
