// Round 7: pure helpers over discovery's config (config/discovery.json, loaded
// by ./discovery-config.ts). Each takes the config, so tests pass their own.

export type GoalSize = "small" | "medium" | "big";
export type QuestionKind = "choice" | "open" | "choice+other";
export type SlotStage = "logistics" | "constraints" | "fit" | "why";
export type SlotDef = { key: string; stage: SlotStage; must: boolean; ask: string; kind: QuestionKind; /** Round 7b: the question code asks when a big goal's model call has none left. */ q?: string };
export type DomainDef = { match: string[]; /** Round 8: the size goals like this stay once asking has started. */ size?: GoalSize; slots: SlotDef[] };
export type DiscoveryConfig = {
  sizes: Record<GoalSize, { min: number; max: number }>;
  perMessage: number;
  minConfidence: number;
  sizeHints?: Partial<Record<GoalSize, string[]>>;
  brief?: { searchEnabled: boolean; maxSearches: number; skipSearchAboveUsd: number; ttlHours: { knowledge: number; web: number } };
  domains: Record<string, DomainDef>;
};

export const STAGES: SlotStage[] = ["logistics", "constraints", "fit", "why"];

/** Lowercase words with a space either side, so " sat " never matches "saturday". */
const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim()} `;
const has = (text: string, word: string) => text.includes(norm(word));

/** The domain a goal reads as, by its whole words ("general" when none match). */
export function domainFor(goal: string, cfg: DiscoveryConfig): string {
  const text = norm(goal);
  let best = "general";
  let bestHits = 0;
  for (const [name, d] of Object.entries(cfg.domains)) {
    const hits = d.match.filter((w) => has(text, w)).length;
    if (hits > bestHits) {
      best = name;
      bestHits = hits;
    }
  }
  return best;
}

/** A size the goal's words decide outright ("wedding" is big, "quiz" small), or null. */
export function sizeHint(goal: string, cfg: DiscoveryConfig): GoalSize | null {
  const text = norm(goal);
  for (const size of ["big", "small", "medium"] as GoalSize[]) {
    if ((cfg.sizeHints?.[size] ?? []).some((w) => w.split("+").every((x) => has(text, x)))) return size;
  }
  return null;
}

/** The size this turn is asked at. Round 8: the model sized the same goal again
 *  every turn, and one that shrank to "small" went Ready with must-haves open.
 *  Their words decide first, then the kind of goal; the model only on the first
 *  turn, or for a kind with no size, and never down to "small" after asking. */
export function turnSize(input: { goal: string; domain: string; asked: number; model: GoalSize }, cfg: DiscoveryConfig): GoalSize {
  const hinted = sizeHint(input.goal, cfg);
  if (hinted) return hinted;
  const own = cfg.domains[input.domain]?.size;
  if (input.asked === 0) return input.model === "small" ? "small" : own ?? input.model;
  return own ?? (input.model === "small" ? "medium" : input.model);
}

/** The domain's slots in asking order: logistics, constraints, fit, why. */
export function orderedSlots(domain: string, cfg: DiscoveryConfig): SlotDef[] {
  const d = cfg.domains[domain] ?? cfg.domains.general;
  return [...d.slots].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
}
