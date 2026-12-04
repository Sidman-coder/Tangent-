// Round 7 Phase 2: the pure parts of a domain brief. The topic a search may
// use (never personal data), the cache key, and the "based on the usual …"
// wording when the brief comes from knowledge alone (lib/conversation/topic.test.ts).

/** A topic is safe to search when nothing in it could identify the student. */
const PERSONAL = [
  /@/, // emails, handles
  /\b\d{3}[-.\s]?\d{3,4}\b/, // phone-ish numbers
  /\b(?:i|me|my|mine|i'm|we|our|us)\b/i, // the student's own words
  /\b(?:sister|brother|mom|dad|mother|father|cousin|aunt|uncle|grandma|grandpa|friend|boyfriend|girlfriend|teacher|coach)'?s?\b/i,
  /\b(?:street|st\.|avenue|ave\.|road|rd\.|apt|zip)\b/i,
];

/** The query a web search may use, or null when it isn't topic-only. */
export function safeQuery(topic: string, avoid: readonly string[] = []): string | null {
  const q = topic.replace(/\s+/g, " ").trim();
  if (q.length < 3 || q.length > 80) return null;
  if (PERSONAL.some((r) => r.test(q))) return null;
  // Words the student's context names (their name, school, town) never go out.
  const lower = ` ${q.toLowerCase()} `;
  for (const w of avoid) {
    const x = w.trim().toLowerCase();
    if (x.length >= 3 && lower.includes(` ${x} `)) return null;
  }
  return q;
}

/** The cache key for a topic or goal: lowercase words, sorted, no filler. */
const FILLER = new Set("a an the my for to of on in at and or with i want get be is help me plan this my your".split(" "));
export function topicKey(text: string): string {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w && !FILLER.has(w)),
    ),
  )
    .sort()
    .join(" ");
}

/** "AP Calculus BC exam" → "based on the usual AP Calculus BC exam". */
export function usualPhrase(topic: string): string {
  const t = topic.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  return t ? `based on the usual ${t}` : "based on what's usual";
}

const DATE = /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?\b(?:\s*[-–]\s*(?:\d{1,2}))?(?:,?\s+20\d\d)?/g;

/** Round 8: a looked-up date ("May 10, 2027", an AP exam) ended up in a class
 *  test's plan as if it were theirs. The brief's dates are never given to the
 *  planner: theirs come from them. */
export function withoutDates(text: string): string {
  return text.replace(DATE, "the official date");
}

/** A brief as the prompts read it: plain lines (no markdown), at most `max`
 *  characters, cut at the end of a sentence or line, never mid-word. */
export function tidyBrief(raw: string, max = 1600): string {
  const text = withoutDates(raw)
    .replace(/\r/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const end = Math.max(head.lastIndexOf(". "), head.lastIndexOf(".\n"), head.lastIndexOf("\n"));
  return (end > max / 2 ? head.slice(0, end + 1) : head.slice(0, head.lastIndexOf(" "))).trim();
}

/** The brief as the prompts read it, with where it came from. */
export function briefBlock(b: { topic: string; text: string; source: "knowledge" | "web"; sure: boolean }): string {
  const head =
    b.source === "web"
      ? `Topic: ${b.topic} (checked on the web today).`
      : b.sure
        ? `Topic: ${b.topic} (general knowledge).`
        : `Topic: ${b.topic} (general knowledge, not checked: when a question names its usual parts, say "${usualPhrase(b.topic)}").`;
  return `${head}\n${b.text.trim()}`;
}
