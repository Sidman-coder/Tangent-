// Round 7 Phase 1: discovery. One FAST call per turn reads the goal, the
// answers so far and what Tangent already knows, and returns the goal's size,
// each slot's status, the facts the latest answer taught, a confidence, and
// the next 1–2 questions. Code then gates it (budget, at most 2 per message,
// no re-asks, must-haves, the opener) and decides: ask, Ready or plan
// (lib/conversation/state.ts decide).

import type Anthropic from "@anthropic-ai/sdk";
import { callClaude, messageText } from "@/lib/ai/call";
import { addContextEntry } from "@/lib/store";
import { FACT_CATEGORIES, type FactCategory } from "@/lib/student/facts";
import { honestSaid, isTheirs } from "../said";
import { VOICE_GUIDE } from "./voice";
import { DISCOVERY, domainFor, orderedSlots, sizeHint, turnSize, type GoalSize, type SlotDef } from "./discovery-config";
import { countAsked, decide, questionsAllowed, SKIPPED, type Decision, type GoalState } from "./state";
import { clip, composeMessage, gateQuestions, keptLines, type DiscoveryQuestion } from "./compose";
import { alreadyAnswered, enoughFor, isTimeQuestion, dateAsked, isDateQuestion, closedSlots, fillQuestions, leadForQuestions, mustLeft } from "./big-goal";

export type { DiscoveryQuestion } from "./compose";
export type SlotStatus = "known" | "answered" | "skipped" | "assume" | "open";

export type DiscoveryResult = {
  decision: Decision;
  size: GoalSize;
  domain: string;
  /** The text to show: the reaction, the opener on the first turn, the questions or the Ready summary. */
  message: string;
  questions: DiscoveryQuestion[];
  /** Ready's 2–3 lines: what Tangent will build. */
  summary: string[];
  /** The last Ready's lines this update keeps without repeating (slip 4). */
  kept: string[];
  /** Defaults for what's unknown, carried into the plan request. */
  assumptions: string[];
  confidence: number;
  sufficient: boolean;
  /** Slots still open after this turn. */
  open: string[];
  /** Facts the latest answer taught (saved through the fact path). */
  learned: { fact: string; about: "person" | "goal"; category: FactCategory }[];
};

export type DiscoveryInput = {
  state: GoalState;
  /** The student's context pack text (facts, week, capacity). */
  context: string;
  dateContext: string;
  /** Phase 2: the topic's domain brief (units, pitfalls, key questions). */
  domainBrief?: string;
  /** The first discovery turn of an explicit request (D9: enough means plan now). */
  firstTurn: boolean;
  /** The last message was Ready and this is new information (a fresh Ready). */
  afterReady: boolean;
  /** The goal is already a project: goal facts are saved on it. */
  projectId?: string | null;
  /** Round 8 slip 4: what Tangent already said in this talk, oldest first. */
  said?: string[];
  /** The last Ready's lines, when this turn updates it. */
  outline?: string[];
};

const SCHEMA = {
  type: "object",
  properties: {
    size: { type: "string", enum: ["small", "medium", "big"] },
    lead: { type: "string" },
    slots: {
      type: "array",
      items: {
        type: "object",
        properties: {
          key: { type: "string" },
          status: { type: "string", enum: ["known", "answered", "skipped", "assume", "open"] },
          value: { type: "string" },
        },
        required: ["key", "status", "value"],
        additionalProperties: false,
      },
    },
    learned: {
      type: "array",
      items: {
        type: "object",
        properties: {
          fact: { type: "string" },
          about: { type: "string", enum: ["person", "goal"] },
          category: { type: "string", enum: [...FACT_CATEGORIES] },
        },
        required: ["fact", "about", "category"],
        additionalProperties: false,
      },
    },
    confidence: { type: "number" },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slot: { type: "string" },
          text: { type: "string" },
          kind: { type: "string", enum: ["choice", "open", "choice+other"] },
          choices: { type: "array", items: { type: "string" } },
        },
        required: ["slot", "text", "kind", "choices"],
        additionalProperties: false,
      },
    },
    summary: { type: "array", items: { type: "string" } },
    assumptions: { type: "array", items: { type: "string" } },
  },
  required: ["size", "lead", "slots", "learned", "confidence", "questions", "summary", "assumptions"],
  additionalProperties: false,
} as const;

function slotLines(slots: SlotDef[]): string {
  return slots.map((s) => `- ${s.key} (${s.stage}${s.must ? ", must-have" : ""}; usually ${s.kind}): ${s.ask}`).join("\n");
}

function answerLines(state: GoalState): string {
  if (state.answers.length === 0) return "(none yet: this is the first discovery turn)";
  return state.answers.map((a) => `- Asked: ${a.q || "(their own words)"}\n  They said: ${a.a}`).join("\n");
}

export function discoverySystem(input: DiscoveryInput, domain: string, allowed: number): string {
  const sizes = DISCOVERY.sizes;
  return `You are Tangent, a planning companion for a high-school student. They want help with a goal. Before planning it, you find out what you need to plan it around THEM, a little at a time, like a friend who's good at this, not a form.
${input.dateContext}

${VOICE_GUIDE}

THE SLOTS FOR THIS KIND OF GOAL (${domain}), in asking order. Ask logistics first, then constraints, then personal fit, then why and what success looks like:
${slotLines(orderedSlots(domain))}
You may use a better slot key when the goal needs one (e.g. "units", "camera", "guests").
${input.domainBrief ? `\nWHAT THIS TOPIC USUALLY INVOLVES (use it to make questions specific, e.g. name the real units):\n${input.domainBrief}\n` : ""}
Return:
- size: small (one quiz, one assignment, a few days: ${sizes.small.min}–${sizes.small.max} questions), medium (a test, a skill, an account: ${sizes.medium.min}–${sizes.medium.max}), big (a wedding, a science fair build, SAT prep, starting a club: ${sizes.big.min}–${sizes.big.max}).
- lead: ${input.afterReady ? "one short sentence acknowledging exactly what they just added and what it changes (e.g. \"Saturdays are out, so the long session moves to Sunday.\"). The summary below is updated with it." : countAsked(input.state.answers) === 0 ? "one warm, specific sentence about their goal (no question, no plan)." : "one short sentence reacting ONLY to the new detail in their last answer (no question). Never restate the goal or an earlier answer, never praise the goal again, and never reuse an opener or praise word from an earlier turn (\"Love that\", \"Smart\", \"Got it\"). Plain is fine: \"Three evenings works.\""}
- slots: every slot above, each with status: known (already in their context or the goal's words), answered (they told you in this conversation), skipped (they skipped it), assume (fine to default; say the default in value), open (still worth asking). value = what you know or the default.
  On a big goal never assume a must-have slot: it is open until they answer or skip it. A big goal needs at least ${sizes.big.min} questions over several messages, so keep asking (the must-haves, then what's still open) until then, and don't say you have enough before that.
- learned: facts from their LATEST answer only, in second person ("You're shy on camera"). about = "person" for how they work, their comfort, personality, schedule or life; "goal" for facts only about this goal. Nothing sensitive (health details, family conflict, money troubles). [] when nothing new.
- confidence: 0 to 1, how sure you are you could plan this well for them right now.
- questions: ${allowed === 0 ? "[] (no more questions this turn)." : `the next ${allowed === 1 ? "1 question" : "1 or 2 questions"} for open slots, in asking order. Only ask what would change the plan. Never ask anything known, answered or skipped, or anything in their context.
  Each: slot, text (one short, friendly question ending in "?", without the options), kind and choices:
  - "choice" when the answers are few or known (2–5 choices, short, the likely real options, e.g. the actual units of the course).
  - "choice+other" when there are common answers but theirs might differ (2–5 choices; "something else" is added for you).
  - "open" when the answer is personal, creative or unknown (choices []).
  Ask every open must-have slot (the date, the time they have each week) before any nice-to-have.
  Your first questions are the ones whose answers change the plan most: what they already have or can do, and the time they have. Skip a deadline question for something with no real deadline (learning guitar).
  A skip is only about the question they skipped: keep asking the other must-haves.
  Each question asks one thing ("When is it?", not "Which test is it, and when?"). One subject, one question: never ask about the same thing twice in different words (which units are done, then which are ahead). If they're unsure, assume it, say so in value, and move on.
  Put the options that fit THEM in choices; a shy or terse student gets choices, not an open question.`}
- summary: 2 or 3 short lines of what you'd build for them right now, specific (what each part of round 1 is), using what they said. Round 1 is about one week: promise only what fits in it. Never name a weekday, a date, a deadline or a number of sessions they didn't give you, and never promise later weeks or rounds.${input.outline?.length ? `\n  You already showed them this outline. Keep a line word for word unless their last message changes it:\n${input.outline.map((l) => `  - ${l}`).join("\n")}` : ""}
- assumptions: 0–4 short defaults for slots you'd have to assume ("45-minute sessions", "starting from the basics").

WHAT YOU ALREADY KNOW ABOUT THEM (never ask any of this again):
${input.context || "(nothing yet)"}`;
}

/** One discovery turn: the call, the gate, the decision, and the facts saved. */
export async function discoveryTurn(input: DiscoveryInput): Promise<DiscoveryResult | null> {
  const goal = input.state.goal;
  const domain = domainFor(goal);
  const asked = countAsked(input.state.answers);
  const hinted = sizeHint(goal);
  // Allowed this message: the most any size could still take; trimmed below once the size is known.
  const allowed = input.afterReady ? 0 : questionsAllowed(asked, DISCOVERY.sizes[hinted ?? "big"], DISCOVERY.perMessage);
  const r = await callClaude(
    "discover",
    {
      system: discoverySystem(input, domain, allowed),
      messages: [{ role: "user", content: `Goal: ${goal}\n\nAnswers so far:\n${answerLines(input.state)}` }],
    },
    { format: { type: "json_schema", schema: SCHEMA } as Anthropic.JSONOutputFormat, label: "discover" }
  );
  if (!r.ok) {
    console.warn(`[discovery] call failed: ${r.status} ${r.error}`);
    return null;
  }
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(messageText(r.message)) as Record<string, unknown>;
  } catch {
    // Round 7 Phase 4: a cut-off JSON reply was a silent "discovery unavailable".
    console.warn(`[discovery] unreadable JSON (stop: ${r.message.stop_reason})`);
    return null;
  }
  const size = turnSize({ goal, domain, asked, model: json.size === "small" || json.size === "big" ? json.size : "medium" });
  const budget = DISCOVERY.sizes[size];
  const slots = (Array.isArray(json.slots) ? json.slots : [])
    .map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : {}))
    .map((s) => ({ key: clip(s.key, 32), status: (["known", "answered", "skipped", "assume", "open"].includes(String(s.status)) ? s.status : "open") as SlotStatus, value: clip(s.value, 160) }))
    .filter((s) => s.key);
  const slotState = new Map(slots.map((s) => [s.key, { status: s.status as string, value: s.value }]));
  // Round 8 loop 1: a date they've answered (or been asked twice) is never asked again.
  const dated = dateAsked(input.state.answers);
  if (dated && slotState.get("date")?.status !== "known") slotState.set("date", { status: "answered", value: slotState.get("date")?.value ?? "" });
  const defs = orderedSlots(domain);
  // Must-haves come from config: each one known, answered, skipped or (small and medium goals) assumable.
  const mustOpen = mustLeft(size, defs, slotState);
  const confidence = typeof json.confidence === "number" ? Math.max(0, Math.min(1, json.confidence)) : 0;
  const sufficient = enoughFor({ size, mustOpen: mustOpen.length, confidence, minConfidence: DISCOVERY.minConfidence, asked, min: budget.min });
  const askedTexts = input.state.answers.flatMap((a) => a.q.split(" / ")).filter(Boolean);
  const canAsk = Math.min(allowed, questionsAllowed(asked, budget, DISCOVERY.perMessage));
  const timeKnown = ["time", "week"].some((k) => slotState.get(k)?.status === "known" && slotState.get(k)?.value);
  const own = gateQuestions(json.questions, { skip: (q) => (dated && isDateQuestion(q.text)) || (timeKnown && isTimeQuestion(q.text)) || alreadyAnswered(q, input.state.answers), asked: askedTexts, closed: closedSlots(size, slotState, asked < budget.min), allowed: canAsk });
  // Round 7b FIX 2: a big goal with no model question left gets the config's own.
  const questions = fillQuestions({ size, defs, slots: slotState, askedTexts, questions: own, allowed: canAsk, asked, min: budget.min, skips: input.state.answers.filter((a) => a.a === SKIPPED).length });
  const decision = decide({ asked, budget, sufficient, questionsLeft: questions.length, firstTurn: input.firstTurn, afterReady: input.afterReady });
  const theirWords = [goal, ...input.state.answers.map((a) => a.a)].join("\n");
  const summary = (Array.isArray(json.summary) ? json.summary : []).map((l) => honestSaid(clip(l, 160), theirWords)).filter(Boolean).slice(0, 3);
  const assumptions = (Array.isArray(json.assumptions) ? json.assumptions : []).map((l) => clip(l, 120)).filter(Boolean).slice(0, 4);
  const learned = (Array.isArray(json.learned) ? json.learned : [])
    .map((f) => (f && typeof f === "object" ? (f as Record<string, unknown>) : {}))
    .map((f) => ({
      fact: clip(f.fact, 200),
      about: (f.about === "goal" ? "goal" : "person") as "person" | "goal",
      category: (FACT_CATEGORIES as readonly string[]).includes(String(f.category)) ? (f.category as FactCategory) : "how_you_work",
    }))
    .filter((f) => f.fact)
    .slice(0, 4);
  // Saved through the fact path (sensitive and vague facts are refused there).
  // Person facts are global; goal facts only on an existing project (D11).
  if (input.state.answers.length > 0) void saveLearned(learned, input.projectId ?? null, theirWords);
  // Round 8 slip 5: a hedged answer is "you mentioned", never "you said".
  const reaction = honestSaid(clip(json.lead, 240), theirWords);
  const message = composeMessage(decision, { lead: decision === "ask" ? leadForQuestions(reaction) : reaction, firstTurn: asked === 0, questions: decision === "ask" ? questions : [], summary, updated: input.afterReady, said: input.said });
  return {
    decision,
    size,
    domain,
    message,
    questions: decision === "ask" ? questions : [],
    summary,
    kept: input.afterReady ? keptLines(summary, input.outline ?? []) : [],
    assumptions,
    confidence,
    sufficient,
    open: slots.filter((s) => s.status === "open").map((s) => s.key),
    learned,
  };
}

async function saveLearned(learned: DiscoveryResult["learned"], projectId: string | null, theirWords: string): Promise<void> {
  // One at a time (Round 7b FIX 3): saved together, two wordings of one fact
  // each looked before the other was there, and both were kept.
  for (const f of learned) {
    if (f.about !== "person" && !projectId) continue;
    await addContextEntry({
      category: f.about === "goal" ? "goal" : f.category === "schedule" ? "commitment" : "preference",
      fact: f.fact,
      source: "chat",
      // Round 8: Tangent's own conclusion is a guess, so no step can say "you said" about it.
      factSource: isTheirs(f.fact, theirWords) ? "said" : "guessed",
      factCategory: f.category,
      projectId: f.about === "goal" ? projectId : null,
    }).catch((e) => console.warn("[discovery] fact not saved:", e instanceof Error ? e.message : e));
  }
}
