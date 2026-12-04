# Round 8: progress

Read this first after any restart. Branch: `ai/quality-v3`. Choices: `ROUND8-DECISIONS.md`.

## Where it is
- Done. Verdict: **DON'T MERGE**. Final held-out 3.983 and 4.200, mean 4.092; the bar was above 4.125. One false "you said" line in run 1.
- Code frozen at `2995728`. Nothing pushed. Branch left as it is.
- Read `ROUND8-REPORT.md`, then `NEEDS-SID.md`. `MERGE-ROUND8.md` is only for merging anyway.
- **Spend: $8.84** (hard stop was $9.75). Server stopped. Test student clean.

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
| live checks, first run and reruns | $0.4975 | $7.4095 |
| final-held-1 | $0.5698 | $7.9793 |
| final-held-2 | $0.5751 | $8.5544 |
| gate, isolation, kitems, journeys-ai | $0.2872 | $8.8416 |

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

**Final held-out: 3.983 and 4.200, mean 4.092. Bar: above 4.125. Missed.**

## Steps
- [x] Step 1 stable eval
- [x] Step 2 known slips
- [x] Step 3 loops (3 run: 1 and 2 reverted, 3 kept)
- [x] Step 4 sign-in glitch: not reproduced (35 reads, all 200), cause not proven, one retry added, no sign-in code changed
- [x] Prove it: 9 live checks pass, all specs pass, `npm test` 1359 pass, tsc, lint and build pass; held-out bar missed
- [x] Handoff files

ROUND8: COMPLETE
