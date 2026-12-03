// Round 7: discovery's budgets and domains (config/discovery.json). The
// server imports the JSON (the bundler and scripts/eval-hooks.mjs handle it);
// the pure helpers live in ./domains.ts.

import raw from "../../config/discovery.json";
import * as d from "./domains";

export type { DiscoveryConfig, GoalSize, QuestionKind, SlotDef, SlotStage } from "./domains";

export const DISCOVERY: d.DiscoveryConfig = raw as unknown as d.DiscoveryConfig;

export const domainFor = (goal: string) => d.domainFor(goal, DISCOVERY);
export const sizeHint = (goal: string) => d.sizeHint(goal, DISCOVERY);
export const turnSize = (input: Parameters<typeof d.turnSize>[0]) => d.turnSize(input, DISCOVERY);
export const orderedSlots = (domain: string) => d.orderedSlots(domain, DISCOVERY);
