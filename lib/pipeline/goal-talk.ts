// Round 7b FIX 1: is this message a goal, a project or a test with no day yet?
// Those talk first (lib/pipeline/talk-route.ts); a to-do with a day or a time
// stays a capture. Pure and small: the client uses it too.

import { isDatedExam } from "../exam-title";

const DAY_WORD = "mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|saturday|sunday";
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

// An explicit day or clock time. "sat" and "sun" only count as days with a
// word or time that says so: "the SAT" is a test. A month or "next week" alone
// is not a day.
const WHEN: RegExp[] = [
  new RegExp(`\\b(?:today|tonight|tomorrow|tmrw|tmr|this weekend|${DAY_WORD}|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|every ?day|weekdays|weeknights)\\b`, "i"),
  /\b(?:due|on|this|next|by|every)\s+(?:sat|sun)\b(?!\s+(?:practice|prep|test|exam|score))/i,
  /\b(?:sat|sun)\s+(?:at\s+)?\d{1,2}(?::\d\d)?\s*(?:am|pm)\b/i,
  new RegExp(`\\b(?:${MONTH})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, "i"),
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTH})\\b`, "i"),
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/,
  /\b\d{4}-\d{2}-\d{2}\b/,
  /\b(?:the|on)\s+\d{1,2}(?:st|nd|rd|th)\b/i,
  /\bin\s+(?:\d+|a|an|one|two|three|four|five|six|seven|ten)\s+(?:days?|hours?|minutes?|mins?)\b/i,
];
const CLOCK = /\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\b\d{1,2}:\d\d\b|\bat \d{1,2}\b|\bnoon\b|\bmidnight\b/i;

const tidy = (s: string) => s.trim().replace(/[’`]/g, "'").replace(/\s+/g, " ");

export function hasClock(text: string): boolean {
  return CLOCK.test(text);
}

/** True when the student said a day or a clock time. */
export function hasWhen(text: string): boolean {
  return CLOCK.test(text) || WHEN.some((re) => re.test(text));
}

const HAVE = /^(?:(?:so|ok|okay|hey|um|uh)[, ]+)*(?:(?:i|we)(?:'ve| have)? (?:got|have)|i've|(?:i|we) have|there'?s|there is|(?:i|we) got|add|my|got)\s+/i;
const ARTICLE = /^(?:a|an|the|my|our|this|another|some|big|huge)\s+/i;
const TAIL = /\s*(?:,?\s*(?:coming up|coming|soon|next week|next month|this month|in (?:a few|two|three|\d+) weeks?|later this month))?\s*[.!]*$/i;

// A first word that makes it something to do, not the test or project itself.
const DO_VERB =
  /^(?:take|retake|grade|make|write|print|sign|register|finish|email|call|text|buy|get|pick|study|studying|read|review|practi[cs]e|prep|prepare|do|turn|hand|submit|send|check|ask|test|start|complete|work|revise|edit|draft|memori[sz]e|finish|bring|pack|return|fix|clean|move|delete|cancel|reschedule|schedule|mark|change|rename|remove|put|set|remind|watch|go|meet|book|order|find|upload|download|correct|redo|outline|research|present|final draft)\b/i;

/** "I have a Calculus BC test", "AP Chem final": a test, and no day said. */
export function isUndatedExam(text: string): boolean {
  const s = tidy(text);
  if (hasWhen(s) || s.includes("?")) return false;
  let t = s.replace(HAVE, "");
  const said = t !== s;
  for (let i = 0; i < 3 && ARTICLE.test(t); i++) t = t.replace(ARTICLE, "");
  t = t.replace(TAIL, "");
  const words = t.split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 6 || (words.length > 1 && DO_VERB.test(t)) || /[,;]|\band\b/i.test(t)) return false;
  // "act" alone is a word; the ACT is the test.
  if (/^act$/.test(t) && !said) return false;
  // Its last word is the test: "final draft" and "test corrections" aren't.
  return isDatedExam(t) && /\b(?:finals?|exams?|midterms?|tests?|quiz(?:zes)?|sat|act|psat)$/i.test(t);
}

const WISH = /^(?:(?:so|ok|okay|hey|um|uh|honestly|also)[, ]+)*(?:i(?: really| kinda| just)? (?:want to|wanna|hope to|plan to|'?d like to|would like to)|i'?d (?:really )?(?:like|love) to|i would (?:like|love) to|i'?m (?:trying|hoping|planning|looking) to|trying to|my goal is to)\s+/i;
const NEED = /^(?:(?:so|ok|okay|hey|um|uh)[, ]+)*(?:i|we) (?:really )?(?:need to|have to|gotta|should)\s+/i;

const THING = "(?:business|company|club|team|podcast|channel|account|blog|band|brand|nonprofit|non-profit|newsletter|store|shop|app|website|robot|game|youtube|instagram|tiktok|page|program|organization|group)";
// What a goal does, whatever the lead: "learn guitar", "train for a 5k".
const GOAL_VERB = new RegExp(
  "^(?:" +
    [
      "learn\\b(?! (?:the )?(?:lines|vocab|chapter))",
      "get (?:better|good|stronger|faster|fit|in shape|into|ready for)\\b",
      "improve\\b",
      "become\\b",
      "master\\b",
      "level up\\b",
      "grow my\\b",
      `(?:start|launch|open|run|create|make|build|code)\\s+(?:an?|my|my own|my first|our)\\s+(?:[\\w-]+\\s+){0,3}${THING}\\b`,
      "(?:train for|run) (?:a|an|the|my first)\\b.*\\b(?:5k|10k|half|marathon|race|triathlon)\\b",
      "plan (?:out )?(?:an?|the|my|our|for)\\b",
      "(?:pass|ace) (?!the (?:salt|ball))\\w+",
      "prepare for\\b",
      "apply (?:to|for) (?:college|colleges|university)\\b",
      "win (?:the|a|an|my)\\b",
      "make (?:the )?(?:varsity|jv|team)\\b",
      "save (?:up )?for\\b",
      "write (?:a|my) (?:book|novel|song|college essays?)\\b",
      "(?:organi[sz]e|host|make|film|create|design|start|launch|produce|run)\\s+(?:an?|my)\\s+(?:[\\w-]+\\s+){0,3}(?:fundraiser|event|film|movie|album|comic|project|party)\\b",
      "(?:get|find|land) (?:an?|my)\\s+(?:[\\w-]+\\s+){0,2}(?:job|internship|scholarship|license|permit)\\b",
      "(?:go to the gym|work out|exercise|read|sleep) (?:more|better)\\b",
    ].join("|") +
    ")",
  "i"
);

// After "I want to", these are errands or calendar edits, not goals.
const ERRAND =
  /^(?:buy|get (?:a|an|some|the|my)|pick|drop|call|email|text|message|clean|wash|eat|sleep|nap|watch|see|visit|meet|hang|go|finish|do|submit|send|turn|hand|return|add|move|delete|cancel|reschedule|schedule|mark|change|remove|rename|put|set|clear|push|book|order|print|sign|register|ask|tell|remember|know|read|check|take|bring|pack|fix|study for|review|complete|work on my|stop|talk|say|thank|play)\b/i;

const PROJECTISH = /^(?:(?:[\w'&-]+ ){0,4})(?:project|presentation|recital|audition|tournament|competition|performance|capstone|science fair|play|musical|showcase|tryouts|debate|interview|college apps?|college applications?|common app)$/i;
/** Goals people say with no verb at all. */
const BARE = /^(?:(?:my|the|a|our)\s+)?(?:college (?:apps?|applications?|essays?)|common app|(?:the )?science fair(?: project)?|senior project|capstone(?: project)?|(?:[\w-]+ ){0,2}(?:group |research |final )?project)$/i;

// A command, a list or a change: the calendar's.
const COMMAND = /^(?:(?:please|can you|could you)\s+)?(?:add|remind me|schedule|move|delete|cancel|reschedule|mark|put|clear|remove|rename|change|push|book|set)\b/i;

/** "I need help with my essay": asked for help, not a to-do. */
const HELP = /^(?:(?:please|can you|could you)\s+)?(?:(?:i|we) (?:really )?need (?:some |your )?help (?:with|on|for|getting|planning|studying)|help (?:me|us)|help with)\b/i;
/** "study for the SAT", with no day. */
const STUDY_FOR = /^(?:study(?:ing)?|prep(?:are|ping)?|get ready) for\s+/i;
/** "I have a test next week and I'm stressed": the feeling isn't part of the name. */
const FEELING = /(?:,| and| but| so)\s+(?:i|i'm|im|it|it's|we)\b.*$/i;

/** A goal, a project or a test with no day: talk first, with the plan offer. */
export function isGoalMessage(text: string): boolean {
  const s = tidy(text).replace(/[.!]+$/, "");
  if (!s || s.length > 400 || s.endsWith("?")) return false;
  if (isUndatedExam(s) || (HAVE.test(s) && !hasWhen(s) && isUndatedExam(s.replace(FEELING, "")))) return true;
  if (COMMAND.test(s)) return false;
  // A clock time is an appointment ("plan lunch with Mia friday 12pm").
  if (hasClock(s)) return false;
  const dated = hasWhen(s);

  const wish = WISH.test(s) ? s.replace(WISH, "") : null;
  if (wish !== null) return GOAL_VERB.test(wish) || (!dated && !ERRAND.test(wish) && wish.split(" ").length >= 2);
  if (!dated && HELP.test(s)) return true;
  if (NEED.test(s)) return GOAL_VERB.test(s.replace(NEED, ""));
  if (/^plan (?:out )?(?:an?|the|for|our)\s+\S/i.test(s)) return true;
  if (dated) return false;
  if (STUDY_FOR.test(s) && isUndatedExam(s.replace(STUDY_FOR, ""))) return true;
  if (GOAL_VERB.test(s)) return true;
  if (BARE.test(s) && !DO_VERB.test(s.replace(/^(?:my|the|a|our)\s+/i, ""))) return true;
  if (HAVE.test(s)) {
    let t = s.replace(HAVE, "");
    for (let i = 0; i < 3 && ARTICLE.test(t); i++) t = t.replace(ARTICLE, "");
    t = t.replace(TAIL, "");
    return PROJECTISH.test(t) && !DO_VERB.test(t);
  }
  return false;
}
