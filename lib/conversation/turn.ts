// Round 7 Phase 1: one turn of the Talk → Discovery → Ready → plan
// conversation for an explicit plan request (app/api/chat/route.ts).
//
// The goal and every answer so far ride in `planGoal` (D12), so a big goal's
// early answers survive the 12-message transcript window. A typed go after
// Ready, "just plan it" or the "skip and plan it anyway" link plans now.

import "server-only";
import { getUserTimezone } from "@/lib/store";
import { promptDateContext } from "@/lib/time";
import { buildStudentContext } from "@/lib/ai/student-context";
import { discoveryTurn, type DiscoveryResult } from "./discovery";
import { classifyAnswer, formatGoal, isReadyMessage, parseGoal, readySummary, withAnswer, type GoalState } from "./state";

export type TurnInput = {
  /** The goal, possibly with "My answers to your questions:" (the client's planGoal). */
  goalText: string;
  /** The reply to the last discovery message, when there is one. */
  answer: { question: string; answer: string } | null;
  projectId?: string | null;
  /** Phase 2: the topic's domain brief. */
  domainBrief?: string;
};

export type TurnResult =
  | { kind: "ask" | "ready"; message: string; planGoal: string; discovery: DiscoveryResult }
  | { kind: "plan"; request: string; state: GoalState; assumptions: string[]; why: string };

function planNow(state: GoalState, why: string, assumptions: string[] = [], promised: string[] = []): TurnResult {
  let request = formatGoal(state);
  // What Ready said it would build: the plan keeps that promise.
  if (promised.length) request += `\n\nWhat you said you'd build for me:\n${promised.map((l) => `- ${l}`).join("\n")}`;
  if (assumptions.length) request += `\n\nFor anything I didn't say, assume: ${assumptions.join("; ")}.`;
  return { kind: "plan", request, state, assumptions, why };
}

export async function conversationTurn(input: TurnInput): Promise<TurnResult> {
  let state = parseGoal(input.goalText);
  const afterReady = input.answer ? isReadyMessage(input.answer.question) : false;
  if (input.answer) {
    const kind = classifyAnswer(input.answer.answer, afterReady);
    const promised = afterReady ? readySummary(input.answer.question) : [];
    if (kind === "go") return planNow(state, "go after Ready", [], promised);
    if (kind === "just_plan") return planNow(state, "just plan it", [], promised);
    state = withAnswer(state, input.answer.question, input.answer.answer, kind);
  }
  const firstTurn = !input.answer && state.answers.length === 0;
  const [tz, pack] = await Promise.all([
    getUserTimezone().catch(() => "UTC"),
    buildStudentContext({ purpose: "grill", query: state.goal, projectId: input.projectId ?? null }).catch(() => null),
  ]);
  const result = await discoveryTurn({
    state,
    context: pack?.text ?? "",
    dateContext: promptDateContext(tz),
    domainBrief: input.domainBrief,
    firstTurn,
    afterReady,
    projectId: input.projectId ?? null,
  }).catch((e) => {
    console.warn("[discovery] failed:", e instanceof Error ? e.message : e);
    return null;
  });
  // No discovery (an API failure): never block. Plan from what we have.
  if (!result) return planNow(state, "discovery unavailable");
  console.log(`[discovery] ${result.domain}/${result.size} asked=${state.answers.length} conf=${result.confidence.toFixed(2)} open=[${result.open.join(",")}] → ${result.decision}`);
  if (result.decision === "plan") return planNow(state, "enough on the first turn", result.assumptions);
  return { kind: result.decision, message: result.message, planGoal: formatGoal(state), discovery: result };
}
