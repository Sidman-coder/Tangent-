// Round 7: the code gate on discovery's questions and the message it shows.
// Pure (lib/conversation/compose.test.ts).

import type { QuestionKind } from "./domains";
import { OPENER, READY_LEAD, READY_TAIL, READY_UPDATE_LEAD, sameQuestion, type Decision } from "./state";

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
export function gateQuestions(raw: unknown, input: { asked: string[]; closed: Set<string>; allowed: number }): DiscoveryQuestion[] {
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
    out.push({ slot, text, kind, choices: kind === "open" ? [] : choices });
  }
  return out;
}

/** The message for a decision: questions (each its own paragraph) or Ready. */
export function composeMessage(decision: Decision, parts: { lead: string; firstTurn: boolean; questions: DiscoveryQuestion[]; summary: string[]; updated?: boolean }): string {
  const lead = noQuestion(parts.lead);
  if (decision === "ready") {
    const lines = parts.summary.length ? parts.summary : ["A first round of steps sized to your week"];
    return [lead, `${parts.updated ? READY_UPDATE_LEAD : READY_LEAD}\n${lines.map((l) => `- ${l}`).join("\n")}`, READY_TAIL].filter(Boolean).join("\n\n");
  }
  const open = parts.firstTurn ? `${OPENER}.` : "";
  const head = [lead, open].filter(Boolean).join(" ");
  return [head, ...parts.questions.map(renderQuestion)].filter(Boolean).join("\n\n");
}
