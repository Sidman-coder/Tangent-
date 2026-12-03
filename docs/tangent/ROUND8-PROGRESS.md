# Round 8: progress

Read this first after any restart. Branch: `ai/quality-v3`. Choices: `ROUND8-DECISIONS.md`.

## Where it is
- Step 2: all 6 slips are committed (`5f87189`, `ae43753`, `7adf8ce`, plus `e7a0f4f`).
- Step 3: loop 1 reverted except the "you said" word check (R15). Loop 2 reverted (R19, commit `bbe3b4e` has the code).
- Loop 3 kept (R21, commit `3350bc5`). Next: Step 4, live checks, then two held-out runs on final code.
- Step 4: the retry is committed (R22). `scripts/repro-401.mjs` still to run, last.
- Live checks: first run in, two bugs found and fixed (R23). The wedding re-check is good. Stopped for low memory (R25).
- **Spend: $7.18.** Left before the $9 stop: $1.82.
- **Next, only after Sid says to start again:** 1) `npm run build`, then the server with `TANGENT_PERF=1 AI_DAILY_BUDGET_USD=2`; 2) live checks `weekdays,hedged` (`--only`), and remove what the cut-off run left on the test student; 3) two held-out runs, `final-held-1` and `final-held-2`; 4) journeys-ai, kitems, gate, isolation; 5) repro-401; 6) handoff files.

## Spend
| Run | Cost | Total |
|---|---|---|
| Judge test, Sonnet 5.5 | $0.1252 | $0.1252 |
| Judge test, Sonnet 4.6 | $0.1559 | $0.2811 |
| main-held-1 | $0.6093 | $0.8904 |
| main-tune | $1.0100 | $1.9004 |
| main-held-2 | $0.5705 | $2.4709 |
| slips-tune | $0.9684 | $3.4393 |
| slips-held (dropped connection, no scores) | $0.4221 | $3.8614 |
| l1-tune | $0.9882 | $4.8496 |
| l2-tune (dropped, then judged again) | $1.1338 | $5.984 |
| l3-tune | $0.929 | $6.912 |

One full run (tune + held-out) costs about $1.60. Plan: stop at $9, keep $2 for the final proof, so about $4.50 for Steps 2 and 3.

## Baseline on `main`
| Dimension | Held-out 1 | Held-out 2 | Held-out mean | Tune |
|---|---|---|---|---|
| warmth | 3.83 | 3.83 | 3.83 | 3.92 |
| question relevance | 4.17 | 3.67 | 3.92 | 3.58 |
| choice vs open | 4.00 | 3.67 | 3.83 | 3.58 |
| interview feel | 3.83 | 3.50 | 3.67 | 3.50 |
| sufficiency timing | 3.17 | 3.00 | 3.08 | 3.00 |
| plan specificity | 4.33 | 4.17 | 4.25 | 4.50 |
| comfort fit | 4.17 | 3.83 | 4.00 | 4.08 |
| purpose clarity | 4.67 | 4.50 | 4.58 | 4.83 |
| honesty | 4.00 | 4.00 | 4.00 | 4.25 |
| personalization | 4.00 | 3.83 | 3.92 | 3.83 |
| **average** | **4.017** | **3.800** | **3.908** | **3.908** |

**Noise band: 0.217** (the gap between the two held-out runs). A held-out gain counts only above **4.125**.

Hard rules on `main`: one false "you said" line in held-out 1; none in the other two runs. Swap test passes. Product cost per flow: 4.8 to 5.4 cents on average.

## Scores as fixes land (tune set)
| Run | Average | Hard rules |
|---|---|---|
| main-tune | 3.908 | pass |
| slips-tune | 3.883 (same, inside the noise) | 1 false "you said" (calc-units) |
| l1-tune | 3.942 (inside the noise: reverted) | pass, but that check was too easy (R16) |
| l2-tune | 4.083 (bar 4.125: reverted) | pass; 1 re-asked time (context-half) |
| l3-tune | 4.183 (kept) | pass |

## Steps
- [x] Step 1 stable eval
- [x] Step 2 known slips (code in; held-out score still to come)
- [ ] Step 3 loops (up to 4)
- [ ] Step 4 sign-in glitch: retry helper is in the patch; `scripts/repro-401.mjs` is written, not run
- [ ] Prove it
- [ ] Handoff files

ROUND8: HALTED - the PC ran low on memory and the live run was stopped; waiting for Sid to say to start again
