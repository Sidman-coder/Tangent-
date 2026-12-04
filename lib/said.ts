// Round 8 slip 5: "you said" is only for what the student said outright. When
// their own sentence hedged ("Probably more on Thursday"), the claim becomes
// "you mentioned". Pure (lib/said.test.ts).

import { topicWords } from "./ai/plan-guard";

const HEDGE =
  /\b(?:probably|prob|prolly|maybe|perhaps|possibly|i (?:think|guess|suppose)(?! (?:out loud|about|of|in|through|best|better)\b)|i don'?t think|not (?:sure|certain)|(?:it|that|there|i|we|they|he|she|which) (?:might|could)(?! (?:run|not|never|do|play|already)\b)|might be|idk|dunno|kind ?of|kinda|sort ?of|sorta|hopefully|i(?:'m| am) guessing)\b/i;

/** True when a sentence of theirs hedges: "maybe", "I think", "probably". */
export function isHedged(sentence: string): boolean {
  return HEDGE.test(sentence.replace(/’/g, "'"));
}

const root = (w: string) => w.replace(/(?:ing|ed|es|s)$/, "");
// topicWords drops short words; a number or a day still counts.
const wordsOf = (s: string): string[] => Array.from(new Set([...topicWords(s).map(root), ...(s.match(/\d+/g) ?? [])]));

/** The sentence of theirs a claim is about: the one sharing the most words. */
function sourceOf(claim: string, own: string): string | null {
  const want = wordsOf(claim);
  let best: { line: string; share: number } | null = null;
  for (const line of own.split(/\n+|(?<=[.!?;])\s+/)) {
    const have = new Set(wordsOf(line));
    const share = want.filter((w) => have.has(w)).length;
    if (share > 0 && (!best || share > best.share)) best = { line, share };
  }
  return best?.line ?? null;
}

const CLAIM = /\b(you)\s+(?:said|told me|wrote)\b(?=([^.;!?]*))/gi;

const ANY_CLAIM = /\b(you)\s+(?:said|told me|wrote|mentioned)\s+(?:that\s+)?(?=([^.;,!?]*))/gi;

/** True when most of a claim's words (60%) are words they used. */
export function isTheirs(claim: string, own: string): boolean {
  const have = new Set(wordsOf(own));
  const want = wordsOf(claim);
  return want.length > 0 && want.filter((w) => have.has(w)).length / want.length >= 0.6;
}

/** Round 8: a reason that says "you said" about words that aren't mostly theirs
 *  keeps the point and drops the claim ("the longer block you said weekends
 *  allow" becomes "the longer block weekends allow"). Quotes are checked elsewhere. */
export function groundedSaid(text: string, own: string): string {
  return text.replace(ANY_CLAIM, (whole, you: string, rest: string, at: number) => {
    if (/^[“"]/.test(rest)) return whole;
    if (wordsOf(rest).length === 0 || isTheirs(rest, own)) return whole;
    return you[0] === "Y" || at === 0 ? "\u0001" : "";
  }).replace(/\u0001(.)/g, (_, c: string) => c.toUpperCase());
}

/** A text with every "you said" about a hedged sentence reworded to "you mentioned". */
export function honestSaid(text: string, own: string): string {
  return text.replace(CLAIM, (whole, you: string, rest: string) => {
    const claim = rest.split(/,\s/)[0];
    const source = sourceOf(claim, own);
    return isHedged(claim) || (source !== null && isHedged(source)) ? `${you} mentioned` : whole;
  });
}
