# Round 8: progress

Read this first after any restart. Branch: `ai/quality-v3`. Choices: `ROUND8-DECISIONS.md`.

## Where it is
Step 1 done. Next: Step 2, apply `docs/tangent/round8/wip-slips.patch` (all 6 slips, with tests), then run tune and held-out.

## Spend
| Run | Cost | Total |
|---|---|---|
| Judge test, Sonnet 5.5 | $0.1252 | $0.1252 |
| Judge test, Sonnet 4.6 | $0.1559 | $0.2811 |
| main-held-1 | $0.6093 | $0.8904 |
| main-tune | $1.0100 | $1.9004 |
| main-held-2 | $0.5705 | $2.4709 |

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

## Steps
- [x] Step 1 stable eval
- [ ] Step 2 known slips
- [ ] Step 3 loops (up to 4)
- [ ] Step 4 sign-in glitch: retry helper is in the patch; `scripts/repro-401.mjs` is written, not run
- [ ] Prove it
- [ ] Handoff files
