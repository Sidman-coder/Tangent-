// Round 7 Phase 2: understanding the subject. Before asking and before
// planning, a ~300-token internal brief on the goal's topic: what it involves,
// the usual parts or units, pitfalls, what good looks like, and the questions
// that matter most.
//
// - Knowledge first: one FAST call (domainBrief), cached per goal and topic.
// - The web only when the model is unsure or the facts change (exam dates,
//   platform practice), only in the planning flow (D5), one call with the
//   server web search tool (max_uses 2), and only the generic topic is sent:
//   the search call never sees the goal, the answers or the student.
// - No search (off, over the spend line, failed): the brief stays knowledge
//   and the prompts say "based on the usual …".

import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { callClaude, messageText, spentTodayUsd } from "@/lib/ai/call";
import { getRequestContext } from "@/lib/request-context";
import { DISCOVERY } from "./discovery-config";
import { briefBlock, safeQuery, tidyBrief, topicKey } from "./topic";

export type DomainBrief = {
  topic: string;
  text: string;
  /** False when the facts may be wrong or out of date. */
  sure: boolean;
  source: "knowledge" | "web";
  searches: number;
  /** For prompts: the brief with where it came from. */
  block: string;
};

const SETTINGS = DISCOVERY.brief ?? { searchEnabled: false, maxSearches: 0, skipSearchAboveUsd: 0, ttlHours: { knowledge: 168, web: 24 } };
const MAX_ENTRIES = 300;

type Entry = { brief: DomainBrief; at: number };
const byGoal = new Map<string, Entry>();
const byTopic = new Map<string, Entry>();
const pending = new Map<string, Promise<DomainBrief | null>>();

function fresh(e: Entry | undefined): DomainBrief | null {
  if (!e) return null;
  const ttl = (e.brief.source === "web" ? SETTINGS.ttlHours.web : SETTINGS.ttlHours.knowledge) * 3_600_000;
  return Date.now() - e.at < ttl ? e.brief : null;
}

function remember(map: Map<string, Entry>, key: string, brief: DomainBrief) {
  if (!key) return;
  map.delete(key);
  map.set(key, { brief, at: Date.now() });
  while (map.size > MAX_ENTRIES) map.delete(map.keys().next().value as string);
}

const SCHEMA = {
  type: "object",
  properties: {
    topic: { type: "string" },
    brief: { type: "string" },
    sure: { type: "boolean" },
    time_sensitive: { type: "boolean" },
  },
  required: ["topic", "brief", "sure", "time_sensitive"],
  additionalProperties: false,
} as const;

const KNOWLEDGE_SYSTEM = `You write a short internal brief about the TOPIC of a student's goal, for a planner that will ask them questions and then plan it. The student never sees it.

Return:
- topic: the general topic in 2 to 6 words, the way a search engine would name it, with nothing personal (no names, schools, towns, relatives or possessives like "sister's" or "my", no dates): "AP Calculus BC exam", "Instagram art account growth", "Wedding planning".
- brief: under 220 words, plain lines, no markdown headers:
  Involves: what it takes, in one or two lines.
  Usual parts: the real units, stages or pieces, named ("Limits; Derivatives; ...; Parametric, polar and vector; Series").
  Pitfalls: the 2 or 3 mistakes students make.
  Good looks like: what a strong result is.
  Ask first: the 3 questions whose answers change a plan most for this topic.
- sure: false when you don't reliably know the parts, or when they depend on a specific school, year or platform change.
- time_sensitive: true when the key facts change from year to year (exam dates and formats, platform algorithms, application deadlines).`;

function clip(s: unknown, n: number): string {
  return typeof s === "string" ? s.replace(/\r/g, "").trim().slice(0, n) : "";
}

/** The knowledge brief for a goal (cached), or null when the call failed. */
export async function knowledgeBrief(goal: string): Promise<DomainBrief | null> {
  const gk = topicKey(goal);
  const hit = fresh(byGoal.get(gk));
  if (hit) return hit;
  const inFlight = pending.get(gk);
  if (inFlight) return inFlight;
  const run = (async (): Promise<DomainBrief | null> => {
    const r = await callClaude(
      "domainBrief",
      { system: KNOWLEDGE_SYSTEM, messages: [{ role: "user", content: `Goal: ${goal.slice(0, 400)}` }] },
      { format: { type: "json_schema", schema: SCHEMA } as Anthropic.JSONOutputFormat, label: "domainBrief" },
    );
    if (!r.ok) return null;
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(messageText(r.message)) as Record<string, unknown>;
    } catch {
      return null;
    }
    const topic = clip(raw.topic, 80);
    const text = typeof raw.brief === "string" ? tidyBrief(raw.brief) : "";
    if (!topic || !text) return null;
    // A topic already checked on the web wins over a fresh knowledge brief.
    const known = fresh(byTopic.get(topicKey(topic)));
    const sure = raw.sure === true && raw.time_sensitive !== true;
    const brief: DomainBrief = known ?? { topic, text, sure, source: "knowledge", searches: 0, block: briefBlock({ topic, text, source: "knowledge", sure }) };
    remember(byGoal, gk, brief);
    if (!known) remember(byTopic, topicKey(topic), brief);
    return brief;
  })().finally(() => pending.delete(gk));
  pending.set(gk, run);
  return run;
}

/** Whether today's spend leaves room for a search (no context: no search). */
async function roomToSearch(): Promise<boolean> {
  try {
    return (await spentTodayUsd(getRequestContext())) < SETTINGS.skipSearchAboveUsd;
  } catch {
    return false;
  }
}

const SEARCH_TOOLS: Record<"FAST" | "SMART", Anthropic.Messages.ToolUnion> = {
  FAST: { type: "web_search_20250305", name: "web_search", max_uses: 2 },
  SMART: { type: "web_search_20260209", name: "web_search", max_uses: 2 },
};

/**
 * The planning flow's brief: the knowledge brief, checked on the web when the
 * model wasn't sure. `avoid` lists words from the student's answers (names,
 * places) that must never reach a search. Never throws; null only when there
 * is no brief at all.
 */
export async function planningBrief(goal: string, avoid: readonly string[] = []): Promise<DomainBrief | null> {
  const base = await knowledgeBrief(goal).catch(() => null);
  if (!base || base.sure || base.source === "web") return base;
  const checked = fresh(byTopic.get(topicKey(base.topic)));
  if (checked?.source === "web") {
    remember(byGoal, topicKey(goal), checked);
    return checked;
  }
  const query = safeQuery(base.topic, avoid);
  if (!SETTINGS.searchEnabled || SETTINGS.maxSearches <= 0 || !query) {
    if (!query) console.log("[domain-brief] search skipped: topic not topic-only");
    return base;
  }
  if (!(await roomToSearch())) {
    console.log("[domain-brief] search skipped: spend line");
    return base;
  }
  const request = {
    max_tokens: 900,
    system: `Today is ${new Date().toISOString().slice(0, 10)}. You check a short internal brief about a topic against the web and rewrite it; describe the next upcoming cycle (exam, season, deadline), not one that has passed. Search only for the topic itself, at most ${SETTINGS.maxSearches} searches. Keep the same plain-line shape (Involves, Usual parts, Pitfalls, Good looks like, Ask first), under 220 words, and correct anything out of date. Reply with the brief only: no preamble, no markdown, no citations in the text.`,
    messages: [{ role: "user" as const, content: `Topic: ${query}\n\nBrief from memory:\n${base.text}` }],
  };
  let r = await callClaude("domainSearch", { ...request, tools: [SEARCH_TOOLS.FAST] }, { label: "domainSearch" });
  if (!r.ok && r.status === 400) {
    // D4: the basic tool may not run on FAST; one try on SMART's tool.
    r = await callClaude("domainSearch", { ...request, tools: [SEARCH_TOOLS.SMART] }, { label: "domainSearch", tier: "SMART", route: "search-smart" });
  }
  if (!r.ok) {
    console.warn("[domain-brief] search failed:", r.status, r.error.slice(0, 120));
    return base;
  }
  const searches = r.message.usage.server_tool_use?.web_search_requests ?? 0;
  // The brief is the text after the last search result ("I'll check…" comes before it).
  const blocks = r.message.content;
  const lastResult = blocks.map((b) => b.type).lastIndexOf("web_search_tool_result");
  const text = tidyBrief(
    blocks
      .slice(lastResult + 1)
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join(""),
  );
  if (!text || searches === 0) return base;
  const brief: DomainBrief = { topic: base.topic, text, sure: true, source: "web", searches, block: briefBlock({ topic: base.topic, text, source: "web", sure: true }) };
  remember(byTopic, topicKey(base.topic), brief);
  remember(byGoal, topicKey(goal), brief);
  console.log(`[domain-brief] checked on the web: ${searches} search(es)`);
  return brief;
}

/** Tests and evals: forget every cached brief. */
export function clearBriefCache(): void {
  byGoal.clear();
  byTopic.clear();
  pending.clear();
}
