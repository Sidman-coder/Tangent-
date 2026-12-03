// Does a new ask belong to a project the student already has? Matched in code
// rather than left to the model, which spotted "start a robotics club" inside
// "Launching a School Robotics Team" only some of the time.

const STOP = new Set([
  "a", "an", "the", "my", "our", "to", "for", "of", "at", "in", "on", "and", "or", "with", "school",
  "start", "starting", "launch", "launching", "make", "making", "build", "building", "plan", "planning",
  "new", "get", "getting", "do", "doing", "work", "working", "help", "me", "i", "project", "this", "that",
]);

/** Bug bash K20: one stem for every form, used on both sides: "dance",
 *  "dances" and "dancing" are all "danc"; "code", "codes", "coding" are "cod". */
export function stemWord(word: string): string {
  let s = word.toLowerCase();
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("es")) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  if (s.length > 3 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}

/** Content words by stem, each with its weight: 2 for a distinctive word
 *  (five letters or more, or an acronym like SAT or ICF), else 1. */
function words(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const raw of text.split(/[^A-Za-z0-9]+/)) {
    const lower = raw.toLowerCase();
    if (lower.length < 3 || STOP.has(lower)) continue;
    const acronym = /^[A-Z]{3,5}$/.test(raw);
    const weight = lower.length >= 5 || acronym ? 2 : 1;
    const stem = stemWord(lower);
    out.set(stem, Math.max(out.get(stem) ?? 0, weight));
  }
  return out;
}

/** The weight two words share: same stem, or one a 4+ letter start of the
 *  other ("insta" in "instagram"); 0 when they don't match. */
function shared(a: string, aw: number, b: string, bw: number): number {
  if (a === b) return Math.max(aw, bw);
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length >= 4 && long.startsWith(short)) return short.length >= 5 ? 2 : 1;
  return 0;
}

/** The project this request most plausibly belongs to, or null. One shared
 *  distinctive word (five letters or more, like "robotics", or an acronym like
 *  "SAT") is enough; shorter words need a second one, so "AP Chem" alone
 *  doesn't capture every chem ask. A project's saved nicknames (`aliases`,
 *  learned when the student picked it) count as words of its name. */
export function matchProject<T extends { title: string; aliases?: readonly string[] }>(request: string, projects: T[]): T | null {
  const asked = words(request);
  let best: { project: T; score: number } | null = null;
  for (const project of projects) {
    const named = words([project.title, ...(project.aliases ?? [])].join(" "));
    let score = 0;
    named.forEach((tw, t) => {
      let top = 0;
      asked.forEach((aw, a) => {
        top = Math.max(top, shared(a, aw, t, tw));
      });
      score += top;
    });
    if (score >= 2 && (!best || score > best.score)) best = { project, score };
  }
  return best?.project ?? null;
}
