# Round 7 progress

Spec: `D:\TANGENT showcase\Round 7\tangent-round7-ai-conversation.md`. Plan: [ROUND7-PLAN.md](ROUND7-PLAN.md). Decisions: [ROUND7-DECISIONS.md](ROUND7-DECISIONS.md).

| Phase | Status | Commit | Evidence |
|---|---|---|---|
| 0: map and plan | done | r7: phase 0 | ROUND7-PLAN.md; npm test 1196 pass, tsc clean, build ok |
| 1: state machine, discovery, voice, memory | done | r7: phase 1 | npm test 1218 pass (incl. lib/conversation/state.test.ts 12, compose.test.ts 8, because.test.ts K11 widened); `npx tsc --noEmit` clean; `npm run build` ok; lint 0 errors (1 pre-existing warning, PathScene.tsx) |
| 2: domain briefs and web lookup | todo | | |
| 3: plans and the step gate | todo | | |
| 4: evals | todo | | |
| 5: live run and report | todo | | |

## Spend (evals and sims, $8 cap)

| Phase | Spend |
|---|---|
| 0 | $0.00 |
| 1 | $0.00 (no evals run; unit tests only) |

## Next

Phase 2: domain briefs (`lib/conversation/domain-brief.ts`), about 300 tokens each, from model knowledge first. Web search runs only when the model is unsure: at most 2 per goal, only in the planning flow, with no personal data. Briefs are cached per topic, and the fallback line is "based on the usual … ". Feed the brief into `discoveryTurn` (`domainBrief`) and the plan brief.
