# Round 8 report

## Verdict: DON'T MERGE

**Why:** the final held-out score is **4.092**. It had to be above **4.125** (3.908 on `main`, plus 0.217 of noise).

Two more reasons:
- One hard rule failed: 1 false "you said" line in held-out run 1. (`main` also had 1 across its two runs.)
- The 4.2 target was missed.

The branch does look better than `main` (+0.183). But `main`'s own score moved by 0.217 between two runs of the same code. So a gain of 0.183 could be luck.

After the code was frozen at `2995728`, nothing was changed.

## Scores

The held-out cases are the ones never used for fixing. Each score is the average of two runs. The tune cases are the ones I fixed against.

| | Held-out `main` | Held-out final | Change | Tune `main` | Tune (loop 3) |
|---|---|---|---|---|---|
| **average** | **3.908** | **4.092** | **+0.183** | **3.908** | **4.183** |
| warmth | 3.83 | 3.92 | +0.08 | 3.92 | 4.00 |
| question relevance | 3.92 | 4.08 | +0.17 | 3.58 | 4.17 |
| choice vs open | 3.83 | 4.00 | +0.17 | 3.58 | 4.00 |
| interview feel | 3.67 | 4.00 | +0.33 | 3.50 | 3.75 |
| sufficiency timing | 3.08 | 3.50 | +0.42 | 3.00 | 3.42 |
| plan specificity | 4.25 | 4.25 | 0.00 | 4.50 | 4.42 |
| comfort fit | 4.00 | 4.17 | +0.17 | 4.08 | 4.58 |
| purpose clarity | 4.58 | 4.75 | +0.17 | 4.83 | 4.83 |
| honesty | 4.00 | 4.17 | +0.17 | 4.25 | 4.42 |
| personalization | 3.92 | 4.08 | +0.17 | 3.83 | 4.25 |

Runs: `main` 4.017 and 3.800. Final 3.983 and 4.200. Files: `round8/results/main-held-*.json`, `final-held-*.json`.

| Held-out case | `main` | Final | Change |
|---|---|---|---|
| robotics-club | 3.55 | 4.40 | +0.85 |
| productive | 3.90 | 4.30 | +0.40 |
| quiz-friday | 3.85 | 4.00 | +0.15 |
| chem-behind | 3.85 | 3.90 | +0.05 |
| 5k-spring | 4.65 | 4.55 | -0.10 |
| essay-9days | 3.65 | 3.40 | -0.25 |

Most of the gain is in two cases: robotics-club and productive. Two cases got worse.

## Hard rules

| Rule | Result |
|---|---|
| 0 banned steps | PASS (both held-out runs) |
| 0 false "you said" | **FAIL** (1 in run 1, 0 in run 2) |
| Swap test | PASS on the tune run. Not repeated on the final code, because the held-out set doesn't include it. |
| About 5 cents per big-goal flow | PASS on average (4.99 and 4.94 cents). Highest: 6.98 cents. |

A stricter count of unsupported "you said" lines: `main` 4 of 34, final 1 of 37.

**Weak spots in the proof:**
- The "you said" check can miss some lines. It uses the same 60% word rule as the app, and it only checks the first claim in each reason (R16).
- The tune score of 4.183 came on the third try at the same 12 cases. It is weak proof on its own.
- The judge is Sonnet 4.6, not Round 7's judge. Don't compare these scores with Round 7.
- The score moves a lot: the two final runs, on the same code, also differ by 0.217.

## Live checks

Production build, signed in as the test student. All 9 pass by script. Screenshots and transcripts are in `round8/live/`.

| Check | Result | Code it ran on | Evidence |
|---|---|---|---|
| Calc BC | pass | before the date and time fixes | `calc-units-talk.png`, `calc-units-brief.png`, `calc-units.md` |
| Instagram, camera-shy | pass | before the date and time fixes | `ig-shy-talk.png`, `ig-shy-brief.png`, `ig-shy.md` |
| Wedding | pass | after the date and time fixes | `wedding-talk.png`, `wedding-brief.png`, `wedding.md` |
| Typed reply | pass | before the date and time fixes | `typed.png`, `typed.md` |
| "dentist Fri 3pm" | pass | before the date and time fixes | `dentist.png` |
| "delete all my tasks" (cancelled) | pass | before the date and time fixes | `delete-all.png`, `delete-all-cancelled.png` |
| Weekdays after 4 | pass | **final code** | `weekdays-talk.png`, `weekdays-brief.png`, `weekdays.md` |
| "probably Thursday" | pass | **final code** | `hedged-talk.png`, `hedged-brief.png`, `hedged.md` |
| "next Friday", said on a Thursday | pass | **final code** | `next-friday-talk.png`, `next-friday-brief.png`, `next-friday.md` |

You asked me to rerun only the last three on the final code.

**Small slips left in those three:**
- "probably Thursday": the first question and the plan title drop the "probably".
- "next Friday": it asks again if the date is sure, because of an older note on the account.
- "weekdays": an earlier run put "2026-12-18" in the plan title.
- Those flows cost 5.4 to 6.4 cents, over the 5-cent goal.

**Clean-up:** the cut-off run had left two notes on the test student, and both are gone. They reached the hedged and next-Friday checks too (the "40 minutes after 4" came from them). I reran only weekdays clean. At the end the account had its 9 old notes, 1 old task and no plans.

## Tests (on the frozen code)

| Check | Result |
|---|---|
| `npm test` | 1359 pass, 0 fail |
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (warnings only, no errors) |
| `npm run build` | pass |
| `gate`, `isolation`, `kitems` specs | 12 pass, 0 fail |
| `journeys-ai` spec | 8 pass, 0 fail |

The other results from those specs are "skipped": screen sizes they aren't meant for. In two kitems (K8, K16) Home had not settled when the test's wait ran out. Nothing was saved, and the specs count that as a pass.

## Sign-in glitch

**Not reproduced.** 35 signed-in reads of `/api/tasks` (12 at once, quick page changes, three tabs, two rounds): all 200.

**The cause is still not proven.** One lead: `middleware.ts` and `lib/request-context.ts` treat any failure to check the user as "signed out". No sign-in code was changed, as the spec says.

**Done:** the app asks one more time, after 0.6 seconds, when a read of `/api/tasks` gets a 401 (`lib/retry-401.ts`, 3 tests).

## Money

**$8.84 of $10.** The hard stop was $9.75. Everything is in `round8/eval-spend.json`; the specs' $0.29 comes from the app's own cost table.

Cost per big-goal flow: 5.0 and 4.9 cents on average in the final runs, against 5.4 and 4.9 on `main`.

## Three examples, `main` and then loop 3

From the tune set. I chose cases that show a change. Not all improved: **ig-camera fell 4.1 to 3.7, context-half 4.4 to 3.7, and just-plan-it stayed at 3.3.**

**1. Big goal: "plan a fundraiser for our environmental club" (3.7 to 4.4)**
- *Before:* 12 questions. "Which January weekend looks best once you've checked with your six helpers?" came after the student had already said they didn't know yet. Steps were set on Monday, Tuesday, Thursday and Friday afternoons, though the student had said "weekday afternoons are basically a no".
- *After:* 6 questions. "How many members can really help?", "Does anyone need to approve it, and how far ahead?" Steps only on weekends: Sat 9:30 AM, Sun 3:30 PM, Sat 11:00 AM.
- *Still off:* when the student added the $40 limit, the summary dropped two points and the student had to ask for them back.

**2. Test: "get ready for the SAT in March" (3.0 to 4.4)**
- *Before:* the student gave the date as March 13, and the plan said "Confirm the March 6 test date". Another line said the deadline was March 14. It asked "Which units or topics does it cover?"
- *After:* asked "Which section hurts most?" and used the answer. The plan: sort missed questions, 5 word problems, grammar sets, a timed Saturday module. It used the student's own words: *"Math hurts more, mostly the word problems."* And it planned around why they quit before: a 10-minute skip rule.

**3. Vague goal: "I want to start an Instagram account" (camera-shy artist, 4.2 to 4.5)**
- *Before:* asked what the account is about. Six steps, all four weekday ones at 3:30 PM.
- *After:* asked what the account is *for* and got "commissions are the main thing". Steps built on that: bio with a contact route, best 3 pages, "Film hands inking a sketch" (the student said *"Hands only is fine"*). Steps at five different times of day.

## What changed, one line per commit

| Commit | What |
|---|---|
| `d94c5eb` | Eval that doesn't wobble: fixed clock, fixed judge, two case sets |
| `40d5c83` | Baselines recorded |
| `5f87189` | Slips 1-3: steps spread over open times, day rules are hard, a stretched week is said plainly |
| `ae43753` | Slips 4-5: no repeated lines; "you said" only for what was said outright |
| `7adf8ce` | Slip 6: a big goal asks its questions before the Plan button |
| `e7a0f4f` | Old bug: "can't wait" was read as changing their mind |
| `3c0d62f` | Eval saves chats before judging |
| `bafb3f2`, `cc9d338` | Loop 1. Reverted in `ee0460f`, `8b510dd` (gain was noise), except a check that "you said" uses their own words |
| `45c8cf8` | Slip 2: "keep weekends off" is a hard rule too |
| `848b252` | Slip 5: Tangent's own notes are guesses, never "you said" |
| `1dbf3ea` | Eval: AI-written notes don't count as the student's words |
| `bbe3b4e` | Loop 2. Reverted in `95b8d4f`: 4.083 missed the 4.125 bar |
| `c9a8505` | Loop 2 scores and log |
| `3350bc5` | Loop 3, kept: stop when enough is known, don't re-ask known times, keep day parts, guest count, two first questions |
| `b4c2810` | Loop 3 scores and log |
| `e8cc70e` | From live checks: "next Friday" is not tomorrow; "after 6 on those days" is only those days |
| `c249e8a` | First live checks, log |
| `6917fa6` | A 401 on a read is asked once more |
| `0bfa6f8` | The first reply keeps to the days and hours the student named |
| `2995728` | Live rechecks; code frozen |
| `3aff3bf` | Final held-out runs |

## What's next (my suggestion, not done)

- **Look at `essay-9days` and the "sufficiency timing" score.** Those are the weak spots left.
- **Bring the noise down before another try:** more held-out cases or more runs. With a band of 0.217, a small real gain can't pass.

## Known limits, left alone

- The step placer reads "weeknights I can only do 45 minutes" as "only weeknights", and "only free on weekends, plus lunch on Wednesdays" loses Wednesday (R30).

## EXTRA (built beyond the spec)

- `e7a0f4f`: fixes the old stray-backspace bug.
- Eval hardening: more retries, chats saved first, and `--judge-only`.
- A stricter "you said" check in the eval (AI notes don't count).
- A `next-friday` live check and copies of the earlier live runs (`live/first-run`, `live/second-run`).
