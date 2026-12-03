# Round 7 progress

Spec: `D:\TANGENT showcase\Round 7\tangent-round7-ai-conversation.md`. Plan: [ROUND7-PLAN.md](ROUND7-PLAN.md). Decisions: [ROUND7-DECISIONS.md](ROUND7-DECISIONS.md).

| Phase | Status | Commit | Evidence |
|---|---|---|---|
| 0: map and plan | done | r7: phase 0 | ROUND7-PLAN.md; npm test 1196 pass, tsc clean, build ok |
| 1: state machine, discovery, voice, memory | done | r7: phase 1 | npm test 1218 pass (incl. lib/conversation/state.test.ts 12, compose.test.ts 8, because.test.ts K11 widened); `npx tsc --noEmit` clean; `npm run build` ok; lint 0 errors (1 pre-existing warning, PathScene.tsx) |
| 2: domain briefs and web lookup | done | r7: phase 2 | npm test 1224 pass (incl. topic.test.ts 4, state goalOnly, agent-route round 7 sections, models web-search price); `npx tsc --noEmit` clean; `npm run build` compiled; lint 0 errors (1 pre-existing warning). Live smoke (3 goals, eval account): Calc BC and Instagram were checked on the web (2 and 1 searches), the wedding was sure from knowledge (no search) |
| 3: plans and the step gate | done | r7: phase 3 | npm test 1233 pass, 0 fail (new: plan-guard gate tests incl. `gate loop: rewrites up to twice, then drops with the slot kept in order` and `gate loop: a learning step earlier in the round unlocks the skill step; dropping it drops the dependent`; rounds `Round 7 3.3: stated capacity sizes round 1`; state `Round 7: studentWords keeps only the student's own words…`; because `Round 7: a 'said' pointer quotes their own words…`); `npx tsc --noEmit` clean; `npm run build` ok; lint 0 errors (3 pre-existing warnings in CaptureHome.tsx and PathScene.tsx, untouched). Live smoke `npm run eval:pipeline -- --quality --only quality-instagram-growth,quality-ap-chem-final`: 2/2 PASS, $0.025 ($0.012 per plan brief) |
| 4: evals | done, bar NOT met (4 fix loops used) | r7: phase 4 | baseline 2.47 → final 3.46 (all 12 cases; bar 4.2; 0 dimensions at or above 4.2). Swap test PASS. Banned steps 0 and false "you said" 0 in final (after-4 had one 5k line). Quiz asked 2 questions (≤2 PASS); wedding asked 2 (≥6 FAIL). Flow $0.016 → $0.034 average, $0.047 max. npm test 1244 pass, 0 fail; `npx tsc --noEmit` clean; `npm run build` ok; lint 0 errors (3 old warnings); router fixtures (`lib/pipeline/fixtures.test.ts`, in npm test) pass; `npm run eval:pipeline` 46/63, the 17 failures all from the eval account hitting its daily budget, then re-run (D68) 16/17. The one left, `r4-how-do-i-get`, routes to Tangents; its routing path is unchanged since 2aa7f19 (D69, for Sid). Bugbash `journeys-ai.spec.ts` + `kitems.spec.ts` on the production build: 13 passed, 0 failed, 23 skipped by design. |
| 5: live run and report | done | r7: phase 5 | The 3 live cases ran through the real chat UI on the production build as student-b: Calc BC, camera-shy Instagram and wedding all reached a plan brief, with 0 page errors and 0 API errors; each flow cost $0.029–0.034 (`docs/tangent/round7/live/`). Bugbash `journeys-ai.spec.ts` 8 passed and `kitems.spec.ts` 5 passed, 0 failed. npm test 1244 pass, 0 fail; `npx tsc --noEmit` clean; lint 0 errors (4 old warnings, none in Round 7 files); `npm run build` compiled. Report: [ROUND7-REPORT.md](ROUND7-REPORT.md). |

## Spend (evals and sims, $8 cap)

| Phase | Spend |
|---|---|
| 0 | $0.00 |
| 1 | $0.00 (no evals run; unit tests only) |
| 2 | ≈$0.07 (two brief smoke runs; the second read $0.0354 from ai_usage: knowledge $0.0003 each, search $0.0119–0.0228) |
| 3 | ≈$0.03 (plan-quality smoke, 2 cases, $0.025) |
| 4 | $4.35 (eval-round7 ledger) + about $0.45 for eval:pipeline (its own estimate: $0.38 full plus $0.21 for the re-run of 17 and $0.04 for 3 chess re-runs; the blocked calls cost nothing) ≈ $4.80 (ledger: `docs/tangent/round7/eval-spend.json`) |
| 5 | $0.0028 sim (2 live runs; ledger) plus about $0.35 of product calls on student-b over the live attempts |

## Phase 3 notes

- Brief content (3.1): goal line in their terms → approach + honest caveat (shown in the existing note line above the brief card, D31) → round 1 steps (action, why it matters, "Since you said" via the Because line, the if-then line, "You'll have") → What I assumed (includes skipped items, D41) → What happens next (text, D39).
- Step gate (3.2): `checkStep` gains filler, comfort_clash, missing_skill and false_said; `gateSteps` regenerates up to 2× then drops with a note (D34–D37).
- Round size (3.3): 3–6 steps, sized from stated capacity (D38).

**EXTRA** (beyond the spec's letter):
- `lib/ai/plan-quality.ts` passes `prior` to the guard, so the existing quality grader sees learning steps in the same order the gate does.
- A `[plan-brief] gate:` console line when a rewrite or drop happens (for Phase 4 transcripts).
- The unused `guardSteps` helper in `plan-brief-call.ts` was removed (replaced by `gateSteps`).

**EXTRA** (Phase 4, beyond the spec's letter):
- `scripts/eval-round7.ts` plus the `eval:round7` npm script: sim, judge, code checks, swap test, spend ledger (`docs/tangent/round7/eval-spend.json`), and results JSON per label.
- Interview feel is judged with lower as better and stored inverted (5 = not an interview), so the average treats every dimension the same way.
- Scratchpad-only tools that are not committed: `cmp.cjs` (compares labels) and constraint probes.

## Phase 4 loop log

- after-0 (all 10 cases + baseline judge): 2.47 → 3.40. Fixes D49–D55.
- after-1 (6 weakest cases): calc 3.65, wedding 3.50, sat 3.30, 5k 3.20, quiz 3.70, just-plan-it 3.00. Code checks clean, ≈$0.031 per flow.
- loop 2 fixes: D56 (one updated Ready), D57 (no topic pointer), D58 (keepPurpose, 14-day count), D59 (brief `when` = placed slot), D60 (session cap, must-have week slots, hold-to-what-they-said rules), D61 (weekdays + Saturday, talk answers fill the brief). npm test 1242 pass, tsc clean.
- after-2: 3.51 (calc 3.65, wedding 3.50, sat 2.90, 5k 3.70, quiz 4.05, just-plan-it 3.25). Code checks all pass. About $0.031 per flow, $0.044 at most.
- loop 3 fixes: D62 (busy days named before the activity, after-school taken, a length on a day, "a week from Friday", a bare month takes the dated day), D63 ("you mentioned:" fact pointer), D64 (a result-based why, the real session count). npm test 1243 pass, tsc clean.
- after-3: 3.44 (calc 2.90, wedding 3.55, sat 3.10, 5k 3.70, quiz 3.70, just-plan-it 3.70). Honesty was lowest at 2.92: swapped or invented steps, invented weak areas, a dropped promise, a phantom move line.
- loop 4 fixes: D65 (alignSteps, moves only from their words, prompt rules on promises and invented facts, exam weakest-part slot), D66 ("weekends are free"). npm test 1244 pass, tsc clean.
- after-4: 3.48 (calc 3.45, wedding 3.50, sat 3.45, 5k 3.80, quiz 3.65, just-plan-it 3.00). One false "you said" in 5k (a paraphrase). The loops were used up, so no more code changes (D67).
- final (all 12 cases + swap): 3.46. By dimension, before → final: warmth 2.88→3.42, question relevance 2.21→3.13, choice vs open 2.29→3.46, interview feel 4.21→3.42, sufficiency/timing 1.63→3.04, plan specificity 2.67→3.96, comfort fit 2.17→3.38, purpose clarity 2.67→3.88, honesty 2.50→3.50, personalization 1.46→3.46. Wedding hit Ready after 2 questions (the discovery model judged a date plus a role enough).
- (old) `echo y | npm run eval:round7 -- --label after-4 --only 5k-spring,wedding,sat-march,just-plan-it,calc-units,quiz-friday`, compare `after-3 after-4`, then the full 10-case run plus the swap test (label `final`), then the build, eval:pipeline, router fixtures, bugbash AI specs and the commit.
- (old) `echo y | npm run eval:round7 -- --label after-3 --only 5k-spring,wedding,sat-march,just-plan-it,calc-units,quiz-friday`, then compare `after-2 after-3`, loop 4 if needed, then a full 10-case run plus the swap test.

## Phase 5 notes

- Live findings, all in the report: the Home router saves "I have a Calculus BC test" as a to-do; "plan a wedding" goes to the older three-question card, and its brief drops the date and the student's jobs; a typed reply to a talk answer goes to the older slot cards; test answers stay in memory as facts, with near-duplicates; talk replies lean on the stored public-speaking goal.
- Clean-up: 4 sim facts and 1 to-do left from earlier live attempts were removed through the app's forget and delete actions (D71). student-b is back to its 9 facts.

**EXTRA** (Phase 5, beyond the spec's letter):
- `scripts/live-round7.ts`, the live driver (D70, D71). It is not an npm script.

ROUND7: COMPLETE
