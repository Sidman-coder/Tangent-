# Round 8: decisions

Every choice made without asking, newest last.

- **R1. Clock.** Every eval runs as if it is Monday, Dec 7 2026, 15:00 UTC. The clock lives in `scripts/eval-clock.mjs`, loaded only by `npm run eval:round8`. The app never imports it.
- **R2. Judge model.** The spec asks for temperature 0. Sonnet 5.5 refuses any temperature, so the judge is Sonnet 4.6, which accepts it. Test: 3 old transcripts (calc-units, wedding, 5k-spring), 3 passes each. Sonnet 4.6 gave the same score on every pass. Sonnet 5.5 moved between passes on 2 of 3, and 2 of its 9 replies couldn't be read. The test cost $0.281. Round 8 scores are not comparable with Round 7's 3.4, because the judge is different.
- **R3. Judge passes.** Held-out: 3 passes, median. Tune: 2 passes, median, to save money. With Sonnet 4.6 the passes agreed in the test, so the third adds little.
- **R4. Split.** Held-out (6): robotics-club, 5k-spring, quiz-friday, essay-9days, chem-behind, productive. Three of these are new. Tune (12): the other 9 old cases plus group-flake, guitar-slow, fundraiser. Both Instagram cases stay in tune so the swap test can run.
- **R5. Spend.** Round 8 has its own ledger, `docs/tangent/round8/eval-spend.json`. Runs are refused past $9.
- **R6. What each eval model sees (read from the script, not tested).** The student model gets the case text. The judge gets the case text, the transcript and the plan. Neither gets app code. The people in the new cases are made up.
- **R7. Held-out peek.** While reading the main-held-1 log I saw two bits of held-out content: one failed check ("productive": a false "You said planners and blockers didn't stick") and the start of one judge note (robotics-club, repeated "Five friends already in"). I have not opened the held-out transcripts. Slips 4 and 5 were already in the spec, so no fix came from this.
- **R8. Stray backspace in `lib/conversation/state.ts`.** Already on `main`: a regex holds three backspace bytes where `\b` belongs, so every "can't wait" plus a detail reads as a change. Fixed in the saved patch, with a test that fails on the old line. Not in the spec: list under EXTRA.
- **R9. Sign-in glitch.** Cause not proven so far, and no reproduction has been run yet. A one-time retry for a 401 on `GET /api/tasks` is ready in the saved patch, with 3 unit tests. No auth code changed. Use it only if the reproduction fails.
- **R10. Paused on request.** Sid asked for a stop at the end of Step 1. The unfinished fixes are saved in `docs/tangent/round8/wip-slips.patch` because the temp folder can be wiped. Delete the patch once the fixes are committed.
- **R11. What counts as the final score.** Set before any fix was scored: the mean of two held-out runs on final code, against the mean of the two baseline runs (3.908). It must beat it by more than the noise band (0.217), so above 4.125.
