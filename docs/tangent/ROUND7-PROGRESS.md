# Round 7 progress

Spec: `D:\TANGENT showcase\Round 7\tangent-round7-ai-conversation.md`. Plan: [ROUND7-PLAN.md](ROUND7-PLAN.md). Decisions: [ROUND7-DECISIONS.md](ROUND7-DECISIONS.md).

| Phase | Status | Commit | Evidence |
|---|---|---|---|
| 0: map and plan | done | r7: phase 0 | ROUND7-PLAN.md; npm test 1196 pass, tsc clean, build ok |
| 1: state machine, discovery, voice, memory | done | r7: phase 1 | npm test 1218 pass (incl. lib/conversation/state.test.ts 12, compose.test.ts 8, because.test.ts K11 widened); `npx tsc --noEmit` clean; `npm run build` ok; lint 0 errors (1 pre-existing warning, PathScene.tsx) |
| 2: domain briefs and web lookup | done | r7: phase 2 | npm test 1224 pass (incl. topic.test.ts 4, state goalOnly, agent-route round 7 sections, models web-search price); `npx tsc --noEmit` clean; `npm run build` compiled; lint 0 errors (1 pre-existing warning). Live smoke (3 goals, eval account): Calc BC and Instagram were checked on the web (2 and 1 searches), the wedding was sure from knowledge (no search) |
| 3: plans and the step gate | done | r7: phase 3 | npm test 1233 pass, 0 fail (new: plan-guard gate tests incl. `gate loop: rewrites up to twice, then drops with the slot kept in order` and `gate loop: a learning step earlier in the round unlocks the skill step; dropping it drops the dependent`; rounds `Round 7 3.3: stated capacity sizes round 1`; state `Round 7: studentWords keeps only the student's own words…`; because `Round 7: a 'said' pointer quotes their own words…`); `npx tsc --noEmit` clean; `npm run build` ok; lint 0 errors (3 pre-existing warnings in CaptureHome.tsx and PathScene.tsx, untouched). Live smoke `npm run eval:pipeline -- --quality --only quality-instagram-growth,quality-ap-chem-final`: 2/2 PASS, $0.025 ($0.012 per plan brief) |
| 4: evals | todo | | |
| 5: live run and report | todo | | |

## Spend (evals and sims, $8 cap)

| Phase | Spend |
|---|---|
| 0 | $0.00 |
| 1 | $0.00 (no evals run; unit tests only) |
| 2 | ≈$0.07 (two brief smoke runs; the second read $0.0354 from ai_usage: knowledge $0.0003 each, search $0.0119–0.0228) |
| 3 | ≈$0.03 (plan-quality smoke, 2 cases, $0.025) |

## Phase 3 notes

- Brief content (3.1): goal line in their terms → approach + honest caveat (shown in the existing note line above the brief card, D31) → round 1 steps (action, why it matters, "Since you said" via the Because line, the if-then line, "You'll have") → What I assumed (includes skipped items, D41) → What happens next (text, D39).
- Step gate (3.2): `checkStep` gains filler, comfort_clash, missing_skill and false_said; `gateSteps` regenerates up to 2× then drops with a note (D34–D37).
- Round size (3.3): 3–6 steps, sized from stated capacity (D38).

**EXTRA** (beyond the spec's letter):
- `lib/ai/plan-quality.ts` passes `prior` to the guard, so the existing quality grader sees learning steps in the same order the gate does.
- A `[plan-brief] gate:` console line when a rewrite or drop happens (for Phase 4 transcripts).
- The unused `guardSteps` helper in `plan-brief-call.ts` was removed (replaced by `gateSteps`).

## Next

Phase 4: evals. Fixtures go in `lib/pipeline/fixtures/round7/`. A Haiku simulated student talks to the real pipeline (discovery → Ready → plan brief), and a Sonnet judge scores 10 dimensions. Covers 10 cases, the swap test, banned-step and false-said counts, question counts (small ≤2, wedding ≥6), before and after scores, costs per discovery and per plan, and up to 4 fix loops. Transcripts go to `docs/tangent/round7/transcripts/`.
