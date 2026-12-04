// The /api/chat replies, shared by the route and the Pipeline V2 intake
// (lib/pipeline/intake.ts). Moved here unchanged from app/api/chat/route.ts:
// a Next route file can only export route handlers.

import "server-only";
import { handlePendingAnswer, handleVoiceText, type PlanProgress, type VoiceOptions } from "@/lib/voice-handler";
import type { PendingQuestion } from "@/lib/pending-question";
import { extractContextFacts } from "@/lib/context-extract";
import { ensureAreaProjects, getUserTimezone } from "@/lib/store";
import { promptDateContext } from "@/lib/time";
import { humanizeDates } from "@/lib/human-dates";
import { buildStudentContext } from "@/lib/ai/student-context";
import { reliefSuggestion } from "@/lib/spacing";
import { callClaude, messageText, streamClaude } from "@/lib/ai/call";
import { cacheHistory, withDateLast } from "@/lib/ai/cache";
import { chatTier } from "@/lib/ai/models";
import { recallable, recallBlock } from "@/lib/student/recall";
import { serverFailureMessage } from "@/lib/friendly-error";
import { VOICE_GUIDE } from "@/lib/conversation/voice";
import { keepLimits, limitsNote } from "@/lib/conversation/limits";
import { freshReply } from "@/lib/conversation/repeats";
import { OFFER_AGAIN, OFFER_LINE, isPlanOffer } from "@/lib/conversation/state";
import { honestSaid } from "@/lib/said";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export const PLAN_SYSTEM = `You are TANGENT AI in Plan mode — a thinking partner for planning time.
The student's local date and time are given at the end of their latest message.
In Plan mode you never add, move, or delete anything; you help the user work out what to do and when.
- Use the student context below: their real overdue work, this week's tasks, deadlines, capacity and goals. Plan from it directly.
- Ask at most one short clarifying question, and only for something essential the context doesn't already answer.
- When you propose a schedule, list each session on its own line as "Day, date — time — what", 3 to 10 lines.
- Keep it under 150 words. Plain text only: no markdown headings, bold, tables, JSON, or code fences. Simple "- " bullets are fine.
- End a proposed schedule with: "Switch to Calendar and say \"add this plan\" to put it on your calendar."`;

/** Pipeline V2 only: talk it through one question at a time, and finish a
 *  schedule cleanly so the app can offer to add it. */
export const PLAN_FOLLOWUP = `
- Ask one short question per reply and wait for the answer before asking the next.
- Only list a schedule once you have what you need; then list every session and end without a question.`;

/** Earlier turns, newest last, trimmed — lets Calendar mode resolve "add this plan". */
export function conversationContext(messages: { role: string; content: string }[]): string | undefined {
  const earlier = messages.slice(0, -1).slice(-4);
  if (earlier.length === 0) return undefined;
  const text = earlier.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n");
  return text.length > 2400 ? text.slice(-2400) : text;
}

export async function planReply(
  messages: { role: "user" | "assistant"; content: string }[],
  opts: { followUp?: boolean; projectNote?: string; onText?: (textSoFar: string) => void } = {}
): Promise<string> {
  // Static system, settled history cached, date last (lib/ai/cache.ts). The
  // history breakpoint only takes effect once a long talk passes the minimum.
  // Plan mode used to know nothing about the student: "plan my week" with ten
  // overdue items asked them what they needed to do. It now gets the same
  // picture every other AI step does (lib/ai/student-context.ts).
  const lastAsk = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const picture = await buildStudentContext({ purpose: "plan", query: lastAsk }).then((c) => c.text).catch(() => "");
  const base = opts.followUp ? PLAN_SYSTEM + PLAN_FOLLOWUP : PLAN_SYSTEM;
  const projectNote = opts.projectNote ?? "";
  // Master fix Phase 4: streamed to the chat as it's written when asked.
  const request = {
    system: picture
      ? [
          { type: "text" as const, text: base },
          { type: "text" as const, text: `STUDENT CONTEXT — their real schedule, work and goals. Start from this; never ask for anything it already answers:\n${picture}${projectNote ? `\n\n${projectNote}` : ""}` },
        ]
      : base,
    messages: withDateLast(cacheHistory(messages.slice(-12)), promptDateContext(await getUserTimezone())),
  };
  const onText = opts.onText;
  // Round 2 F.2: a quick question in a task or project chat gets the FAST
  // model; planning talk (and every Pipeline V2 follow-up) stays on SMART.
  const tier = opts.followUp ? "SMART" : chatTier(messages);
  const res = onText
    ? await streamClaude("chatPlan", request, { tier, onText: (t) => onText(cleanPlanText(t)) })
    : await callClaude("chatPlan", request, { tier });
  if (!res.ok) throw new Error(res.budgetExceeded ? res.error : `Anthropic error ${res.status}`);
  const text = messageText(res.message);
  if (!text) throw new Error("Empty plan reply");
  return cleanPlanText(text);
}

/** Overnight 2 (L10, L11): answers wrote ISO dates, invented a "late-night
 *  work block", put "right after school" on Thanksgiving and drifted to
 *  another project. Shared by the answer and talk prompts. */
const GROUNDING = `- Write dates the way a person says them ("Monday, Nov 23"), never as 2026-11-23.
- Only name blocks, classes, shifts and events that are in their context. If a day is a holiday or break, there's no school that day; don't say "after school".
- In a project's chat, stay on that project unless they ask about something else.`;

/** Round 4 Phase 4: Home's answers, shown under the box. */
export const ANSWER_SYSTEM = `You are Tangent, a planning companion for a high-school student. They typed into Tangent's Home box, and your reply appears right under it.
- Answer what they asked, directly, in the first sentence. Then give the specifics that make it useful to them.
- Build the answer from their own work, given below: name their projects, the steps they've already finished, and what's next. Never ask about something the context already tells you (their goal, what a project is about, what they've done).
- If they ask how they're doing, say what's finished, what's next, and whether they're on pace.
- If the answer suggests new work for a project, end with one short line offering it, like "Want me to plan these as your next steps?" Never add anything yourself.
- If something you need is truly missing, give your best answer first and ask one short question at the end.
${GROUNDING}
- Under 130 words. Plain sentences and simple "- " bullets. No headings, tables, bold or code. Warm and plain, like a sharp older friend; no hype.
- Never give medical, legal or financial advice. If they seem in real distress, be kind and suggest talking to a trusted adult or calling or texting 988 (US).`;

/** A question, answered from the student's context and the projects it's about. */
export async function answerReply(
  messages: { role: "user" | "assistant"; content: string }[],
  opts: { projectNotes?: string[]; onText?: (textSoFar: string) => void } = {}
): Promise<string> {
  const lastAsk = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const picture = await buildStudentContext({ purpose: "plan", query: lastAsk }).then((c) => c.text).catch(() => "");
  const notes = (opts.projectNotes ?? []).filter(Boolean).join("\n\n");
  const context = [picture, notes ? `THEIR PROJECTS (steps marked done are finished):\n${notes}` : ""].filter(Boolean).join("\n\n");
  const request = {
    system: context
      ? [
          { type: "text" as const, text: ANSWER_SYSTEM },
          { type: "text" as const, text: `STUDENT CONTEXT — answer from this:\n${context}` },
        ]
      : ANSWER_SYSTEM,
    messages: withDateLast(cacheHistory(messages.slice(-12)), promptDateContext(await getUserTimezone())),
  };
  const tier = chatTier(messages);
  const onText = opts.onText;
  const res = onText
    ? await streamClaude("chatPlan", request, { tier, onText: (t) => onText(humanizeDates(cleanPlanText(t))) })
    : await callClaude("chatPlan", request, { tier });
  if (!res.ok) throw new Error(res.budgetExceeded ? res.error : `Anthropic error ${res.status}`);
  const text = messageText(res.message);
  if (!text) throw new Error("Empty answer");
  return humanizeDates(cleanPlanText(text));
}

/** Round 5A 2.1: talk mode. A goal or a question gets a real answer first,
 *  written for the student, with markdown. Planning happens only when they
 *  ask (lib/pipeline/talk-route.ts). */
export const TALK_SYSTEM = `You are Tangent, a planning companion for a high-school student. They're talking to you; this is a conversation, not a form.
- Give a real, specific answer to what they said, the way a sharp older friend who knows the subject would. Name concrete things: resources, topics, techniques, numbers, the order to do them in. Avoid generic advice ("stay consistent", "work hard", "you're aiming for a top result").
- Fit the answer to them. Use their schedule, projects and what they've told you, given below. Never ask for something that's already there.
- You may use markdown: a short "## " heading or two, "- " lists, and **bold** for the few words that matter. Keep it scannable, under 220 words.
- If one or two facts about them would change your advice and aren't known, ask them at the end, as at most 2 short questions. Otherwise ask nothing.
- Bring up something they've told you only when it's about this topic or about how they work (time, energy, comfort). Never tie this to another goal or project of theirs that they didn't mention.
- Don't offer to plan, schedule or add anything; the app shows its own button for that. Never say you added something.
${GROUNDING}
- Never give medical, legal or financial advice. If they seem in real distress, be kind and suggest talking to a trusted adult or calling or texting 988 (US).

${VOICE_GUIDE}`;

/** Round 7 (D15): a goal they could plan. The answer stays a real answer;
 *  questions wait for discovery, and code adds the plan offer line. */
export const TALK_OFFER_NOTE = `THIS IS A GOAL THEY COULD PLAN. Answer it well, then stop: ask no questions at the end (if they want a plan, you'll ask what you need then) and don't offer a plan yourself; a line offering one is added after your answer. If they haven't said when a test, event or deadline is, never assume, guess or state a date for it, and never say "today" or "this week" about it.`;

/** They asked to hear it again, so repeating is the answer. */
const AGAIN = /\b(?:again|repeat|remind me|one more time|you said|you told me|what was|what were|recap|sum(?:marize| up)?)\b/i;

/** Talk mode's reply, streamed as markdown. `facts` power "Since you mentioned…" (R2). */
export async function talkReply(
  messages: { role: "user" | "assistant"; content: string }[],
  opts: { projectId?: string | null; projectNotes?: string[]; onText?: (textSoFar: string) => void; offer?: boolean } = {}
): Promise<{ text: string; factIds: string[] }> {
  const lastAsk = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  // Round 7b FIX 3: facts about this talk, or about how they work; never an unrelated goal.
  const topic = messages.filter((m) => m.role === "user").slice(-4).map((m) => m.content).join(" ");
  const ctx = await buildStudentContext({ purpose: "chat", query: lastAsk, projectId: opts.projectId ?? null, topic }).catch(() => null);
  const recall = recallBlock(ctx?.factsUsed ?? []);
  const notes = (opts.projectNotes ?? []).filter(Boolean).join("\n\n");
  const context = [ctx?.text ?? "", notes ? `THEIR PROJECTS (steps marked done are finished):\n${notes}` : "", recall].filter(Boolean).join("\n\n");
  // Round 8: the days and hours they ruled out bind this reply too.
  const mine = messages.filter((m) => m.role === "user").map((m) => m.content);
  const system = [TALK_SYSTEM, opts.offer ? TALK_OFFER_NOTE : "", limitsNote(mine)].filter(Boolean).join("\n\n");
  const request = {
    system: context
      ? [
          { type: "text" as const, text: system },
          { type: "text" as const, text: `STUDENT CONTEXT:\n${context}` },
        ]
      : system,
    messages: withDateLast(cacheHistory(messages.slice(-12)), promptDateContext(await getUserTimezone())),
  };
  const onText = opts.onText;
  // Round 8 slips 4 and 5: no sentence an earlier reply said, and "you said" only for what they said outright.
  const own = mine.join("\n");
  const said =messages.filter((m) => m.role === "assistant").map((m) => m.content);
  const tidy = (t: string) => honestSaid(keepLimits(AGAIN.test(lastAsk) ? t : freshReply(t, said), mine), own);
  const res = onText ? await streamClaude("talk", request, { onText: (t) => onText(tidy(humanizeDates(t.trim()))) }) : await callClaude("talk", request);
  if (!res.ok) throw new Error(res.budgetExceeded ? res.error : `Anthropic error ${res.status}`);
  const text = tidy(humanizeDates(messageText(res.message).replace(/```[\s\S]*?```/g, "").trim()));
  if (!text) throw new Error("Empty talk reply");
  if (opts.offer) {
    // Discovery comes before any plan, and the offer says so. A stray closing
    // question is dropped: discovery asks (lib/conversation/state.ts acceptedOffer).
    const answer = text.replace(/\n+[^\n]*\?\s*$/, "").trim() || text;
    // Round 8 slip 4: the same offer is never made twice in the same words.
    const offered = `${answer}\n\n${said.some(isPlanOffer) ? OFFER_AGAIN : OFFER_LINE}`;
    onText?.(offered);
    return { text: offered, factIds: recallable(ctx?.factsUsed ?? []).map((f) => f.id) };
  }
  return { text, factIds: recallable(ctx?.factsUsed ?? []).map((f) => f.id) };
}

/** Code fences and bold are dropped: schedule lines must stay parseable
 *  (lib/pipeline/plan-text.ts). The chat renders the rest as Markdown. */
function cleanPlanText(text: string): string {
  return text.replace(/```[\s\S]*?```/g, "").replace(/\*\*(.+?)\*\*/g, "$1").trim();
}

export function lastUserMessage(messages: { role: string; content: string }[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") return messages[i].content.trim();
  }
  return "";
}

// Fire-and-forget: extract durable facts about the user from this exchange and
// store them in the rolling context file. Never awaited — must not block the
// response. Runs in-process so it keeps this request's signed-in student (an
// HTTP call to /api/context carried no session cookie and was rejected).
export function extractContextFireAndForget(userMessage: string, finalResponse: string): void {
  void extractContextFacts(`User: ${userMessage}
Assistant: ${finalResponse}`, "chat").catch((e) => {
    console.error("[api/chat] context extraction failed:", e instanceof Error ? e.message : e);
  });
  // Round 5A Phase 3: "I work at Target" gives the student a Work project.
  // Only the student's own words count, and this never throws.
  void ensureAreaProjects({ chatMentions: [userMessage] });
}

export type CalendarReplyOptions = {
  source?: "typed" | "voice";
  /** Asked from inside a Project, or "New project" (app/api/chat). */
  project?: Pick<VoiceOptions, "projectId" | "projectGoal" | "forcePlan">;
  /** Offer a preview card (Pipeline V2, flag on only). Off for surfaces that
   *  can't show one, like the Projects chat. Default on. */
  preview?: boolean;
  /** Pipeline V2 (B1): one task, never a plan ("Just add one task", or the
   *  router's add_task). */
  forceTask?: boolean;
};

/** Calendar mode: run the command through the voice pipeline and describe the result. */
export async function calendarReply(
  messages: { role: "user" | "assistant"; content: string }[],
  userText: string,
  onProgress?: (event: PlanProgress) => void,
  opts: CalendarReplyOptions = {}
): Promise<Record<string, unknown>> {
  const { source, project, preview = true, forceTask } = opts;
  let voiceRes: Response | null = null;
  try {
    voiceRes = await handleVoiceText(userText, { context: conversationContext(messages), onProgress, preview, source, forceTask, ...project });
  } catch (err) {
    console.error("[api/chat] Voice pipeline error:", err);
  }
  return replyFromVoice(voiceRes, userText, project);
}

/**
 * The reply to an answer to a pending question (lib/pending-question.ts, A1),
 * or null when the answer is a new request: the caller then routes it as
 * usual and the question is dropped.
 */
export async function pendingAnswerReply(
  answer: string,
  question: PendingQuestion,
  opts: CalendarReplyOptions = {}
): Promise<Record<string, unknown> | null> {
  const { source, preview = true } = opts;
  const res = await handlePendingAnswer(answer, question, { preview, source });
  return res ? replyFromVoice(res, answer, undefined) : null;
}

/** Describes a voice-pipeline result in the chat reply's shape. */
async function replyFromVoice(
  voiceRes: Response | null,
  userText: string,
  project: CalendarReplyOptions["project"]
): Promise<Record<string, unknown>> {
  // Step 1 — Execute command via voice pipeline. Called in-process: the old
  // HTTP self-call to NEXT_PUBLIC_BASE_URL failed whenever the app wasn't on
  // localhost:3000 (Vercel, another port), silently degrading to plain chat.
  let voiceResponse = "";
  let voiceAction = "";
  let voiceOk = false;
  let voiceError = "";
  let voiceActionId: string | undefined;
  let voicePending: { id: string; kind: string; message: string } | undefined;
  let voiceSourcesChecked: string[] | undefined;
  let voicePlan: { id: string; title: string; taskCount: number; color: string } | undefined;
  let voiceCount: number | undefined;
  let voiceTaskId: string | undefined;
  let voiceTaskDate: string | undefined;
  let voiceChangeSet: unknown;
  let voicePreview: unknown;
  let voiceQuestions: unknown;
  let voicePendingQuestion: unknown;
  let voiceBrief: unknown;
  let voicePlanQuestion = false;
  try {
    if (!voiceRes) throw new Error("no response");
    const voiceData = (await voiceRes.json()) as {
      response?: string;
      action?: string;
      ok?: boolean;
      error?: string;
      actionId?: string;
      pending?: { id: string; kind: string; message: string };
      sourcesChecked?: string[];
      plan?: { id: string; title: string; taskCount: number; color: string };
      count?: number;
      task?: { id?: string; date?: string };
      changeSet?: unknown;
      preview?: unknown;
      questions?: unknown;
      pendingQuestion?: unknown;
      brief?: unknown;
      planQuestion?: boolean;
    };
    voiceResponse = voiceData.response ?? "";
    voiceAction = voiceData.action ?? "";
    voiceOk = voiceData.ok === true;
    voiceError = voiceData.error ?? "";
    voiceActionId = voiceData.actionId;
    voicePending = voiceData.pending;
    voicePlan = voiceData.plan;
    voiceCount = voiceData.count;
    voiceTaskId = voiceData.task?.id;
    voiceTaskDate = voiceData.task?.date;
    voiceSourcesChecked = voiceData.sourcesChecked;
    voiceChangeSet = voiceData.changeSet;
    voicePreview = voiceData.preview;
    voiceQuestions = voiceData.questions;
    voicePendingQuestion = voiceData.pendingQuestion;
    voiceBrief = voiceData.brief;
    voicePlanQuestion = voiceData.planQuestion === true;
  } catch (err) {
    console.error("[api/chat] Voice pipeline error:", err);
  }

  if (voiceOk && voiceAction === "confirm_required" && voicePending) {
    return {
      message: voiceResponse.trim(),
      action: voiceAction,
      pending: voicePending,
      ok: true,
    };
  }

  // Pipeline V2 (flag on only): a draft to preview; nothing was saved yet.
  if (voiceOk && voiceAction === "preview" && voiceChangeSet) {
    return {
      message: voiceResponse.trim(),
      action: voiceAction,
      changeSet: voiceChangeSet,
      preview: voicePreview,
      ...(voiceBrief ? { brief: voiceBrief } : {}),
      ok: true,
    };
  }

  // "Which one?" (A1): Juann's question card with a button per choice; the
  // client sends pendingQuestion back with the next message.
  if (voiceOk && voiceAction === "clarify" && voicePendingQuestion) {
    return {
      message: voiceResponse.trim(),
      action: "clarify",
      questions: voiceQuestions,
      pendingQuestion: voicePendingQuestion,
      ok: true,
    };
  }

  if (voiceOk && voiceResponse.trim()) {
    extractContextFireAndForget(userText, voiceResponse.trim());
    // New work can tip a day over the student's load: offer one move, never
    // make it (the student taps to accept; /api/reschedule records Undo).
    const suggestion =
      voiceAction === "add_task" || voiceAction === "create_plan" ? await reliefSuggestion() : null;
    return {
      message: voiceResponse.trim(),
      suggestion,
      // So the client can ask for follow-up questions about it (/api/questions).
      taskId: voiceAction === "add_task" ? voiceTaskId : undefined,
      taskDate: voiceAction === "add_task" ? voiceTaskDate : undefined,
      action: voiceAction,
      actionId: voiceActionId,
      sourcesChecked: voiceSourcesChecked,
      plan: voicePlan,
      projectId: project?.projectId ?? voicePlan?.id,
      recurringCount: voiceAction === "add_recurring_task" ? voiceCount : undefined,
      ...(voicePlanQuestion ? { planQuestion: true } : {}),
      ok: true,
    };
  }

  // Step 2 — The pipeline did not act. Say so plainly: the previous fallback asked
  // a plain chat model to "confirm it happened", which reported success for
  // tasks that were never created.
  const reason = voiceError || voiceResponse || "the task pipeline did not respond";
  console.error("[api/chat] Voice pipeline did not act:", reason);
  return {
    message: serverFailureMessage(reason),
    action: "error",
    ok: true,
  };
}
