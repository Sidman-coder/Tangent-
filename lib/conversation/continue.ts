// Round 7b FIX 1: a typed reply to a talk answer or a discovery question
// carries on the same conversation (it used to land on the old slot cards).
// Pure: the goal and the answers are read back from the talk itself.

import { CALENDAR_QUESTION, GOAL_CUE, HOWTO_DO, QUESTION_START } from "../ask-route";
import { parseBulkAction } from "../pipeline/bulk-action";
import { hasWhen, isGoalMessage } from "../pipeline/goal-talk";
import { EXPLICIT_PLAN } from "../pipeline/talk-route";
import { isProgressReport } from "../progress-report";
import { OPENER, classifyAnswer, formatGoal, isGoWord, isPlanOffer, isReadyMessage, parseGoal, questionsIn, withAnswer, type GoalState } from "./state";

type Line = { role: string; content: string };

export type ContinuedTalk =
  /** Start or carry on discovery with this goal and answers. */
  | { kind: "plan"; planGoal: string; planAnswer: { question: string; answer: string } | null }
  /** Keep talking; planGoal set: offer the plan again. */
  | { kind: "talk"; planGoal: string | null };

/** The Plan this button, typed or tapped. */
const PLAN_BUTTON = /^plan this into my calendar[.!]?$/i;
const BARE_PLAN = /^(?:(?:ok|okay|yes|yeah|sure|so|great|cool|alright)[,!.]?\s+)?(?:please\s+)?(?:plan (?:it|this|that)|put (?:it|this|that) on my calendar|schedule (?:it|this|that)|map (?:it|this) out|make (?:me )?(?:a|the) plan)\b[\s\w]{0,24}[.!]?$/i;
const DECLINE = /^(?:no(?:pe)?|nah|no,? thanks?|no thank you|not (?:now|yet|right now|today)|maybe (?:later|another time)|later|i'?m good|never ?mind|nvm|(?:ok |okay )?(?:thanks|thank you|thx|ty))(?:,? (?:thanks|thank you))?[\s.!]*$/i;
const NOD = /^(?:(?:oh|ok|okay|haha|lol|hmm|wow|yeah|ah)[, ]+)*(?:cool|nice|interesting|good to know|makes sense|that makes sense|that'?s (?:cool|nice|interesting|helpful|good)|i see|got it|lol|haha|hmm|wow|true|fair(?: enough)?)(?: (?:thanks|cool|lol))?[\s.!]*$/i;
const COMMAND = /^(?:(?:ok|okay|please|can you|could you|also)[, ]+)*(?:add (?!that\b)|remind me|schedule|move|delete|cancel|reschedule|mark|put|clear|remove|rename|push)\b/i;
const ERRAND = /^(?:buy|call|email|text|pick up|print|return|drop off|order|submit|turn in|hand in|pay|feed|wash|clean)\b/i;

// "dentist Fri 3pm", "math hw due Thu": a name, then one day or time.
const DAY = "(?:today|tonight|tomorrow|tmrw|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}/\\d{1,2})";
const CLOCK = "(?:at )?\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm)";
const CAPTURE = new RegExp(`^((?:[a-z][a-z'&-]*\\s+){1,4}?)(?:due\\s+|on\\s+|by\\s+|this\\s+|next\\s+)?(?:${DAY}(?:\\s+${CLOCK})?|${CLOCK}(?:\\s+${DAY})?)[.!]?$`, "i");
// A name never starts with these: they start an answer.
const ANSWER_START =
  /^(?:it|its|it's|the|on|this|next|due|by|after|before|around|about|maybe|probably|i|i'm|im|i've|we|we're|my|our|mine|that|there|there's|every|most|from|until|till|only|just|not|no|yes|yeah|and|but|so|or|in|at|usually|mostly|either|any|some|like|test|exam|quiz|final|midterm|sometime|early|late|all|both|also|mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday|today|tonight|tomorrow|weeknights?|weekdays?|weekends?|mornings?|evenings?|afternoons?|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)$/i;

const STOP = new Set("the and for with that this you your have has are was can will want just get got about from into out what when how who why which need help make plan test exam quiz start first then them they more most some any all not but also".split(" "));
const words = (s: string) => (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w));
const shares = (a: string, b: string) => {
  const B = new Set(words(b));
  return words(a).some((w) => B.has(w));
};

const isQuestion = (t: string) => /\?\s*$/.test(t) || QUESTION_START.test(t);
// "sure, go ahead", "ok let's do it": approval words and nothing after them.
const startsPlan = (t: string) =>
  isGoWord(t) || BARE_PLAN.test(t) || PLAN_BUTTON.test(t) || (!/^(?:no|nope|nah|thanks|thank|thx|ty)\b/i.test(t) && classifyAnswer(t, true) === "go");

/** Something of its own, not a reply: a command, a capture, a report. */
function leaves(reply: string, about: string): boolean {
  if (parseBulkAction(reply) || COMMAND.test(reply) || CALENDAR_QUESTION.test(reply) || isProgressReport(reply)) return true;
  if (ERRAND.test(reply) && reply.split(" ").length <= 8 && !shares(reply, about)) return true;
  const m = CAPTURE.exec(reply);
  if (m && !ANSWER_START.test(m[1].trim().split(/\s+/)[0] ?? "") && !shares(m[1], about)) return true;
  return false;
}

/** A goal said for the first time: it has nothing to do with the talk so far. */
function isNewGoal(reply: string, about: string): boolean {
  if (shares(reply, about)) return false;
  if (isGoalMessage(reply)) return true;
  return !BARE_PLAN.test(reply) && EXPLICIT_PLAN.test(reply) && !hasWhen(reply);
}

/** The goal an offer at `at` is about: back past follow-up questions to the first ask. */
function goalUnder(messages: readonly Line[], at: number): string | null {
  let i = at;
  while (i > 0) {
    const line = messages[i - 1];
    if (!line || line.role !== "user") return null;
    const before = messages[i - 2];
    const followUp = before?.role === "assistant" && isPlanOffer(before.content);
    if (!followUp) return line.content.trim();
    // Their own new goal, asked after an older answer, is the goal.
    const t = line.content;
    const older = `${before.content} ${messages[i - 3]?.content ?? ""}`;
    if (!shares(t, older) && (isGoalMessage(t) || GOAL_CUE.test(t) || HOWTO_DO.test(t))) return t.trim();
    i -= 2;
  }
  return null;
}

/** The goal and answers of a discovery chain that began at the opener. */
function rebuilt(messages: readonly Line[], opener: number, last: number): GoalState | null {
  const first = messages[opener - 1];
  if (!first || first.role !== "user") return null;
  const under = opener >= 2 && messages[opener - 2].role === "assistant" && isPlanOffer(messages[opener - 2].content) ? goalUnder(messages, opener - 2) : null;
  let state: GoalState;
  if (under) state = { goal: under, answers: startsPlan(first.content) ? [] : [{ q: "", a: first.content.trim() }] };
  else if (startsPlan(first.content)) return null;
  else state = parseGoal(first.content.trim());
  for (let i = opener; i < last; i += 2) {
    const q = messages[i];
    const r = messages[i + 1];
    if (!q || !r || q.role !== "assistant" || r.role !== "user" || questionsIn(q.content).length === 0) return null;
    state = withAnswer(state, q.content, r.content.trim(), "answer");
  }
  return state;
}

/**
 * What a typed message on Home carries on, or null when it stands alone and is
 * routed as usual. Only for messages with no planThis of their own.
 */
export function continuedTalk(messages: readonly Line[]): ContinuedTalk | null {
  const n = messages.length;
  const last = messages[n - 1];
  const prev = messages[n - 2];
  if (!last || last.role !== "user" || !prev || prev.role !== "assistant") return null;
  const reply = last.content.trim();

  if (isPlanOffer(prev.content)) {
    const goal = goalUnder(messages, n - 2);
    if (!goal) return null;
    if (!NOD.test(reply) && startsPlan(reply)) return { kind: "plan", planGoal: goal, planAnswer: null };
    if (DECLINE.test(reply)) return { kind: "talk", planGoal: null };
    if (NOD.test(reply)) return { kind: "talk", planGoal: goal };
    const about = `${goal} ${prev.content}`;
    if (leaves(reply, about)) return null;
    if (isNewGoal(reply, about)) return null;
    if (isQuestion(reply)) return { kind: "talk", planGoal: goal };
    return { kind: "plan", planGoal: formatGoal({ goal, answers: [{ q: "", a: reply }] }), planAnswer: null };
  }

  // Discovery the client lost track of (a reload): the questions are in the talk.
  if (!isReadyMessage(prev.content) && questionsIn(prev.content).length === 0) return null;
  let opener = -1;
  for (let i = n - 2; i >= 0; i--) if (messages[i].role === "assistant" && messages[i].content.includes(OPENER)) { opener = i; break; }
  if (opener < 1 || (n - 2 - opener) % 2 !== 0) return null;
  const state = rebuilt(messages, opener, n - 2);
  if (!state) return null;
  if (leaves(reply, `${state.goal} ${prev.content}`)) return null;
  return { kind: "plan", planGoal: formatGoal(state), planAnswer: { question: prev.content, answer: reply } };
}
