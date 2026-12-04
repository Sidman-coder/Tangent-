// Round 7 Phase 1: one turn of the Talk → Discovery → Ready → plan
// conversation for an explicit plan request (app/api/chat/route.ts).
//
// The goal and every answer so far ride in `planGoal` (D12), so a big goal's
// early answers survive the 12-message transcript window. A typed go after
// Ready, "just plan it" or the "skip and plan it anyway" link plans now.
//
// Phase 2: discovery reads the topic's knowledge brief; the plan reads the
// planning brief (checked on the web when the model wasn't sure).

import "server-only";
import { getUserTimezone } from "@/lib/store";
import { promptDateContext } from "@/lib/time";
import { buildStudentContext } from "@/lib/ai/student-context";
import { discoveryTurn, type DiscoveryResult } from "./discovery";
import { knowledgeBrief, planningBrief, type DomainBrief } from "./domain-brief";
import { ASSUME_HEAD, BRIEF_HEAD, PROMISED_HEAD, classifyAnswer, formatGoal, hasExtra, isReadyMessage, parseGoal, readySummary, withAnswer, type GoalState } from "./state";

export type TurnInput = {
  /** The goal, possibly with "My answers to your questions:" (the client's planGoal). */
  goalText: string;
  /** The reply to the last discovery message, when there is one. */
  answer: { question: string; answer: string } | null;
  projectId?: string | null;
  /** Round 8 slip 4: Tangent's earlier messages in this talk, oldest first. */
  said?: string[];
  /** Phase 2: the topic's domain brief, when the caller already has one (evals). */
  domainBrief?: string;
};

export type TurnResult =
  | { kind: "ask" | "ready"; message: string; planGoal: string; discovery: DiscoveryResult }
  | { kind: "plan"; request: string; state: GoalState; assumptions: string[]; why: string; brief: DomainBrief | null };

/** Names and places the student typed in answers: never part of a search. */
function personalWords(state: GoalState): string[] {
  const goal = ` ${state.goal.toLowerCase()} `;
  const words = state.answers.flatMap((x) => x.a.match(/\b[A-Z][a-z]{2,}\b/g) ?? []);
  return Array.from(new Set(words)).filter((w) => !goal.includes(` ${w.toLowerCase()} `));
}

async function planNow(state: GoalState, why: string, assumptions: string[] = [], promised: string[] = []): Promise<TurnResult> {
  let request = formatGoal({ ...state, kept: undefined });
  // What Ready said it would build: the plan keeps that promise.
  if (promised.length) request += `\n\n${PROMISED_HEAD}\n${promised.map((l) => `- ${l}`).join("\n")}`;
  if (assumptions.length) request += `\n\n${ASSUME_HEAD} ${assumptions.join("; ")}.`;
  const brief: DomainBrief | null = await planningBrief(state.goal, personalWords(state)).catch(() => null);
  if (brief) request += `\n\n${BRIEF_HEAD}\n${brief.block}`;
  return { kind: "plan", request, state, assumptions, why, brief };
}

export async function conversationTurn(input: TurnInput): Promise<TurnResult> {
  let state = parseGoal(input.goalText);
  const afterReady = input.answer ? isReadyMessage(input.answer.question) : false;
  if (input.answer) {
    const kind = classifyAnswer(input.answer.answer, afterReady);
    const promised = afterReady ? [...(state.kept ?? []), ...readySummary(input.answer.question)] : [];
    if (kind === "go") return planNow(state, "go after Ready", [], promised);
    if (kind === "just_plan") return planNow(state, "just plan it", [], promised);
    // "nope, looks good. I've got Quizlet": the go, with the detail kept for the plan.
    if (kind === "go_extra") return planNow(withAnswer(state, input.answer.question, input.answer.answer, kind), "go after Ready", [], promised);
    // Round 7 Phase 4 (D56): one updated Ready at most. A second extra is kept
    // and the plan is built, so Ready never loops.
    if (kind === "extra" && afterReady && hasExtra(state)) return planNow(withAnswer(state, input.answer.question, input.answer.answer, kind), "second extra after Ready", [], promised);
    state = withAnswer(state, input.answer.question, input.answer.answer, kind);
  }
  const firstTurn = !input.answer && state.answers.length === 0;
  const [tz, pack, kb] = await Promise.all([
    getUserTimezone().catch(() => "UTC"),
    buildStudentContext({ purpose: "grill", query: state.goal, projectId: input.projectId ?? null }).catch(() => null),
    input.domainBrief ? Promise.resolve(null) : knowledgeBrief(state.goal).catch(() => null),
  ]);
  const result = await discoveryTurn({
    state,
    context: pack?.text ?? "",
    dateContext: promptDateContext(tz),
    domainBrief: input.domainBrief ?? kb?.block,
    firstTurn,
    afterReady,
    projectId: input.projectId ?? null,
    said: input.said ?? (input.answer ? [input.answer.question] : []),
    outline: afterReady && input.answer ? readySummary(input.answer.question) : [],
  }).catch((e) => {
    console.warn("[discovery] failed:", e instanceof Error ? e.message : e);
    return null;
  });
  // No discovery (an API failure): never block. Plan from what we have.
  if (!result) return planNow(state, "discovery unavailable");
  console.log(`[discovery] ${result.domain}/${result.size} asked=${state.answers.length} conf=${result.confidence.toFixed(2)} open=[${result.open.join(",")}] → ${result.decision}`);
  if (result.decision === "plan") return planNow(state, "enough on the first turn", result.assumptions);
  return { kind: result.decision, message: result.message, planGoal: formatGoal({ ...state, kept: result.kept }), discovery: result };
}
