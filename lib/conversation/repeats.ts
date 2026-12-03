// Round 8 slip 4: the same line or fact never shows twice in a conversation's
// replies or in one brief. Pure (repeats.test.ts).

const STOP = new Set("a an the and or of on in at to for with your you i my me it its is are this that so we our be as by from".split(" "));
// Two lines that differ in one of these say different things.
const KEY = /^(?:\d+|no|not|never|nothing|without|cant|dont|wont|isnt|mon|tue|wed|thu|fri|sat|sun|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekdays?|weekends?|mornings?|afternoons?|evenings?|nights?)$/;

const tokens = (s: string): string[] =>
  s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9ñ\s]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));

/** True when two lines say the same thing in (nearly) the same words. */
export function sameLine(a: string, b: string): boolean {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  const key = (s: Set<string>) => Array.from(s).filter((w) => KEY.test(w)).sort().join(" ");
  if (key(A) !== key(B)) return false;
  // "Got it." is manners, not a fact; "Saturdays are out." is one.
  if (Math.min(A.size, B.size) < 3) return key(A) !== "" && Array.from(A).sort().join(" ") === Array.from(B).sort().join(" ");
  const shared = Array.from(A).filter((w) => B.has(w)).length;
  return shared / Math.max(A.size, B.size) >= 0.8;
}

const sentences = (s: string): string[] => s.split(/\n+|(?<=[.!?])\s+/).map((x) => x.replace(/^\s*[-*]\s+/, "").trim()).filter(Boolean);

/** The lines not already said in earlier replies, and each only once. */
export function freshLines(lines: readonly string[], said: readonly string[]): string[] {
  const old = said.flatMap(sentences);
  const out: string[] = [];
  for (const l of lines) if (!old.some((o) => sameLine(o, l)) && !out.some((o) => sameLine(o, l))) out.push(l);
  return out;
}

/** A reply's text without the sentences earlier replies already said. */
export function freshText(text: string, said: readonly string[]): string {
  return freshLines(text.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean), said).join(" ");
}

const LEAD_CLAIM = /^(?:since|because|as)\s+you\s+(?:said|mentioned|told me|wrote|shared)\s+([^,]+),\s*/i;
const bare = (s: string) => s.replace(/^(?:because\s+)?you (?:said|mentioned):?\s*/i, "").replace(/[“”"]/g, "");

/** Their words behind a because or a why's opening claim match one already used. */
function sameFact(a: string, b: string): boolean {
  const A = tokens(a).map((w) => w.replace(/(?:ing|ed|s)$/, "")).filter((w) => w !== "youre");
  const B = new Set(tokens(b).map((w) => w.replace(/(?:ing|ed|s)$/, "")).filter((w) => w !== "youre"));
  const min = Math.min(A.length, B.size);
  return min > 0 && A.filter((w) => B.has(w)).length / min >= 0.8 && (min >= 2 || A.length === B.size);
}

/** One brief's steps, each fact and each why shown once (the first step keeps it). */
export function oncePerBrief<T extends { why: string; because: string }>(steps: readonly T[]): T[] {
  const facts: string[] = [];
  const whys: string[] = [];
  return steps.map((s) => {
    let why = s.why;
    const claim = LEAD_CLAIM.exec(why);
    if (claim) {
      if (facts.some((f) => sameFact(f, claim[1]))) {
        const rest = why.slice(claim[0].length).trim();
        why = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : "";
      } else facts.push(claim[1]);
    }
    if (why && whys.some((w) => sameLine(w, why))) why = "";
    if (why) whys.push(why);
    let because = s.because;
    // A day's calendar line names its date, so only their words repeat here.
    const isFact = /^(?:because\s+)?you\b/i.test(because);
    if (because && isFact) {
      if (facts.some((f) => sameFact(f, bare(because)))) because = "";
      else facts.push(bare(because));
    } else if (because && facts.includes(because)) because = "";
    else if (because) facts.push(because);
    return { ...s, why, because };
  });
}

/** A markdown reply without the sentences earlier replies already said; its layout stays. */
export function freshReply(text: string, said: readonly string[]): string {
  if (said.length === 0) return text;
  const old = said.flatMap(sentences);
  const out = text.split("\n").flatMap((line) => {
    const lead = /^\s*(?:[-*]|\d+\.)?\s*/.exec(line)?.[0] ?? "";
    const body = line.slice(lead.length);
    if (!body.trim()) return [line];
    const kept = body.split(/(?<=[.!?])\s+/).filter((s) => !old.some((o) => sameLine(o, s)));
    return kept.length ? [lead + kept.join(" ")] : [];
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() || text;
}
