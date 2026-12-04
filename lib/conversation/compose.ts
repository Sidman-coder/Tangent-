// Round 7: the code gate on discovery's questions and the message it shows.
// Pure (lib/conversation/compose.test.ts).

import type { QuestionKind } from "./domains";
import { freshLines, freshText, sameLine } from "./repeats";
import { OPENER, READY_LEAD, READY_REST, READY_SAME, READY_TAIL, READY_UPDATE_LEAD, sameQuestion, type Decision } from "./state";

/** The last Ready's lines an update keeps unsaid: their promise still holds (slip 4). */
export function keptLines(summary: readonly string[], shown: readonly string[]): string[] {
  return summary.filter((l) => shown.some((s) => sameLine(s, l)));
}

export type DiscoveryQuestion = { slot: string; text: string; kind: QuestionKind; choices: string[] };

export const clip = (s: unknown, n: number): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");

/** Drops any question out of a lead line: the lead reacts, the questions ask. */
export const noQuestion = (s: string): string =>
  s
    .split(/(?<=[.!?])\s+/)
    .filter((x) => !x.includes("?"))
    .join(" ")
    .trim();

/** A question with its options inline: "Text? (A / B / C, or something else)". */
export function renderQuestion(q: DiscoveryQuestion): string {
  const text = q.text.trim().replace(/[\s?.]*$/, "") + "?";
  if (q.kind === "open" || q.choices.length < 2) return text;
  const opts = q.choices.join(" / ");
  return `${text} (${q.kind === "choice+other" ? `${opts}, or something else` : opts})`;
}

/** The model's questions, gated: real, new, on open slots, at most `allowed`, 2–5 choices or open. */
export function gateQuestions(raw: unknown, input: { asked: string[]; closed: Set<string>; allowed: number; /** Questions to drop by their words. */ skip?: (q: { text: string; choices: string[] }) => boolean }): DiscoveryQuestion[] {
  const out: DiscoveryQuestion[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (out.length >= input.allowed) break;
    const q = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    const text = clip(q.text, 200);
    const slot = clip(q.slot, 32);
    if (!text || input.closed.has(slot)) continue;
    if (input.asked.some((a) => sameQuestion(a, text)) || out.some((o) => sameQuestion(o.text, text))) continue;
    let kind: QuestionKind = q.kind === "choice" || q.kind === "choice+other" ? q.kind : "open";
    const choices = Array.from(new Set((Array.isArray(q.choices) ? q.choices : []).map((c) => clip(c, 60)).filter(Boolean))).slice(0, 5);
    if (kind !== "open" && choices.length < 2) kind = "open";
    if (input.skip?.({ text, choices })) continue;
    out.push({ slot, text, kind, choices: kind === "open" ? [] : choices });
  }
  return out;
}

/** The message for a decision: questions (each its own paragraph) or Ready. */
export function composeMessage(decision: Decision, parts: { lead: string; firstTurn: boolean; questions: DiscoveryQuestion[]; summary: string[]; updated?: boolean; said?: string[] }): string {
  // Round 8 slip 4: nothing an earlier reply already said is said again.
  const said = parts.said ?? [];
  const lead = freshText(noQuestion(parts.lead), said);
  if (decision === "ready") {
    const all = parts.summary.length ? parts.summary : ["A first round of steps sized to your week"];
    if (parts.updated) {
      const fresh = freshLines(all, said);
      if (fresh.length === 0) return [lead, READY_SAME, READY_TAIL].filter(Boolean).join("\n\n");
      const rest = fresh.length < all.length ? READY_REST : "";
      return [lead, `${READY_UPDATE_LEAD}\n${fresh.map((l) => `- ${l}`).join("\n")}`, rest, READY_TAIL].filter(Boolean).join("\n\n");
    }
    const lines = freshLines(all, []);
    return [lead, `${READY_LEAD}\n${lines.map((l) => `- ${l}`).join("\n")}`, READY_TAIL].filter(Boolean).join("\n\n");
  }
  const open = parts.firstTurn ? `${OPENER}.` : "";
  const head = [lead, open].filter(Boolean).join(" ");
  return [head, ...parts.questions.map(renderQuestion)].filter(Boolean).join("\n\n");
}
