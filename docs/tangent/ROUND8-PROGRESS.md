# Round 8: progress

Read this first after any restart. Branch: `ai/quality-v3`. Choices: `ROUND8-DECISIONS.md`.

## Status: PAUSED on request (2026-12-03, 09:45). Wait for "continue".

## Where it stopped
- Step 1 is almost done. The three baseline runs go one after another in one background job:
  - `main-held-1`: done, average 4.017.
  - `main-tune`: running, 9 of 12 conversations done at 09:43. Not judged yet.
  - `main-held-2`: not started.
- Until that job ends, do not edit app code or `scripts/eval-round7.ts`: each run loads the code in this folder.
- If the job dies (PC off, session closed), run the missing one again with the same flags. Results are only in `docs/tangent/round8/results/` once a run ends, and only finished runs are in the ledger below.

## Next, after "continue"
1. Check the three runs ended. `python docs/tangent/round8/score.py main-held-1 main-held-2 main-tune` prints every score. Record them here, plus the noise band and the cost of one full run. Don't open held-out transcripts.
2. Step 2: apply `docs/tangent/round8/wip-slips.patch`, one `r8:` commit per slip, with `npx tsc --noEmit` and tests.
3. Then Steps 3 and 4, Prove it, and the handoff files.

## Spend (finished runs only)
| Run | Cost | Total |
|---|---|---|
| Judge test, Sonnet 5.5 | $0.1252 | $0.1252 |
| Judge test, Sonnet 4.6 | $0.1559 | $0.2811 |
| main-held-1 | $0.6093 | $0.8904 |

Not counted yet: `main-tune` (running) and `main-held-2` (waiting). No live checks have been run.

## Baseline scores on `main`: held-out run 1
| Dimension | Score |
|---|---|
| warmth | 3.83 |
| question relevance | 4.17 |
| choice vs open | 4.00 |
| interview feel | 3.83 |
| sufficiency timing | 3.17 |
| plan specificity | 4.33 |
| comfort fit | 4.17 |
| purpose clarity | 4.67 |
| honesty | 4.00 |
| personalization | 4.00 |
| **average** | **4.017** |

One hard rule failed on `main`: a false "you said" line (productive). Product cost: $0.0538 average per flow, $0.0738 at most.

## Steps
- [ ] Step 1 stable eval: harness, cases and clock committed. Baseline part done (above).
- [ ] Step 2 known slips: all 6 written with unit tests in the patch, not in the app code yet. Last test run of that copy: 1,319 of 1,319 pass, tsc clean. No eval has been run on them, so no gain is shown yet.
- [ ] Step 3 loops (up to 4)
- [ ] Step 4 sign-in glitch: retry helper in the patch. Reproduction not run.
- [ ] Prove it: live script has a Round 8 mode (`LIVE_R8=1`), never run.
- [ ] Handoff files
