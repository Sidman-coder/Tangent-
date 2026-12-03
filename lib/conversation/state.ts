// Round 7: the conversation state machine (docs/tangent/ROUND7-PLAN.md §2).
//
//   TALK ──(Plan this / "plan it" / "yes" to the offer)──▶ DISCOVERY ──(enough)──▶ READY ──(go)──▶ PLAN
//
// Stateless: each turn's state comes from the request. The goal and the
// answers so far ride in `planGoal`, which the client sends back on every
// discovery turn ("<goal>\n\nMy answers to your questions:\n- Q → A"), so
// nothing is lost when an early line falls out of the 12-line transcript
// window and no new database state is needed (D6, D12).
//
// Pure, so it's unit tested without a model (state.test.ts).

/** The first discovery message says this, warmly, before its questions. */
export const OPENER = "I'll ask you a few things so I can plan this around you";
/** The Ready message: what Tangent will build, then one open door. */
export const READY_MARK = "Here's what I'll build for you:";
export const READY_LEAD = `I think I have what I need. ${READY_MARK}`;
/** Round 7 Phase 4: the one updated Ready after an extra (D56). */
export const READY_CHANGE_MARK = "Here's what I'll build differently:";
export const READY_UPDATE_LEAD = `Updated. ${READY_CHANGE_MARK}`;
/** Round 8 slip 4: an updated Ready never repeats the lines it keeps. */
export const READY_REST = "The rest stays the same.";
export const READY_SAME = "What I said I'd build stays the same, with that added.";
export const READY_TAIL = "Anything else I should know?";
/** Added under a goal's talk answer, beside the Plan this row. */
export const OFFER_LINE = "Want me to turn this into a plan? I'll ask a few quick things first so it fits you.";
/** Round 8 slip 4: the offer after the first one, so it's never the same line twice. */
export const OFFER_AGAIN = "The plan's still here whenever you want it.";
/** The planGoal block that carries the answers (lib/pipeline/talk-route.ts reads it too). */
export const ANSWERS_HEAD = "My answers to your questions:";
/** The client's "skip and plan it anyway" link sends this answer (AddFlow, InlineAsk). */
export const SKIP_LINK_ANSWER = "No preference, use your best guess";
/** The workspace's "change the draft" re-plan (AddFlow): never discovery. */
export const DRAFT_CHANGE = "Change to the draft";
/** The plan request's extra sections (lib/conversation/turn.ts planNow). */
export const PROMISED_HEAD = "What you said you'd build for me:";
export const ASSUME_HEAD = "For anything I didn't say, assume:";
export const BRIEF_HEAD = "About this topic (Tangent's notes, not from the student):";

/** The goal alone, from a plan request: everything before its first extra section. */
export function goalOnly(request: string): string {
  const text = request.replace(/\r/g, "");
  const cuts = [ANSWERS_HEAD, PROMISED_HEAD, ASSUME_HEAD, BRIEF_HEAD].map((h) => text.indexOf(`\n\n${h}`)).filter((i) => i >= 0);
  return (cuts.length ? text.slice(0, Math.min(...cuts)) : text).trim();
}

/** Where withContext (lib/voice-handler.ts) appends the earlier chat. */
const EARLIER_HEAD = "Earlier in this conversation";

/** The section of a plan request under `head`, up to the next section, or "". */
function section(request: string, head: string): string {
  const text = request.replace(/\r/g, "");
  const at = text.indexOf(`\n\n${head}`);
  if (at < 0) return "";
  const rest = text.slice(at + 2 + head.length);
  const ends = [ANSWERS_HEAD, PROMISED_HEAD, ASSUME_HEAD, BRIEF_HEAD, EARLIER_HEAD].map((h) => rest.indexOf(`\n\n${h}`)).filter((i) => i >= 0);
  return (ends.length ? rest.slice(0, Math.min(...ends)) : rest).trim();
}

/** Round 7 3.2: only the student's own words in a plan request: the goal and
 *  their answers, never Tangent's questions, its Ready summary, its
 *  assumptions, the topic notes or the earlier chat. What a "you said" line
 *  may quote. */
export function studentWords(request: string): string {
  const text = request.replace(/\r/g, "");
  const cuts = [PROMISED_HEAD, ASSUME_HEAD, BRIEF_HEAD, EARLIER_HEAD].map((h) => text.indexOf(`\n\n${h}`)).filter((i) => i >= 0);
  const { goal, answers } = parseGoal(cuts.length ? text.slice(0, Math.min(...cuts)) : text);
  return [goal, ...answers.map((x) => x.a).filter((a) => a && a !== SKIP_LINK_ANSWER)].join("\n").trim();
}

/** Round 7 3.3: what the round's size may be read from: their words, what
 *  Tangent said it would build, and what it assumed (never the topic notes,
 *  whose "train 3 times a week" is general advice, not this student). */
export function capacityText(request: string): string {
  return [studentWords(request), section(request, PROMISED_HEAD), section(request, ASSUME_HEAD)].filter(Boolean).join("\n");
}

/** One answered (or skipped) discovery message. `q` is its questions, joined " / ". */
export type QA = { q: string; a: string };
/** `kept`: the Ready lines an updated Ready kept without repeating them (slip 4). */
export type GoalState = { goal: string; answers: QA[]; kept?: string[] };

export const SKIPPED = "(skipped, use your best guess)";
const EXTRA = "(anything else)";
const ARROW = " → ";
const MAX_GOAL_CHARS = 3800;

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Reads planGoal back into the goal and the answers so far. */
export function parseGoal(planGoal: string): GoalState {
  const whole = planGoal.replace(/\r/g, "");
  const keptAt = whole.indexOf(`\n\n${PROMISED_HEAD}`);
  const text = keptAt < 0 ? whole : whole.slice(0, keptAt);
  const lines = keptAt < 0 ? [] : section(whole, PROMISED_HEAD).split("\n").map((l) => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean);
  const kept = lines.length ? { kept: lines } : {};
  const at = text.indexOf(`\n\n${ANSWERS_HEAD}`);
  if (at < 0) return { goal: text.trim(), answers: [], ...kept };
  const goal = text.slice(0, at).trim();
  const answers: QA[] = [];
  for (const raw of text.slice(at + ANSWERS_HEAD.length + 2).split("\n")) {
    const line = raw.replace(/^\s*-\s*/, "").trim();
    if (!line) continue;
    const i = line.indexOf(ARROW);
    answers.push(i >= 0 ? { q: line.slice(0, i).trim(), a: line.slice(i + ARROW.length).trim() } : { q: "", a: line });
  }
  return { goal, answers, ...kept };
}

/** The planGoal (and the planner's request) for a goal and its answers. */
export function formatGoal(state: GoalState): string {
  const kept = state.kept?.length ? `\n\n${PROMISED_HEAD}\n${state.kept.map((l) => `- ${squash(l)}`).join("\n")}` : "";
  if (state.answers.length === 0) return `${state.goal}${kept}`;
  let lines = state.answers.map((x) => `- ${x.q ? `${squash(x.q)}${ARROW}` : ""}${squash(x.a)}`);
  // Very long threads keep the first answers (logistics) and the newest.
  while (lines.length > 2 && [state.goal, ANSWERS_HEAD, ...lines, kept].join("\n").length > MAX_GOAL_CHARS) lines = [lines[0], ...lines.slice(2)];
  return `${state.goal}\n\n${ANSWERS_HEAD}\n${lines.join("\n")}${kept}`;
}

/** The questions a discovery message asked (each paragraph's question, without its options). */
export function questionsIn(message: string): string[] {
  const out: string[] = [];
  for (const para of message.replace(/\r/g, "").split(/\n\s*\n|\n(?=\s*(?:-|\d+\.)\s)/)) {
    const plain = para.replace(/\*\*/g, "").replace(/\([^)]*\)/g, "").trim();
    if (!plain.includes("?") || plain.includes(READY_TAIL)) continue;
    // The last sentence that ends in "?".
    const m = plain.match(/[^.?!\n]*\?/g);
    const q = m ? squash(m[m.length - 1].replace(/^[-\d.\s]+/, "")) : "";
    if (q.length > 3) out.push(q);
  }
  return out;
}

/** How many questions have been asked so far (an extra after Ready counts 0). */
export function countAsked(answers: readonly QA[]): number {
  return answers.reduce((n, x) => n + (x.q && x.q !== EXTRA ? x.q.split(" / ").length : 0), 0);
}

const GO =
  /^(?:(?:ok(?:ay)?|yes|yeah|yep|yup|sure|go|go for it|go ahead|do it|let'?s (?:go|do it)|sounds (?:good|great|perfect)|looks (?:good|great)|perfect|great|cool|plan it|make it|build it|that works|works for me|ya|yea)(?:[,!.]?\s+(?:please|thanks|thank you|go|plan it|let'?s go|do it))*)[\s!.]*$/i;
const NOTHING_ELSE =
  /^(?:no(?:pe|thing)?(?: else)?|nah|that'?s (?:it|all|everything)|all good|i'?m good|nothing (?:else|more)|that'?s about it|no,? (?:that'?s|thats) (?:it|all))(?:[,!.]?\s+(?:go|plan it|go ahead|thanks|thank you|let'?s go|you can plan it))*[\s!.]*$/i;
const JUST_PLAN =
  /\b(?:just (?:plan|make|build|do) (?:it|the plan|a plan|me a plan)|plan it anyway|skip (?:the |all the )?questions|stop asking|enough questions|no more questions|just give me (?:the|a) plan|use your best guess)\b/i;
const SKIP = /^(?:skip|pass|idk|i ?d(?:o|u)n'?t know|dunno|not sure(?: yet)?|no idea|no preference|whatever|any|either|you (?:pick|choose|decide))[\s!.]*$/i;

/** "go", "yes", "sounds good": a go after the offer or after Ready. */
export function isGoWord(text: string): boolean {
  return GO.test(text.trim());
}

/** "nope that's it": a go only as the answer to Ready's "Anything else?". */
export function isNothingElse(text: string): boolean {
  return NOTHING_ELSE.test(text.trim());
}

/** "just plan it", the skip link: plan now, unanswered things become assumptions. */
export function isJustPlanIt(text: string): boolean {
  const t = text.trim();
  return t === SKIP_LINK_ANSWER || JUST_PLAN.test(t);
}

/** "skip", "idk", "not sure": skips this one question. */
export function isSkipWord(text: string): boolean {
  return SKIP.test(text.trim());
}

/** Round 7 Phase 4: an extra after Ready is already in the goal (one updated Ready shown). */
export function hasExtra(state: GoalState): boolean {
  return state.answers.some((a) => a.q === EXTRA);
}

export function isReadyMessage(text: string): boolean {
  return text.includes("Here's what I'll build") || text.includes(READY_SAME);
}

/** Ready's "- " lines: what Tangent said it would build. */
export function readySummary(message: string): string[] {
  const mark = [READY_MARK, READY_CHANGE_MARK].find((m) => message.includes(m));
  if (!mark) return [];
  return message
    .slice(message.indexOf(mark) + mark.length)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("- "))
    .map((l) => l.slice(2).trim())
    .filter(Boolean)
    .slice(0, 4);
}

export function isPlanOffer(text: string): boolean {
  return text.includes(OFFER_LINE) || text.includes(OFFER_AGAIN);
}

type Line = { role: string; content: string };

/**
 * A typed "yes" right under the talk offer: the goal it was about (the
 * student's message before the offer), or null.
 */
export function acceptedOffer(messages: readonly Line[]): string | null {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user" || !isGoWord(last.content)) return null;
  const prev = messages[messages.length - 2];
  if (!prev || prev.role !== "assistant" || !isPlanOffer(prev.content)) return null;
  const goal = messages[messages.length - 3];
  return goal && goal.role === "user" ? goal.content.trim() : null;
}

export type Budget = { min: number; max: number };
export type AnswerKind = "answer" | "skip" | "just_plan" | "go" | "go_extra" | "extra";

// Approval words a reply to Ready's "Anything else?" can be built from, in any
// order: "nope, looks good. thanks", "nah that works", "perfect, go ahead".
const APPROVE =
  /^(?:no(?:pe)?|nah|yes|yeah|yea|ya|yep|yup|ok(?:ay)?|sure|cool|great|perfect|awesome|nice|good|fine|thanks|thank you|thx|ty|please|go(?: ahead| for it)?|do it|plan it|make it|build it|let'?s (?:go|do it|do this)|(?:sounds|looks) (?:good|great|perfect|right|fine)|(?:that|this|it)(?:'?s| is) (?:good|great|fine|perfect|it|all|everything)|(?:that|this|it) works|works|for me|to me|all good|all set|i'?m good|we'?re good|nothing (?:else|more)|about it)(?![\w'])/i;
// A clear yes to the plan, not a bare "yes"/"no" that might lead into a change.
const STRONG = /\b(?:sounds|looks|works|perfect|good|great|awesome|fine|go|plan it|do it|make it|build it|all set|nothing (?:else|more))\b|that'?s (?:it|all)/i;
// After the approval, these start a change, not a detail.
const AMEND = /^(?:but|except|though|although|however|only|actually|wait|can(?!['’]?t wait\b(?!.*\b(?:but|except|only)\b))|could|would|should|what|why|how|instead|maybe|change|swap|make|add|remove|drop|less|more|fewer)\b/i;

// Spaces, punctuation and emoji (BMP symbols, or a surrogate pair) between the approval words.
const SEP = /^(?:[\s,.!;:~\-☀-➿️‍]|[\uD83C-\uD83E][\uDC00-\uDFFF])+/;

/** Splits a reply into its leading approval words, the break after them, and what follows. */
function approvalSplit(text: string): { approval: string; gap: string; rest: string } {
  const t = text.replace(/’/g, "'");
  let pos = 0;
  let end = 0;
  for (;;) {
    const sep = SEP.exec(t.slice(pos));
    if (sep) pos += sep[0].length;
    const m = APPROVE.exec(t.slice(pos));
    if (!m) break;
    pos += m[0].length;
    end = pos;
  }
  const gap = SEP.exec(t.slice(end))?.[0] ?? "";
  return { approval: t.slice(0, end), gap, rest: text.slice(end + gap.length).trim() };
}

/**
 * After Ready, an approval followed by a new detail ("nope, looks good. I've got
 * Quizlet"): the detail, to plan with. Null when it isn't one: a bare "yes, …"
 * or "no, …", a change ("looks good but…"), or a question.
 */
export function readyGoExtra(text: string): string | null {
  const { approval, gap, rest } = approvalSplit(text);
  if (!approval || !rest || !STRONG.test(approval) || !/[,.!;:-]/.test(gap)) return null;
  if (AMEND.test(rest) || rest.includes("?")) return null;
  return rest;
}

// Round 7b FIX 5: excitement after the yes ("Can't wait to start filming") is no new detail.
const EXCITED = /^(?:i )?(?:can'?t wait|(?:i'?m |am )?(?:so |really |super )?(?:excited|pumped|hyped|ready)|love (?:it|this)|yay|woo+)\b/i;
function onlyExcited(rest: string): boolean {
  const t = rest.replace(/’/g, "'");
  return EXCITED.test(t) && t.split(/\s+/).length <= 12 && !/[?]|\b(?:but|except|though|only|not|no|if|because|also|and i)\b/i.test(t);
}

/** What the student's reply to the last discovery or Ready message was. */
export function classifyAnswer(answer: string, afterReady: boolean): AnswerKind {
  if (isJustPlanIt(answer)) return "just_plan";
  if (afterReady && (isGoWord(answer) || isNothingElse(answer))) return "go";
  if (afterReady) {
    const { approval, rest } = approvalSplit(answer);
    if (approval && (!rest || onlyExcited(rest))) return "go";
    if (readyGoExtra(answer) !== null) return "go_extra";
    return "extra";
  }
  if (isSkipWord(answer)) return "skip";
  return "answer";
}

/** Adds the student's reply to the goal state. */
export function withAnswer(state: GoalState, question: string, answer: string, kind: AnswerKind): GoalState {
  if (kind === "go" || kind === "just_plan") return state;
  if (kind === "extra") return { ...state, answers: [...state.answers, { q: EXTRA, a: answer }] };
  if (kind === "go_extra") return { ...state, answers: [...state.answers, { q: EXTRA, a: readyGoExtra(answer) ?? answer }] };
  const qs = questionsIn(question);
  const q = qs.length ? qs.join(" / ") : squash(question).slice(0, 160);
  return { ...state, answers: [...state.answers, { q, a: kind === "skip" ? SKIPPED : answer }] };
}

export type Decision = "ask" | "ready" | "plan";

/**
 * After the discovery call: ask more, say Ready, or plan now.
 * - Never past the size's max.
 * - Enough = must-haves covered and confident; it still asks up to the size's
 *   minimum while there are worthwhile questions left.
 * - D9: on the first turn of an explicit request, enough means plan now.
 * - After Ready, new information gets a fresh Ready, never more questions.
 */
export function decide(input: {
  asked: number;
  budget: Budget;
  sufficient: boolean;
  questionsLeft: number;
  firstTurn: boolean;
  afterReady: boolean;
}): Decision {
  const { asked, budget, sufficient, questionsLeft, firstTurn, afterReady } = input;
  if (afterReady) return "ready";
  const atMax = asked >= budget.max;
  const enough = (sufficient && (asked >= budget.min || questionsLeft === 0)) || questionsLeft === 0 || atMax;
  if (!enough) return "ask";
  return firstTurn ? "plan" : "ready";
}

/** How many questions this message may ask: at most 2, never past the max. */
export function questionsAllowed(asked: number, budget: Budget, perMessage = 2): number {
  return Math.max(0, Math.min(perMessage, budget.max - asked));
}

/** Word overlap between two questions (0–1), to catch a re-ask in new words. */
export function sameQuestion(a: string, b: string): boolean {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !QSTOP.has(w))
        .map((w) => (w.length > 4 ? w.replace(/(?:ing|ed|s)$/, "") : w))
    );
  const A = words(a);
  const B = words(b);
  if (A.size === 0 || B.size === 0) return false;
  let shared = 0;
  A.forEach((w) => {
    if (B.has(w)) shared++;
  });
  // Round 7b FIX 5: "which units has your class covered" three ways is one question.
  const bothCourse = COURSE_SPAN.test(a) && COURSE_SPAN.test(b);
  return shared / Math.min(A.size, B.size) >= 0.6 || (bothCourse && shared >= 2);
}

// How far through the course they are: units, chapters, classes or weeks covered, finished or ahead.
const COURSE_SPAN = /\b(?:units?|chapters?|class|course|lessons?)\b[^?]*\b(?:cover\w*|finish\w*|ahead|done|complete\w*)\b|\b(?:cover\w*|finish\w*|ahead|done|complete\w*)\b[^?]*\b(?:units?|chapters?|class|course|lessons?)\b/i;

const QSTOP = new Set(["what", "which", "how", "you", "your", "are", "the", "and", "for", "with", "does", "did", "have", "this", "that", "much", "many", "would", "like", "want", "kind", "sort", "about", "feel", "there", "any", "can", "will", "get"]);
