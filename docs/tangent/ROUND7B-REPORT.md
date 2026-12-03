# Round 7b report

## Verdict: DON'T SHIP (by the spec's own rule)

**Why:** the judge score is below the minimum. It needed 3.6 and got 3.42, and 5 of 12 cases scored lower than in Round 7.

**What works:** the new conversation works from Home. All 6 live checks and the build pass. The tests pass too, but 2 of the 8 AI journeys needed a second run (see Tests).

**What the score means:** the three full runs were within 0.11 of Round 7, and the judge swings by about 0.4. So the score doesn't show plans got better or worse overall.

**Your choice:**

- **Follow the rule:** don't merge yet.
- **Merge anyway:** you get the new conversation, with full-run scores about the same as Round 7. Use `MERGE-AND-BETA.md`.

## What changed

| Commit | Change |
|---|---|
| `cda703d` | Goals, undated tests and typed replies go into one conversation |
| `909d2bc` | Big goals get enough questions; plans keep what the student said |
| `0015d6d` | Written steps lose made-up counts too |
| `f92f0e3` | Near-duplicate facts merge when saved; talk uses only facts that fit |
| `5266a8a` | Each step's "why" must be real and match its step and day |
| `7cb4a7d` | Three judge loops; Tangent's own replies no longer count as busy days |

A last commit adds the live proof, the typed-reply check and these two files.

## Judge score

| Run | Cases | Average |
|---|---|---|
| Round 7 | 12 | 3.46 |
| r7b-1 | 12 | 3.48 |
| r7b-2 | 12 | 3.57 |
| **r7b-3 (the score that counts)** | 12 | **3.42** |
| r7b-4 (final code) | the 5 weak ones | 3.31 (r7b-3: 3.26, Round 7: 3.72) |

| Minimum to ship | Result |
|---|---|
| Average 3.6 or more | **FAIL**: 3.42 |
| No case worse than Round 7 | **FAIL**: ig-shy, 5k-spring, quiz-friday, just-plan-it and context-half are worse |
| Swap test | Pass (r7b-3) |
| 0 banned steps | Pass (r7b-3) |
| 0 false "said" lines | Pass in r7b-3. **One fail in r7b-4**: "Since you said Thursday gets more time" (the student said "Probably more on Thursday") |

Know this about the numbers:

- r7b-1 and r7b-2 ran on a Thursday. Round 7 ran on a Monday, so "quiz on Friday" was a different problem.
- r7b-3 and r7b-4 set the test clock back 3 days to match Round 7. This was for scoring only and isn't in the app.
- r7b-3 ran as two halves of 6 cases.
- The final code was scored on 5 cases only, to stay inside the money cap. The busy-day fix came after that and was never scored.

## Live checks

Production build, real Home screen, signed in as student-b. Files are in `docs/tangent/round7/live-7b/`. Everything the checks made was removed.

| Check | Result | Proof |
|---|---|---|
| "I have a Calculus BC test" starts a talk, no to-do saved | Pass | `calc-units-talk.png`, `calc-units.md` |
| Wedding: 6+ questions, plan keeps date, role and jobs | Pass (9 questions) | `wedding-brief.png`, `wedding.md` |
| Instagram, camera-shy: no face in the plan | Pass | `ig-shy-brief.png`, `ig-shy.md` |
| Typed replies stay in the conversation | Pass, 0 to-dos saved | `typed.png`, `typed.md` |
| "dentist Fri 3pm" saves at once | Pass, 1.0 s | `dentist.png` |
| "delete all my tasks" asks first; cancelled | Pass, nothing deleted | `delete-all.png`, `delete-all-cancelled.png` |

Small slips seen:

- The calculus and wedding talks start with an answer and a "Plan this into my calendar" button; the questions come next.
- Wedding: the "Outdoor, under an hour, $15k" line came up three times.
- Wedding: "about one week" ran to Dec 19, because the student is only free on weekends.
- Wedding: every step is at 7 PM, a time the student never chose.
- Instagram: one filming step landed on a Saturday, but the student offered 20 minutes on weekdays.

## Tests

| Test | Result |
|---|---|
| `gate.spec.ts` + `isolation.spec.ts` | 7 passed |
| `kitems.spec.ts` | 5 passed |
| `journeys-ai.spec.ts` | **First run 6 passed, 2 failed. Second run 8 passed**, same code |
| `npm test` | 1301 passed, 0 failed |
| `npx tsc --noEmit`, lint, build | Pass (lint has a few old warnings) |

**About the 2 failures:** the plans themselves worked. One background call (`GET /api/tasks`) answered 401 "not signed in" for a moment, then worked again with the same login.

- It looks like the login check briefly failed (it answered in about 22 ms). **The cause isn't proven.** It didn't come back in 56 checks, 4 seconds apart, or in the re-run.
- Round 7b didn't change the login code, so I left it alone (safer).
- The risk: a page loaded at that exact moment could send a signed-in student to sign-in. Reloading should fix it. **Watch for it in the beta.**

## AI spend

About **$4.20** of $5; the $4.50 stop was never reached. That is $3.44 in the scoring ledger, plus about $0.76 of live and browser test calls worked out from the server log.

The second journeys run and the K-item run used a local server with student-b's daily limit raised from $0.50 to $2. The live site's limit is unchanged.

## EXTRA

- The typed-reply check in `scripts/live-round7.ts` (test script only).
