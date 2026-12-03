// Review 2026-11-28: every capture queued "Tangent has 3 questions", even
// "dentist appointment next Tuesday at 4:15pm". AGENTS.md: ask only when the
// answer would change the plan. An appointment at a time the student gave, a
// standing commitment, a Canvas item or a short errand has nothing for the
// answers to change, so no questions are queued for it. The background tidy
// still runs. Pure.

import type { Task } from "@/lib/types";
import { commitmentOf } from "./task-kind";

const CLOCK = /\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)(?=\s|$|[.,!?])|\b(?:[01]?\d|2[0-3]):[0-5]\d\b|\b(?:noon|midnight)\b/i;
/** Work with a size and a way to go about it: what questions can sharpen. */
const WORK = /\b(?:study|studying|essay|paper|project|homework|hw|prep|prepare|review|write|writing|draft|research|practice|read|reading|learn|build|finish|portfolio|application|apply|presentation|slides|lab|report|problem set|pset|test|exam|quiz|final|midterm)\b/i;

export function worthAsking(task: Task, request: string): boolean {
  if (task.source === "canvas" || task.kind === "commitment" || task.kind === "school") return false;
  // Bug bash K14: "Soccer practice" or "Driving test" at 10am is something they
  // show up to, and "Pick up my sister from dance" is an errand, even with a
  // work word in it. Only a Goal step has a plan for the answers to change.
  if (commitmentOf(task) !== "flexible") return false;
  const said = `${request} ${task.title}`;
  const work = WORK.test(said);
  // "dentist appointment tuesday at 4:15pm": a time they chose, nothing to plan.
  if (CLOCK.test(request) && !work) return false;
  // "call grandma", "buy poster board": an errand, not work to size.
  if (!work && task.title.trim().split(/\s+/).length <= 4) return false;
  return true;
}
