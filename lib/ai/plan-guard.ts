// Round 5A 2.4: the plan quality guard. Pure: every step the brief call
// proposes is checked before it's placed. A step fails when its reason is
// boilerplate ("stay consistent"), its title is only generic words
// ("Practice problems"), or its reason points at something Tangent doesn't
// actually know (a fact id that isn't there, a date that isn't in the week, a
// topic word that isn't in the student's request). Round 7 3.2 adds filler
// titles, a clash with a stated comfort or constraint, a skill they said they
// lack with no learning step first, and a "since you said" that isn't theirs.
// The caller rewrites a failing step up to twice and drops it if it still
// fails (lib/ai/plan-brief-call.ts gateSteps).
//
// The word lists live in config/plan-guard.json, loaded by
// lib/ai/plan-guard-config.ts; this file takes the config as an argument so it
// stays testable under plain `node --test`.

/** Round 7 3.2: a comfort or constraint the student stated, and the steps it rules out. */
export type Comfort = {
  label: string;
  /** Regex (source, case-insensitive) on the student's own words. */
  said: string;
  /** Regex on the student's own words that means the clash is the point ("get over being camera shy"). */
  saidUnless?: string;
  /** Regex on the step (what and you'll have). */
  clash: string;
  /** Regex on the step that makes it fit anyway ("faceless", "voiceover"). */
  unless?: string;
};

export type GuardConfig = {
  bannedPhrases: string[];
  genericTitleWords: string[];
  minWhyLength: number;
  /** Round 7 3.2: titles that start like filler ("Research …", "Brainstorm …"). */
  fillerStarts?: string[];
  /** Words that make a step's output concrete ("list", "draft"); a number does too. */
  outputWords?: string[];
  comforts?: Comfort[];
  /** Words that make a step a learning (or "try it") step. */
  learnWords?: string[];
};

/** "said" (Round 7): a short quote of the student's own words in this conversation. */
export type WhyRef = { kind: "calendar" | "fact" | "topic" | "said"; ref: string };

export type GuardStep = {
  what: string;
  why: string;
  why_ref?: WhyRef | null;
  /** The session's fixed "HH:MM", when known before the reasons are written. */
  time?: string;
  /** Round 7b FIX 4: the day the step is placed on (YYYY-MM-DD), so a "Saturday is free" why is checked against it. */
  date?: string;
  /** Round 7: what the student ends up with; a concrete one lets "Brainstorm 10 hooks" pass. */
  youll_have?: string;
};

export type GuardContext = {
  /** Ids of the facts the brief call was given. */
  factIds: readonly string[];
  /** ISO dates (YYYY-MM-DD) in the planning window. */
  dates: readonly string[];
  /** The student's request plus the plan's goal line. */
  topicText: string;
  /** Round 7: only the student's own words (goal and answers; no Tangent sections). */
  ownText?: string;
  /** Round 7b: everything a count, name or price in a step may come from (the
   *  whole request with its topic notes, the week, the facts). Absent: no check. */
  knownText?: string;
  /** Round 7: the round's earlier steps, so a learning step can come first. */
  prior?: readonly GuardStep[];
  /** Round 7b FIX 4: the round's other steps in order, and this one's place among them. */
  round?: { steps: readonly GuardStep[]; at: number };
  /** Round 7b FIX 4: the plan's goal line (for a plain fallback why) and today. */
  goalLine?: string;
  today?: string;
};

export type GuardReason =
  | "banned_phrase"
  | "generic_title"
  | "short_why"
  | "no_ref"
  | "unknown_fact"
  | "unknown_date"
  | "off_topic"
  | "time_clash"
  | "filler"
  | "comfort_clash"
  | "missing_skill"
  | "false_said"
  | "invented_specific"
  | "restates_step"
  | "why_mismatch"
  | "day_mismatch";

type DayPart = "early" | "morning" | "afternoon" | "evening" | "night";

/** The part of day an "HH:MM" time falls in. */
export function dayPartOf(time: string): DayPart | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!m) return null;
  const h = Number(m[1]);
  if (h < 8) return "early";
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  if (h < 21) return "evening";
  return "night";
}

// Which slot parts each phrase allows. "After school" is the afternoon or later.
const DAY_WORDS: [RegExp, DayPart[]][] = [
  [/\b(?:late at night|late[- ]night|at night|tonight|before bed)\b/i, ["evening", "night"]],
  [/\b(?:evening|after dinner)\b/i, ["evening", "night"]],
  [/\bafternoon\b/i, ["afternoon"]],
  [/\bafter school\b/i, ["afternoon", "evening", "night"]],
  [/\b(?:morning|before school|first thing)\b/i, ["early", "morning"]],
];

/** Overnight 2 (L2): a reason that puts the step in a part of day its time
 *  isn't ("late at night" on a 3:30 PM slot). Null when it fits or says nothing. */
export function timeClash(why: string, time: string | undefined): string | null {
  const part = time ? dayPartOf(time) : null;
  if (!part) return null;
  const said = DAY_WORDS.filter(([re]) => re.test(why));
  if (said.length === 0) return null;
  // Any phrase that fits the slot is fine ("not in the morning, so this evening one…").
  if (said.some(([, ok]) => ok.includes(part))) return null;
  return `says ${String(said[0][0].exec(why)?.[0])} but the session is at ${time}`;
}

export type GuardResult = { ok: true } | { ok: false; reason: GuardReason; detail: string };

const words = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .split(/[^a-z0-9'+#]+/)
    .filter(Boolean);

const normalize = (s: string): string => ` ${words(s).join(" ")} `;

/** The first banned phrase in `text`, matched as whole words. */
export function bannedPhraseIn(text: string, cfg: GuardConfig): string | null {
  const hay = normalize(text);
  for (const p of cfg.bannedPhrases) {
    if (hay.includes(normalize(p))) return p;
  }
  return null;
}

/** True when every word of the title is a generic one ("Practice problems"). */
export function isGenericTitle(title: string, cfg: GuardConfig): boolean {
  const w = words(title);
  if (w.length === 0) return true;
  const generic = new Set(cfg.genericTitleWords);
  return w.every((x) => generic.has(x));
}

const STOP = new Set(["the", "a", "an", "and", "or", "of", "for", "to", "in", "on", "my", "me", "i", "it", "is", "at", "with", "get", "better", "help", "want", "need", "this", "that", "your", "you"]);

/** Content words of a text: no stop words, no one-letter words, simple plural folded. */
export function topicWords(text: string): string[] {
  const out = new Set<string>();
  for (const w of words(text)) {
    if (w.length < 2 || STOP.has(w)) continue;
    out.add(w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : w);
  }
  return Array.from(out);
}

// ── Round 7 3.2: the step quality gate ──────────────────────────────────────

const stepText = (s: GuardStep): string => `${s.what} ${s.youll_have ?? ""}`;

/** True when the step names a concrete output: a number or an output word. */
export function namesOutput(step: GuardStep, cfg: GuardConfig): boolean {
  const text = stepText(step);
  if (/\d/.test(text)) return true;
  const hay = new Set(topicWords(text));
  return (cfg.outputWords ?? []).some((w) => hay.has(w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : w));
}

/** The filler start of a title ("Research", "Think about"), when its output isn't concrete. */
export function fillerStart(step: GuardStep, cfg: GuardConfig): string | null {
  const title = normalize(step.what);
  const hit = (cfg.fillerStarts ?? []).find((p) => title.startsWith(normalize(p)));
  if (!hit) return null;
  return namesOutput(step, cfg) ? null : hit;
}

/** The comfort or constraint the step breaks, by label, or null. */
export function comfortClash(step: GuardStep, ownText: string, cfg: GuardConfig): string | null {
  const text = stepText(step);
  for (const c of cfg.comforts ?? []) {
    if (!new RegExp(c.said, "i").test(ownText)) continue;
    if (c.saidUnless && new RegExp(c.saidUnless, "i").test(ownText)) continue;
    if (!new RegExp(c.clash, "i").test(text)) continue;
    if (c.unless && new RegExp(c.unless, "i").test(text)) continue;
    return c.label;
  }
  return null;
}

// "I don't know how to edit videos", "never used CAD", "no experience with soldering".
const LACK =
  /\b(?:(?:do ?n[o’']?t|dont) know (?:how to |anything about )?|never (?:used|done|tried|learned|learnt|made|built|coded|edited|worked with|programmed|wired) |no (?:experience|idea) (?:with |in |about |how to )|not good at |new to |(?:a )?beginner (?:at |with |in ))([a-z][a-z0-9 +#’'-]{1,40}?)(?=[,.;:!?\n)]|$| and | but | so | yet | because | or )/gi;
const LACK_STOP = new Set(["where", "start", "begin", "what", "how", "much", "really", "very", "well", "anything", "everything", "do", "make", "get", "go", "time", "sure", "yet", "morning", "evening", "night", "weekend", "day", "lot", "any", "thing"]);

/** A rough stem: "editing", "edited", "edits" → "edit". */
function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  return w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : w;
}

/** The skills the student said they don't have, as stems ("edit video"). */
export function lackedSkills(ownText: string): string[][] {
  const out: string[][] = [];
  for (const m of Array.from(ownText.matchAll(LACK))) {
    const w = topicWords(m[1]).map(stem).filter((x) => !LACK_STOP.has(x) && x.length > 2);
    if (w.length) out.push(w);
  }
  return out;
}

const isLearning = (s: GuardStep, cfg: GuardConfig): boolean => {
  const hay = normalize(stepText(s));
  return (cfg.learnWords ?? []).some((w) => hay.includes(normalize(w)));
};

/** The skill a step needs but the student said they lack, with no learning step first. */
export function missingSkill(step: GuardStep, ownText: string, prior: readonly GuardStep[], cfg: GuardConfig): string | null {
  const lacks = lackedSkills(ownText);
  if (lacks.length === 0 || isLearning(step, cfg)) return null;
  const needs = new Set(topicWords(stepText(step)).map(stem));
  for (const lack of lacks) {
    const hit = lack.find((w) => needs.has(w));
    if (!hit) continue;
    const learned = prior.some((p) => isLearning(p, cfg) && topicWords(stepText(p)).map(stem).includes(hit));
    if (!learned) return lack.join(" ");
  }
  return null;
}

// A reason that claims the student said something ("since you said", "you mentioned").
const SAID_CLAIM = /\b(?:since|because|as) you (?:said|mentioned|told me|wrote|shared)\b|\byou (?:said|mentioned|told me)\b/i;

/** True when `quote` is the student's own words: in their text, or nearly all its words are. */
export function saidByStudent(quote: string, ownText: string): boolean {
  const q = normalize(quote).trim();
  if (q.length < 3) return false;
  if (normalize(ownText).includes(` ${q} `)) return true;
  const want = topicWords(quote).map(stem);
  if (want.length < 2) return false;
  const have = new Set(topicWords(ownText).map(stem));
  return want.filter((w) => have.has(w)).length / want.length >= 0.8;
}

/** Round 7b FIX 5: their exact words for a quote that is nearly theirs
 *  ("2 hours Saturday mornings" → "2 hours Saturday morning"), or null. */
export function exactQuote(quote: string, ownText: string): string | null {
  const bare = (w: string) => w.toLowerCase().replace(/[’]/g, "'").replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/g, "");
  const want = quote.split(/\s+/).map(bare).filter(Boolean);
  if (want.length === 0) return null;
  const same = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && stem(a.replace(/s$/, "")) === stem(b.replace(/s$/, "")));
  let best: { text: string; score: number; size: number } | null = null;
  for (const line of ownText.split(/\n+|(?<=[.!?;])\s+/)) {
    const toks = line.split(/\s+/).filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      for (let len = Math.max(1, want.length - 2); len <= want.length + 2 && i + len <= toks.length; len++) {
        const win = toks.slice(i, i + len).map(bare);
        const score = want.filter((w) => win.some((x) => same(w, x))).length / want.length;
        const text = toks.slice(i, i + len).join(" ").replace(/^[^a-zA-Z0-9$]+|[^a-zA-Z0-9%]+$/g, "");
        if (!best || score > best.score || (score === best.score && len < best.size)) best = { text, score, size: len };
      }
    }
  }
  return best && best.score >= 0.75 ? best.text : null;
}

/** A text cut to `max` at the end of a sentence (a word with "…" when there is none). */
export function clipSentences(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = /^[\s\S]*[.!?](?=\s|$)/.exec(cut)?.[0];
  if (end) return end.trim();
  return `${cut.slice(0, Math.max(0, cut.lastIndexOf(" "))).replace(/[\s,;:]+$/, "")}…`;
}

// ── Round 7b FIX 2: never invent specifics ──────────────────────────────────

const NUM_WORDS: Record<string, string> = { two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", dozen: "12" };
const NUM = `\\d+|${Object.keys(NUM_WORDS).join("|")}`;
const numOf = (s: string): string => NUM_WORDS[s.toLowerCase()] ?? s.replace(/,/g, "");
// Nouns about the plan's own shape or the clock, never things in the student's life.
const OWN_NOUNS = new Set(["second", "minute", "min", "hour", "day", "week", "month", "session", "step", "round", "time", "thing", "am", "pm", "evening", "night", "weekend", "weekday", "block"]);
// A count after one of these claims the things already exist ("the six venues").
const CLAIMED = new RegExp(`\\b(the|your|all|those|these|both)\\s+(${NUM})\\s+((?:[a-z-]+\\s+)?[a-z][a-z-]+)`, "gi");
const CLAIMED_VERB = new RegExp(`\\b(compare|narrow|choose between|decide between|choose from|pick from)\\s+(${NUM})\\s+((?:[a-z-]+\\s+)?[a-z][a-z-]+)`, "gi");
// Amounts that are facts about the goal, not how much to do.
const AMOUNT = /\$\s?(\d[\d,]*)|\b(\d[\d,]*)\s*(?:%|(?:percent|guests|attendees|followers|subscribers|dollars)\b)/gi;

/** "four main vendors" in `text`: some count of one of `nouns`, same number. */
function countIn(text: string, num: string, nouns: string[]): boolean {
  const toks = words(text);
  const want = new Set(nouns.map(stem));
  return toks.some((t, i) => numOf(t) === num && toks.slice(i + 1, i + 4).some((w) => want.has(stem(w))));
}

/** Names anyone may use: common tools, and the words of days and months. */
const COMMON_NAMES = new Set(
  "google docs doc sheets slides drive calendar forms meet classroom canva capcut notion quizlet anki khan academy youtube instagram tiktok reels reel stories shorts spotify discord zoom excel word powerpoint pinterest etsy desmos bluebook college board common app ap sat act psat gpa us usa united states english spanish french monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december scratch python java arduino github tinkercad onshape fusion raspberry pi chatgpt gmail facebook snapchat i i'm i'll".split(" ")
);

/** A run of capitalised words ("Rosewood Hall"), or a titled or addressed person ("Mrs. Patel", "email Dana"). */
function namedItems(text: string): string[] {
  const out: string[] = [];
  for (const m of Array.from(text.matchAll(/\b(?:Mr|Mrs|Ms|Mx|Dr|Coach|Professor|Principal)\.?\s+([A-Z][\w'’-]+)/g))) out.push(m[1]);
  for (const m of Array.from(text.matchAll(/\b(?:[Ee]mail|[Tt]ext|[Cc]all|[Mm]essage|[Aa]sk|[Tt]ell|[Mm]eet with|with)\s+([A-Z][a-z]{2,})\b(?!['’]?\s+[A-Z])/g))) out.push(m[1]);
  for (const sentence of text.split(/(?<=[.!?:;])\s+|\n/)) {
    for (const m of Array.from(sentence.matchAll(/\b[A-Z][a-z][\w'’-]*(?:\s+[A-Z][a-z][\w'’-]*)+/g))) {
      // The first word of a sentence is capitalised anyway ("Email Rosewood Hall").
      const run = m.index === 0 ? m[0].split(/\s+/).slice(1) : m[0].split(/\s+/);
      if (run.length >= 2) out.push(run.join(" "));
    }
  }
  return out;
}

const knownWord = (name: string, known: Set<string>): boolean =>
  words(name).every((w) => {
    const x = w.replace(/'s$/, "");
    return COMMON_NAMES.has(x) || known.has(stem(x));
  });

/** The first count, amount or name in a step that nobody gave: not in what is
 *  known, not made by an earlier step, not the step's own work amount. Null when all is fine. */
export function inventedSpecific(step: GuardStep, knownText: string, prior: readonly GuardStep[]): string | null {
  const before = [knownText, ...prior.map(stepText)].join("\n");
  for (const c of claimedCounts(step, before)) return c.text;
  const knownNums = new Set(words(knownText.replace(/(\d),(?=\d{3})/g, "$1")).map(numOf));
  for (const m of Array.from(`${stepText(step)} ${step.why}`.matchAll(AMOUNT))) {
    if (!knownNums.has((m[1] ?? m[2]).replace(/,/g, ""))) return m[0].trim();
  }
  const known = new Set(words(before).map((w) => stem(w.replace(/'s$/, ""))));
  for (const part of [step.what, step.youll_have ?? "", step.why]) {
    const hit = namedItems(part).find((n) => !knownWord(n, known));
    if (hit) return hit;
  }
  return null;
}

type Claimed = { text: string; num: string; nouns: string[] };
function claimedCounts(step: GuardStep, before: string): Claimed[] {
  const out: Claimed[] = [];
  const parts = [step.what, step.youll_have ?? "", step.why];
  for (const part of parts) {
    for (const re of [CLAIMED, CLAIMED_VERB]) {
      for (const m of Array.from(part.matchAll(re))) {
        const num = numOf(m[2]);
        const nouns = words(m[3]);
        const last = nouns[nouns.length - 1];
        if (nouns.some((w) => OWN_NOUNS.has(stem(w))) || Number(num) < 2) continue;
        // Compare the noun with or without a word before it ("six venues", "six local venues").
        if (countIn(before, num, nouns)) continue;
        // Its own work amount: "Write 10 ideas" → "the 10 ideas in one note".
        const own = `${step.what}. ${step.youll_have ?? ""}`.replace(CLAIMED, " ").replace(CLAIMED_VERB, " ");
        if (countIn(own, num, nouns)) continue;
        out.push({ text: `${m[2]} ${STOP_TAIL.has(last) ? nouns[0] : m[3]}`, num: m[2], nouns });
      }
    }
  }
  return out;
}
const STOP_TAIL = new Set(["need", "needs", "are", "is", "to", "from", "for", "and", "with", "you", "that", "in", "on", "at", "of", "so", "have", "has", "will", "by", "or", "before", "after"]);

/** The step with its made-up counts said generally: "the six venues" → "the venues". */
export function generalise<T extends GuardStep>(step: T, knownText: string, prior: readonly GuardStep[]): T {
  const before = [knownText, ...prior.map(stepText)].join("\n");
  let out: T = step;
  for (const c of claimedCounts(step, before)) {
    const fix = (s: string) => s.replace(new RegExp(`\\b(the|your|all|those|these|both|compare|narrow|choose between|decide between|choose from|pick from)\\s+${c.num}\\s+(?=${c.nouns[0]})`, "gi"), (_m, lead: string) => (/^(?:the|your|those|these)$/i.test(lead) ? `${lead} ` : /^(?:all|both)$/i.test(lead) ? "the " : `${lead} the `));
    out = { ...out, what: fix(out.what), why: fix(out.why), ...(out.youll_have !== undefined ? { youll_have: fix(out.youll_have) } : {}) };
  }
  return out;
}

/** The writer's tasks get the same check as the brief's steps: a count nobody gave is said generally. */
export function generaliseTasks<T extends { title: string; notes?: string }>(tasks: readonly T[], knownText: string): T[] {
  const prior: GuardStep[] = [];
  return tasks.map((t) => {
    const g = generalise({ what: t.title, why: "", youll_have: t.notes ?? "" }, knownText, prior);
    prior.push(g);
    return { ...t, title: g.what, ...(t.notes === undefined ? {} : { notes: g.youll_have }) };
  });
}

// ── Round 7b FIX 4: every "why" is real ─────────────────────────────────────

const WHY_STOP = new Set(
  "step session get got give let have has had will would can could you'll you're your you we we'll our it's its this that these those so then than when while what which who how why be is are was were as by from into out up off over under just only also too very more most one first now here there do does done make made end finish start next after before because since all each every some any need want good well about them they their not no put use used using keep matter help".split(" ")
);
/** The words of a reason, or of a step, that say something. */
const whyWords = (text: string): Set<string> => new Set(topicWords(text).map((w) => stem(w.replace(/'\w+$/, ""))).filter((w) => w.length > 1 && !WHY_STOP.has(w)));

/** A why that only says the step again ("This step gets you 5 solved Taylor problems"). */
export function restatesStep(step: GuardStep): boolean {
  if (/^\s*(?:this|the) (?:step|session|task)\s+(?:(?:will\s+)?(?:get|give|leave|hand)s?\s+you\b|is (?:to|for|where you)\b)/i.test(step.why)) return true;
  const why = Array.from(whyWords(step.why));
  const own = whyWords(stepText(step));
  return why.length >= 2 && why.filter((w) => own.has(w)).length / why.length >= 0.8;
}

// A reason that links steps may name the other one ("the short list only works once the budget is set").
const LINKS = /\b(?:before|after|next|then|so|first|once|until|later|sets? up|builds?|only works?|needs?|with|rest(?:s)? on|comes?|ready for|settled?|already|now that|leads?)\b/i;

const ABOUT_A_DAY = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|today|tomorrow|tonight|weekends?|weekdays?|mornings?|afternoons?|evenings?)\b/i;

/** A why about something else: another step's work, or nothing in this plan at all. */
export function whyMismatch(step: GuardStep, ctx: GuardContext): string | null {
  const why = Array.from(whyWords(step.why));
  if (why.length < 3) return null;
  const own = whyWords(`${stepText(step)} ${step.why_ref?.kind === "topic" || step.why_ref?.kind === "said" ? step.why_ref.ref : ""}`);
  if (why.some((w) => own.has(w))) return null;
  const others = (ctx.round?.steps ?? []).filter((_s, i) => i !== ctx.round?.at);
  if (!LINKS.test(step.why)) {
    const about = others.find((o) => why.filter((w) => whyWords(stepText(o)).has(w)).length >= Math.max(2, why.length / 2));
    if (about) return `the why is about another step ("${about.what}"), not "${step.what}"`;
  }
  // A fact is checked where it is shown; a reason about the day is checked against its day.
  if (step.why_ref?.kind === "fact" || step.why_ref?.kind === "calendar" || ABOUT_A_DAY.test(step.why)) return null;
  const plan = whyWords([ctx.topicText, ctx.knownText ?? "", ctx.goalLine ?? "", ...others.map(stepText)].join("\n"));
  return why.some((w) => plan.has(w)) ? null : `nothing in the why is about "${step.what}" or the goal`;
}

const DAY_PREFIX = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_PREFIX = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY_NAME = "(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?";
const FREE_DAY = new RegExp(
  `\\b(${DAY_NAME}|today|tomorrow)\\b(?:,?\\s+([a-z]{3})[a-z]*\\.?\\s+(\\d{1,2}))?(?:[^.;!?]{0,28}?)(?:\\bis|\\bare|\\blooks?|\\bstays?|['’]s)\\s+(?:(?:your|a|an|the|wide|mostly|pretty|still|fully|completely|totally|quite|one|only)\\s+){0,3}(?:free|open|clear|light|empty|quiet)\\b`,
  "gi"
);

/** "Sat, Dec 5 is free" on a Sunday step: the day a reason calls free isn't the step's day. */
export function freeDayClash(text: string, date: string | undefined, today?: string): string | null {
  if (!date) return null;
  const [y, mo, d] = date.split("-").map(Number);
  const own = DAY_PREFIX[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  for (const m of Array.from(text.matchAll(FREE_DAY))) {
    const said = m[1].toLowerCase();
    if (said === "today" || said === "tomorrow") {
      if (!today) continue;
      const day = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)) + (said === "tomorrow" ? 1 : 0))).toISOString().slice(0, 10);
      if (day !== date) return `says ${said} is free but the step is on ${date}`;
      continue;
    }
    const month = m[2] ? MONTH_PREFIX.indexOf(m[2].toLowerCase().slice(0, 3)) : -1;
    if (month >= 0) {
      // A date far from the step ("is June 13 open at the venue") isn't about their week.
      const away = Math.abs((month - (mo - 1)) * 30 + Number(m[3]) - d) % 360;
      if (away > 21 && away < 339) continue;
      if (month !== mo - 1 || Number(m[3]) !== d) return `says ${m[0].trim()} but the step is on ${date}`;
      continue;
    }
    // "Wednesday and Saturday are free": fine when one of them is the step's day.
    const named = Array.from(m[0].toLowerCase().matchAll(new RegExp(`\\b${DAY_NAME}\\b`, "g"))).map((x) => x[0].slice(0, 3));
    if (!named.includes(own)) return `says ${m[1]} is free but the step is on ${date}`;
  }
  return null;
}

/** "Monday's ask" when nothing this round is on a Monday, or "the weekend mini-test" when it's on a Tuesday. */
export function otherDayClash(why: string, date: string | undefined, dates: readonly string[], steps: readonly GuardStep[] = []): string | null {
  const dayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
  const days = new Set([...dates, ...(date ? [date] : [])].map(dayOf));
  for (const m of Array.from(why.matchAll(/\b(sun|mon|tues|wednes|thurs|fri|satur)day['’]s\s+[a-z]/gi))) {
    const day = DAY_PREFIX.indexOf(m[1].toLowerCase().slice(0, 3));
    if (days.size > 0 && !days.has(day)) return `names ${m[1]}day's step but no step is on that day`;
  }
  for (const m of Array.from(why.matchAll(/\bweekend(?:['’]s)?\s+([a-z-]+(?:\s+[a-z-]+)?)/gi))) {
    const named = new Set(topicWords(m[1].replace(/-/g, " ")).map(stem));
    const hits = steps.map((s) => (s.date ? topicWords(s.what.replace(/-/g, " ")).map(stem).filter((w) => named.has(w)).length : 0));
    const most = Math.max(0, ...hits);
    const about = steps.filter((_s, i) => most > 0 && hits[i] === most);
    if (about.length > 0 && about.every((s) => ![0, 6].includes(dayOf(s.date!)))) return `calls "${about[0].what}" a weekend step but it's on ${about[0].date}`;
  }
  return null;
}

function whyDayClash(step: GuardStep, ctx: GuardContext): string | null {
  const clash = freeDayClash(step.why, step.date, ctx.today) ?? otherDayClash(step.why, step.date, ctx.dates, ctx.round?.steps);
  if (clash) return clash;
  if (step.date && step.why_ref?.kind === "calendar" && step.why_ref.ref !== step.date) return `points at ${step.why_ref.ref} but the step is on ${step.date}`;
  return null;
}

/** The plain, honest why when the rewrites didn't find one: what comes next, else what it builds on, else none. */
export function plainWhy(step: { what: string; youll_have?: string }, next: { what: string; youll_have?: string } | undefined, prev?: { what: string; youll_have?: string }): string {
  if (next) {
    const mine = whyWords(`${step.what} ${step.youll_have ?? ""}`);
    if (Array.from(whyWords(next.what)).some((w) => mine.has(w))) return `Comes before “${next.what}”, which uses it.`;
  }
  if (prev) {
    const before = whyWords(`${prev.what} ${prev.youll_have ?? ""}`);
    if (Array.from(whyWords(step.what)).some((w) => before.has(w))) return `Builds on “${prev.what}”.`;
  }
  // Round 7b FIX 5: "One step toward your goal: …" fits any step, so it says nothing.
  return "";
}

const WHY_ONLY = /^(?:restates_step|why_mismatch|day_mismatch|false_said)\b/;

/** A "you said …" whose words aren't theirs ("the skill you said always trips you up"). */
function falseClaim(why: string, own: string): string | null {
  const claim = /\byou (?:said|mentioned|told me)\b([^.;,]*)/i.exec(why);
  if (!claim) return null;
  const want = topicWords(claim[1]).map(stem);
  const have = new Set(topicWords(own).map(stem));
  return want.length > 0 && want.filter((w) => have.has(w)).length / want.length < 0.6 ? claim[0].trim() : null;
}

/** Round 7b FIX 5 loop 3: the saved fact a "you said …" is really about, or null. */
export function factBehind(why: string, facts: readonly { id: string; text: string }[]): string | null {
  const claim = /\byou (?:said|mentioned|told me)\b([^.;,]*)/i.exec(why);
  if (!claim) return null;
  const want = topicWords(claim[1]).map(stem);
  if (want.length < 2) return null;
  let best: { id: string; share: number } | null = null;
  for (const f of facts) {
    const have = new Set(topicWords(f.text).map(stem));
    const share = want.filter((w) => have.has(w)).length / want.length;
    if (share >= 0.6 && (!best || share > best.share)) best = { id: f.id, share };
  }
  return best?.id ?? null;
}

export function checkStep(step: GuardStep, ctx: GuardContext, cfg: GuardConfig): GuardResult {
  if (isGenericTitle(step.what, cfg)) return { ok: false, reason: "generic_title", detail: step.what };
  const filler = fillerStart(step, cfg);
  if (filler) return { ok: false, reason: "filler", detail: `"${step.what}" starts with "${filler}" and names no concrete output` };
  const banned = bannedPhraseIn(step.why, cfg) ?? bannedPhraseIn(step.what, cfg);
  if (banned) return { ok: false, reason: "banned_phrase", detail: banned };
  if (step.why.trim().length < cfg.minWhyLength) return { ok: false, reason: "short_why", detail: step.why };
  const clash = timeClash(step.why, step.time);
  if (clash) return { ok: false, reason: "time_clash", detail: clash };
  const own = ctx.ownText ?? ctx.topicText;
  const comfort = comfortClash(step, own, cfg);
  if (comfort) return { ok: false, reason: "comfort_clash", detail: `clashes with what they said: ${comfort}` };
  const skill = missingSkill(step, own, ctx.prior ?? [], cfg);
  if (skill) return { ok: false, reason: "missing_skill", detail: `needs "${skill}", which they said they don't know yet; add a learning or try-it step first` };
  if (ctx.knownText !== undefined) {
    const made = inventedSpecific(step, ctx.knownText, ctx.prior ?? []);
    if (made) return { ok: false, reason: "invented_specific", detail: `"${made}" isn't in what they said, their week or the topic notes; say it generally` };
  }
  // Every reason must point at something real: a day, a fact, the topic or their words.
  const ref = step.why_ref;
  if (!ref) return { ok: false, reason: "no_ref", detail: step.why };
  {
    if (ref.kind === "fact" && !ctx.factIds.includes(ref.ref)) return { ok: false, reason: "unknown_fact", detail: ref.ref };
    if (ref.kind === "calendar" && !ctx.dates.includes(ref.ref)) return { ok: false, reason: "unknown_date", detail: ref.ref };
    if (ref.kind === "topic") {
      const topic = new Set(topicWords(ctx.topicText));
      if (!topicWords(ref.ref).some((w) => topic.has(w))) return { ok: false, reason: "off_topic", detail: ref.ref };
    }
    if (ref.kind === "said" && !saidByStudent(ref.ref, own)) return { ok: false, reason: "false_said", detail: `"${ref.ref}" isn't something they said` };
  }
  // "Since you said …" needs something they said behind it.
  if (SAID_CLAIM.test(step.why) && ref.kind !== "fact" && ref.kind !== "said") {
    return { ok: false, reason: "false_said", detail: `the why says they said something but points at the ${ref.kind}` };
  }
  // Round 7b FIX 5: and the words after it have to be theirs. (A fact's own words are checked where it shows.)
  const claimed = ref.kind === "fact" ? null : falseClaim(step.why, own);
  if (claimed) return { ok: false, reason: "false_said", detail: `"${claimed}" isn't something they said` };
  // Round 7b FIX 4: a real reason, about this step, on this step's day.
  if (restatesStep(step)) return { ok: false, reason: "restates_step", detail: "the why only says the step again; say why it matters" };
  const day = whyDayClash(step, ctx);
  if (day) return { ok: false, reason: "day_mismatch", detail: day };
  const off = whyMismatch(step, ctx);
  if (off) return { ok: false, reason: "why_mismatch", detail: off };
  return { ok: true };
}

/** Round 7 3.2: rewrites before a failing step is dropped. */
export const MAX_FIXES = 2;

export type GateFail<T extends GuardStep> = { step: T; reason: string };

/**
 * Round 7 3.2: check every step in date order (each sees the kept steps
 * before it, so a learning step can come first), rewrite the failing ones,
 * and check again, up to `maxFixes` times; whatever still fails is dropped.
 * Slots stay in date order; a dropped step's slot is null. A rewrite keeps
 * its slot's time, so the guard checks it against the same slot.
 */
export async function gateSteps<T extends GuardStep>(
  steps: readonly T[],
  ctx: GuardContext,
  cfg: GuardConfig,
  fix: (fail: GateFail<T>[]) => Promise<T[]>,
  maxFixes = MAX_FIXES
): Promise<{ slots: (T | null)[]; rounds: number }> {
  const slots: (T | null)[] = [...steps];
  const plain = new Set<number>();
  const kept = (upTo: number) => slots.slice(0, upTo).filter((x): x is T => !!x);
  const check = (): { i: number; reason: string }[] => {
    const out: { i: number; reason: string }[] = [];
    slots.forEach((s, i) => {
      if (!s) return;
      // Only kept steps count as "before it": a failing learning step can't excuse a later one.
      const prior = kept(i).filter((p) => !out.some((o) => slots[o.i] === p));
      const round = { steps: kept(slots.length), at: kept(i).length };
      const r = checkStep(s, { ...ctx, prior, round }, cfg);
      // A why already replaced by the plain one has nothing left to reject.
      if (!r.ok && !(plain.has(i) && (WHY_ONLY.test(r.reason) || r.reason === "short_why"))) out.push({ i, reason: `${r.reason}: ${r.detail}` });
    });
    return out;
  };
  let rounds = 0;
  let bad = check();
  while (bad.length > 0 && rounds < maxFixes) {
    const fixed = await fix(bad.map((b) => ({ step: slots[b.i]!, reason: b.reason })));
    bad.forEach((b, k) => {
      const f = fixed[k];
      const was = slots[b.i]!;
      if (f) slots[b.i] = { ...f, ...(was.time ? { time: was.time } : {}), ...(was.date ? { date: was.date } : {}) };
    });
    rounds++;
    bad = check();
  }
  // Round 7b FIX 2: a made-up count the rewrites kept is said generally instead.
  for (const b of bad) {
    if (b.reason.startsWith("invented_specific") && ctx.knownText !== undefined) slots[b.i] = generalise(slots[b.i]!, ctx.knownText, kept(b.i));
  }
  // Round 7b FIX 4: a good step with no real why keeps its place, with a plain honest one.
  for (const b of bad) {
    if (!WHY_ONLY.test(b.reason)) continue;
    const why = plainWhy(slots[b.i]!, slots.slice(b.i + 1).find((x) => !!x) ?? undefined, kept(b.i).pop());
    slots[b.i] = { ...slots[b.i]!, why, why_ref: { kind: "topic", ref: topicWords(ctx.topicText).slice(0, 6).join(" ") } };
    plain.add(b.i);
  }
  if (bad.length > 0) bad = check();
  // Dropping a step can leave a later one leaning on it (a learning step): check again.
  while (bad.length > 0) {
    for (const b of bad) slots[b.i] = null;
    bad = check();
  }
  // Round 7b FIX 5 loop 3: a plain why names only a step that stayed.
  for (const i of Array.from(plain)) {
    const s = slots[i];
    if (s) slots[i] = { ...s, why: plainWhy(s, slots.slice(i + 1).find((x) => !!x) ?? undefined, kept(i).pop()) };
  }
  return { slots, rounds };
}

/** A short plain sentence for the brief when a step was dropped. */
export function dropNote(count: number): string {
  if (count <= 0) return "";
  return count === 1
    ? "I left out one step that wasn't specific enough or didn't fit what you told me."
    : `I left out ${count} steps that weren't specific enough or didn't fit what you told me.`;
}

// ── Round 6 (item 2): the Because-line truth check ─────────────────────────
// A reason may say "after your shift" or "before your test" only when the
// step's real day and time say so (Priya sim: "comes after your 4-9pm hours"
// on a 6:30 PM Wednesday step). Runs after placement, on the final times.

/** What's true about one placed step: its slot, the labelled blocks that day
 *  (minutes since midnight) and the deadline. */
export type ClaimFacts = {
  date: string;
  time: string;
  minutes?: number;
  blocks: { label: string; start: number; end: number }[];
  deadline?: { date: string; label: string } | null;
  /** Round 7b FIX 4: for "today is free". */
  today?: string;
};

const EXAM_WORD = /^(?:test|exam|final|finals|quiz|midterm|deadline|due date)\b/i;
const BLOCK_WORD = /\b(?:shifts?|work|job|practice|school|debate|soccer|rehearsal|club|games?|class|lessons?|hours|meets?|band|robotics|training|activit(?:y|ies))\b/i;
const WEEKDAY_FULL = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function clockMinutes(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function weekdayIndex(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function daysApart(from: string, to: string): number {
  const ms = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** "4-9pm" → 21:00, the end of a typed range in a reason. */
function rangeEnd(phrase: string): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(phrase);
  if (!m) return null;
  let h = Number(m[4]) % 24;
  const ap = m[6]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  else if (!ap && h >= 1 && h < 8) h += 12;
  return h * 60 + Number(m[5] ?? 0);
}

/** Why a reason is false for its slot, or null when nothing it claims is wrong. */
export function claimCheck(text: string, f: ClaimFacts): string | null {
  if (!text.trim()) return null;
  const start = clockMinutes(f.time);
  const end = start === null ? null : start + (f.minutes ?? 45);
  const deadline = f.deadline ?? null;

  for (const m of Array.from(text.matchAll(/\bafter\s+(?:your|the|my)?\s*([^,.;:!?]{0,40})/gi))) {
    const phrase = m[1].trim();
    if (EXAM_WORD.test(phrase)) {
      if (deadline && f.date < deadline.date) return `says "after ${phrase}" but it is before ${deadline.label}`;
      continue;
    }
    if (start === null) continue;
    const typedEnd = rangeEnd(phrase);
    if (typedEnd !== null) {
      if (start < typedEnd) return `says "after ${phrase}" but starts before it ends`;
      continue;
    }
    if (/^school\b/i.test(phrase)) {
      const school = f.blocks.find((b) => b.label === "school");
      const weekend = [0, 6].includes(weekdayIndex(f.date));
      if (school ? school.end > start : weekend) return `says "after school" but ${weekend ? "it's a weekend" : "school isn't over"}`;
      continue;
    }
    if (!BLOCK_WORD.test(phrase) && !f.blocks.some((b) => phrase.toLowerCase().includes(b.label.toLowerCase().split(" ")[0]))) continue;
    const overlaps = f.blocks.some((b) => end !== null && start < b.end && b.start < end);
    const endedBefore = f.blocks.some((b) => b.end <= start);
    if (overlaps || !endedBefore) return `says "after ${phrase}" but no block ends before ${f.time}`;
  }

  for (const m of Array.from(text.matchAll(/\b(?:before|ahead of)\s+(?:your|the|my)?\s*([^,.;:!?]{0,30})/gi))) {
    const phrase = m[1].trim();
    if (EXAM_WORD.test(phrase)) {
      if (deadline && f.date >= deadline.date) return `says "before ${phrase}" but it is on or after ${deadline.date}`;
      continue;
    }
    if (end !== null && BLOCK_WORD.test(phrase) && !/^school\b/i.test(phrase) && !f.blocks.some((b) => b.start >= end)) {
      return `says "before ${phrase}" but no block starts after it`;
    }
  }

  if (timeClash(text, f.time)) return timeClash(text, f.time);

  // "during your shift", "sits in it": a reason that admits the step is in a block.
  if (/\b(?:sits in|fits (?:inside|in|into)|inside your|within your|during|in the middle of|on a break)\b/i.test(text) && BLOCK_WORD.test(text)) {
    const overlaps = f.blocks.some((b) => end !== null && start !== null && start < b.end && b.start < end);
    if (!overlaps) return "says it sits in a block but it doesn't";
  }

  // "this 6:30 session", "at 4 PM": a clock time that isn't the step's ("4-9pm" ranges are blocks, not claims).
  if (start !== null) {
    for (const m of Array.from(text.matchAll(/\b(?:this|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?!\s*(?:-|–|to)\s*\d)/gi))) {
      const h = Number(m[1]);
      const min = Number(m[2] ?? 0);
      if (h < 1 || h > 12 || min > 59) continue;
      const said = (h % 12) * 60 + min;
      const step = start % 720;
      const meridiemOk = !m[3] || (m[3].toLowerCase() === "pm") === start >= 720;
      if (said !== step || !meridiemOk) return `says ${m[0].trim()} but the step is at ${f.time}`;
    }
  }

  // "the afternoon of the final itself", "the night before your test": a claim about the deadline day.
  const examAlt = "test|exam|final|finals|quiz|midterm";
  // Round 6: "the final is this same day", "same day as your test", "the test is today" / "is tomorrow".
  const sameDay = `(?:${examAlt}) is (?:(?:this|that|the) )?same day|same day as (?:the|your) (?:${examAlt})|(?:${examAlt}) is today|(?:${examAlt})['’]s (?:date|day)|(?:${examAlt}) (?:is|lands|falls|happens)(?: on)? (?:(?:this|that|the) )?(?:same )?(?:date|day)(?! (?:after|before))`;
  if (new RegExp(`\\b(?:(?:day|morning|afternoon|evening) of (?:the|your) (?:${examAlt})|(?:${examAlt}) itself|(?:${examAlt}) day|${sameDay})\\b`, "i").test(text)) {
    if (!deadline || f.date !== deadline.date) return "says it's on the day of the deadline but it isn't";
  }
  if (new RegExp(`\\b(?:night before (?:the|your) (?:${examAlt})|(?:${examAlt}) is tomorrow)\\b`, "i").test(text)) {
    if (!deadline || daysApart(f.date, deadline.date) !== 1) return "says it's the night before but it isn't";
  }

  // "this Saturday", "Saturday morning", "on Saturday", "Saturday is free": a claim about the step's day.
  // A possessive ("Sunday's video") or a deadline ("test on Friday") is a reference, not a claim.
  const day = WEEKDAY_FULL[weekdayIndex(f.date)];
  const days = WEEKDAY_FULL.join("|");
  const dayClaim = new RegExp(
    `\\b(?:(?:this|on)\\s+(${days})(?!['’]s)|(${days})\\s+(?:morning|afternoon|evening|night|is|has|gives|leaves|keeps))\\b`,
    "gi"
  );
  for (const m of Array.from(text.matchAll(dayClaim))) {
    const said = (m[1] ?? m[2]).toLowerCase();
    if (said === day) continue;
    const lead = text.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    if (new RegExp(`\\b(?:${examAlt}|due|deadline)\\b[^.;]*$`, "i").test(lead)) continue;
    return `says ${said} but the step is on ${day}`;
  }
  // Round 7b FIX 4: "Sat, Dec 5 is free" on a Sunday step.
  const free = freeDayClash(text, f.date, f.today);
  if (free) return free;
  // Bug bash K19: "Moved to Thursday as you asked" on a step still on Wednesday.
  const movedTo = new RegExp(`\\b(?:moved?|moving|shifted|pushed|bumped|put)\\b[^.;]{0,20}?\\b(?:to|on|onto)\\s+(${days})\\b`, "i").exec(text);
  if (movedTo && movedTo[1].toLowerCase() !== day) return `says it moved to ${movedTo[1].toLowerCase()} but the step is on ${day}`;
  return null;
}

function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function singular(label: string): string {
  return label.replace(/\b(shift|practice|lesson|game|meet)s\b/i, "$1");
}

/** A plain true reason from the placement itself, no AI: the block it follows,
 *  else how far ahead of the deadline it is, else just the open time. */
export function placementReason(f: ClaimFacts): string {
  const day = WEEKDAY_FULL[weekdayIndex(f.date)];
  const Day = day[0].toUpperCase() + day.slice(1);
  const start = clockMinutes(f.time);
  if (start !== null) {
    const before = f.blocks.filter((b) => b.end <= start && start - b.end <= 120).sort((a, b) => b.end - a.end)[0];
    if (before) return `Starts after ${singular(before.label)} ends (${clock12(before.end)}).`;
  }
  // Round 7 Phase 4 (D58): "137 days before your 5k" says nothing; the count
  // only helps in the last two weeks.
  const n = f.deadline && f.date < f.deadline.date ? daysApart(f.date, f.deadline.date) : 0;
  if (f.deadline && n > 0 && n <= 14) return `Open time on ${Day}, ${n} day${n === 1 ? "" : "s"} before ${f.deadline.label}.`;
  return start !== null ? `Open time on ${Day} at ${clock12(start)}.` : `Open time on ${Day}.`;
}

/** The reason as written when it's true for its slot; otherwise the whole
 *  reason is replaced by a true one from the placement. */
export function truthfulReason(text: string, f: ClaimFacts, plain?: string): string {
  return claimCheck(text, f) ? keepPurpose(text, f, (s) => claimCheck(s, f) !== null, plain) : text;
}

/** Round 7 Phase 4 (D58): a replaced reason lost its purpose ("Open time on
 *  Wednesday" for a run that builds on Monday's). Only the sentences that are
 *  false for, or about, the old slot go; what is left keeps the purpose, with
 *  the block it follows when there is one. Nothing left: the slot reason. */
function keepPurpose(text: string, f: ClaimFacts, bad: (sentence: string) => boolean, plain?: string): string {
  const parts = text.split(/(?<=[.!?;])\s+/).map((s) => s.trim()).filter(Boolean);
  const kept = parts.filter((s) => !bad(s)).map((s) => s.replace(/;$/, ".")).join(" ").trim();
  const slot = placementReason(f);
  // Round 7 loop 3 (D64): "Open time on Thursday at 3:30 PM" explains nothing;
  // a plain why (plainWhy) still says what it is for. Round 7b FIX 4: it was "This
  // step gets you <the step's own result>", which only says the step again.
  const result = plain?.trim() && claimCheck(plain, f) === null ? plain.trim() : "";
  if (!kept || kept.length < 12) return result ? (slot.startsWith("Starts after") ? `${result} ${slot}` : result) : slot;
  const end = /[.!?]$/.test(kept) ? kept : `${kept}.`;
  return slot.startsWith("Starts after") ? `${end} ${slot}` : end;
}

/** A reason that talks about its slot: a day, a clock time, a part of day, or a block. */
// Round 6 item 7: "on 17 Dec", "by Dec 8" name a date too, so a moved step's reason with one is replaced.
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const SLOT_TALK = new RegExp(
  `\\b(?:${WEEKDAY_FULL.join("|")}|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|today|tonight|tomorrow|weekend|morning|afternoon|evening|night|same day|day of|(?:test|exam|final|quiz|midterm)['’]s (?:date|day))\\b|\\d(?::\\d{2})?\\s*(?:am|pm)\\b|${BLOCK_WORD.source}|\\b${MONTH} \\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH}(?![a-z])`,
  "i"
);

/** The reason for a step at its final slot. A step the placement check moved
 *  had its reason written for the old slot, so one that talks about a day, a
 *  time or a block is replaced too, not just one that is provably false. */
export function finalReason(text: string, f: ClaimFacts, moved: boolean, plain?: string): string {
  if (moved && SLOT_TALK.test(text)) return keepPurpose(text, f, (s) => SLOT_TALK.test(s) || claimCheck(s, f) !== null, plain);
  return truthfulReason(text, f, plain);
}

/** Round 7b FIX 5: a step the writer wrote twice ("Photograph 6 sketchbook pages",
 *  "Photograph six sketchbook pages") while the brief lists it once: the extra
 *  one's slot goes to a brief step no task covers. Task index → brief index. */
export function repeatSwaps(taskTitles: readonly string[], briefSteps: readonly { what: string; youll_have?: string }[]): Map<number, number> {
  const key = (s: string) => words(s).map((w) => NUM_WORDS[w] ?? stem(w)).join(" ");
  const out = new Map<number, number>();
  const tk = taskTitles.map(key);
  const bk = briefSteps.map((b) => key(b.what));
  const align = alignSteps(taskTitles, briefSteps);
  const free = new Set(bk.map((_, j) => j).filter((j) => !tk.includes(bk[j]) && !align.some((a, i) => a === j && tk.indexOf(tk[i]) === i)));
  tk.forEach((k, i) => {
    if (tk.indexOf(k) === i || bk.filter((b) => b === k).length >= tk.slice(0, i + 1).filter((t) => t === k).length) return;
    const j = free.has(i) ? i : Array.from(free)[0];
    if (j === undefined) return;
    free.delete(j);
    out.set(i, j);
  });
  return out;
}

/** Round 7 loop 4 (D65): the calendar tasks and the brief's steps come from two
 *  calls, matched by position, and the planner sometimes swaps or replaces a
 *  step ("Retry Taylor and polar" where the brief had "Redo missed series"). Each
 *  task is paired with the brief step whose words it shares, as the one-to-one
 *  pairing with the most shared words; ties keep the given order. A task that
 *  shares no word with any free brief step gets null: none of that step's why,
 *  because or title belongs to it. */
const ALIGN_STOP = new Set(["the", "and", "for", "with", "from", "your", "you", "into", "about", "one", "two", "each", "that", "this", "all", "out", "off", "own", "new"]);
function alignWords(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length > 2 && !ALIGN_STOP.has(w))
      .map((w) => w.replace(/(?:ing|ed|es|s)$/, ""))
      .filter((w) => w.length > 2)
  );
}
export function alignSteps(taskTitles: readonly string[], briefSteps: readonly { what: string; youll_have?: string }[]): (number | null)[] {
  const n = taskTitles.length;
  const m = briefSteps.length;
  const identity = taskTitles.map((_, i) => (i < m ? i : null));
  if (n === 0 || m === 0 || n > 7 || m > 7) return identity;
  const tw = taskTitles.map(alignWords);
  const bw = briefSteps.map((b) => alignWords(`${b.what} ${b.youll_have ?? ""}`));
  const score = (i: number, j: number) => Array.from(tw[i]).filter((w) => bw[j].has(w)).length;
  let best = { total: -1, same: -1, pick: identity };
  const pick: (number | null)[] = [];
  const used = new Set<number>();
  const walk = (i: number, total: number, same: number) => {
    if (i === n) {
      if (total > best.total || (total === best.total && same > best.same)) best = { total, same, pick: pick.slice() };
      return;
    }
    for (let j = 0; j < m; j++) {
      if (used.has(j)) continue;
      used.add(j);
      pick[i] = j;
      walk(i + 1, total + score(i, j), same + (i === j ? 1 : 0));
      used.delete(j);
    }
    pick[i] = null;
    walk(i + 1, total, same);
  };
  walk(0, 0, 0);
  return best.pick.map((j, i) => (j !== null && score(i, j) > 0 ? j : null));
}

/** Round 7b FIX 5 loop 3: the brief decides the steps, so when the writer drifts
 *  (swaps two, drops one, adds its own) the calendar goes back to the brief's
 *  order. Per slot: the written task that really is that step, or null for the
 *  brief's own words. Null when the counts differ (nothing to line up). */
export function followBrief(taskTitles: readonly string[], briefSteps: readonly { what: string; youll_have?: string }[]): (number | null)[] | null {
  if (taskTitles.length !== briefSteps.length) return null;
  const tw = taskTitles.map(alignWords);
  const bw = briefSteps.map((b) => alignWords(b.what));
  const share = (i: number, j: number) => {
    const both = Array.from(tw[i]).filter((w) => bw[j].has(w)).length;
    return both / Math.max(1, Math.min(tw[i].size, bw[j].size));
  };
  const pairs = taskTitles
    .flatMap((_, i) => briefSteps.map((_b, j) => ({ i, j, s: share(i, j) })))
    .filter((p) => p.s >= 0.5)
    .sort((a, b) => b.s - a.s || Math.abs(a.i - a.j) - Math.abs(b.i - b.j));
  const out: (number | null)[] = briefSteps.map(() => null);
  const used = new Set<number>();
  for (const p of pairs) {
    if (used.has(p.i) || out[p.j] !== null) continue;
    used.add(p.i);
    out[p.j] = p.i;
  }
  return out;
}
