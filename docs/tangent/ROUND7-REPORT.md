# Round 7 report: the AI conversation

Branch `ai/conversation-v2`, not pushed. Spec: `D:\TANGENT showcase\Round 7\tangent-round7-ai-conversation.md`. Decisions: [ROUND7-DECISIONS.md](ROUND7-DECISIONS.md). Progress: [ROUND7-PROGRESS.md](ROUND7-PROGRESS.md).

## In short

- Tangent now talks first, then asks a few questions with tap-able choices, says when it has enough ("I think I have what I need. Here's what I'll build…"), and builds a plan brief from what the student said.
- The judge's average went from **2.47 to 3.46** over 12 cases. The bar was **4.2, and it was not met** after the 4 allowed fix loops (D67).
- The swap test passes. The same goal ("start an Instagram") gives a camera-shy student a hands-only plan and an outgoing student an on-camera plan.
- A big-goal flow costs **$0.034 on average and $0.047 at most** in the evals, and $0.029–0.034 in the final live run. Both are under the 10¢ limit.
- In the live runs through the real Home screen, two of the three goals didn't reach the new conversation on the first try (see [Live findings](#live-findings)). The evals call the pipeline directly, so they skip the Home router.

## Judge scores, before → after

A Haiku sim student talked to the real pipeline, and a Sonnet judge scored each conversation from 1 to 5 on 10 dimensions. "Before" is the pre-Round-7 code on the same cases, judged the same way. Interview feel is judged with lower as better and stored inverted, so 5 always means good.

| Dimension | Before | After | Change |
|---|---|---|---|
| Warmth | 2.88 | 3.42 | +0.54 |
| Question relevance | 2.21 | 3.13 | +0.92 |
| Choices vs open questions | 2.29 | 3.46 | +1.17 |
| Not an interview | 4.21 | 3.42 | −0.79 |
| Sufficiency and timing | 1.63 | 3.04 | +1.41 |
| Plan specificity | 2.67 | 3.96 | +1.29 |
| Comfort fit | 2.17 | 3.38 | +1.21 |
| Purpose clarity | 2.67 | 3.88 | +1.21 |
| Honesty | 2.50 | 3.50 | +1.00 |
| Personalization | 1.46 | 3.46 | +2.00 |
| **Average** | **2.47** | **3.46** | **+0.99** |

"Not an interview" went down because the old flow asked nothing; the new one asks questions. No dimension reached 4.2.

Per case (average before → after, the lowest dimension after, and how many questions were asked after; before, every case asked 0):

| Case | Before | After | Lowest | Questions |
|---|---|---|---|---|
| calc-units | 2.15 | 3.80 | 3 | 5 |
| calc-unsure | 2.50 | 3.00 | 2.5 | 2 |
| ig-camera | 2.30 | 3.75 | 3 | 4 |
| ig-shy | 2.05 | 4.05 | 4 | 5 |
| wedding | 2.30 | 3.40 | 2 | 2 (spec: 6 or more; FAIL) |
| robotics-club | 2.60 | 2.85 | 2 | 9 |
| sat-march | 2.70 | 3.10 | 2 | 6 |
| first-robot | 2.05 | 3.05 | 2 | 7 |
| 5k-spring | 2.75 | 4.00 | 3 | 4 |
| quiz-friday | 2.10 | 3.75 | 3 | 2 (spec: 2 or fewer; PASS) |
| just-plan-it | 3.00 | 3.20 | 2 | 0 |
| context-half | 3.10 | 3.60 | 3 | 1 |

Code checks in the final run: 0 banned steps, 0 false "you said" lines. Swap test: PASS (correct, clearly different, 0 shy clashes, step overlap 0.31). Results: `docs/tangent/round7/results/`. Transcripts: `docs/tangent/round7/transcripts/`.

## Cost

| | Average | Max | Source |
|---|---|---|---|
| Discovery (the questions), per conversation | $0.0033 | $0.0077 | final eval run, 12 cases |
| Plan (brief, outline, details, gate fixes), per plan | $0.0302 | n/a | final eval run |
| Whole big-goal flow | $0.0335 | $0.0470 | final eval run (before Round 7: $0.0164 average) |
| Web lookup, per search | $0.0119–0.0228 | | Phase 2 live reading of `ai_usage` (D26, D55) |

- Web search is capped at 2 per brief and skipped once the day's spend reaches $0.30, which keeps the free tier inside $0.50/day (D26). The eval account and student-b were both past that line, so the evals and the live runs never searched; the server log shows `[domain-brief] search skipped: spend line` on every live Calc and Instagram run. The wedding took the older card path, which has no domain brief.
- Live (production build, server `[perf]` lines):

| Case | Ended at | Questions | Seconds | Talk + questions | Plan | Total |
|---|---|---|---|---|---|---|
| calc-units | plan brief | 4 | 54 | $0.0038 | $0.0306 | $0.0344 |
| ig-shy | plan brief | 5 | 52 | $0.0037 | $0.0296 | $0.0333 |
| wedding | plan brief | 3 | 26 | $0.0054 | $0.0231 | $0.0285 |

The sim student cost $0.0013 for all three. Raw numbers: `docs/tangent/round7/live/live.json`.

- Eval and sim spend for the whole round: about $4.90 of the $8 cap. That is the ledger ($4.35, `docs/tangent/round7/eval-spend.json`), plus about $0.45 for eval:pipeline and $0.10 for the Phase 2–3 smoke runs. The live attempts' product calls on student-b added about $0.35 more.

## Three live conversations

These ran on the production build, through the real Home chat, signed in as the student-b test account. The student's lines come from the Haiku sim, playing each case's persona. Tangent's lines are copied from the page. Each plan brief was captured, then discarded, and each case's tasks, plans and facts were removed afterwards. Run: `node --env-file-if-exists=.env.local scripts/live-round7.ts` (D70, D71).

### Calc BC test (`calc-units`)

Screenshots: `round7/live/calc-units-brief.png`, `round7/live/calc-units-saved.png`, `round7/live/calc-units-talk.png`.

#### Conversation

**Student:** I have a Calculus BC test

**Tangent:** (saved it as a to-do) Added Calculus BC test to today for now. When is it? Open it and tell me the date, and I'll move it and plan study time before it. Undo On your calendar · Mon, Nov 30

**Student:** can you help me plan for it? i have a calculus bc test

**Tangent:** Yes, let's do it. The test is today at 3:30, so this is a same-day situation and the time you've got is short. Tonight's a good window to use while things are quiet.
> Right now (before the test)
> Skim your notes, but don't reread them. You said rereading doesn't stick, so spend 10 minutes on the formulas and the two or three problem types your teacher drilled most, not the whole chapter.
> Do 3 quick problems, one per unit you feel shakiest on. Working them is what locks it in for you.
> Get to bed. You're a night worker, but a rested brain beats three more hours of cramming on a test this close.
> After the test
> Once it's done, write down exactly which units and problem types felt rough. That list becomes the start of your prep for the next test, and it's the thing that'll keep you from losing it.
> Honest caveat: I don't know which units are on this test or how your teacher grades, so I'm guessing at the "shakiest" part. Tell me which chapters it covers and where you got stuck, and I can make the 10 minutes sharper.
> Want me to turn this into a plan? I'll ask a few quick things first so it fits you.

**Student:** (clicked Plan this into my calendar)

**Tangent:** Calc BC test, and you've got a real deadline on the calendar, which is exactly what helps you lock in. I'll ask you a few things so I can plan this around you.
> Is the test actually on the 30th at 3:30, or is that a placeholder you should check with your teacher? (Yes, that's the real date / No, I need to check with my teacher, or something else)

**Student:** wait, it's not today. it's a week from this friday. so yeah, that's the real date, but tangent had it as today lol

**Tangent:** Good catch, that changes the runway.
> Which units does the test cover, roughly? (Limits and derivatives / Integrals and the Fundamental Theorem / Differential equations and slope fields / Parametric, polar and vector / Series and convergence, or something else)
> Which of those feels shakiest right now? (Limits and derivatives / Integrals / Differential equations / Parametric and polar / Series, or something else)

**Student:** Series and convergence for sure, and polar and parametric too. Polar area is fine though.

**Tangent:** Good, series and polar/parametric are the shaky parts, and that's useful.
> How much time can you give it on a typical school night, and which days are already packed?

**Student:** about 40 minutes on weeknights after dinner. weekends are totally free.

**Tangent:** Good, so you've got about 40 minutes a weeknight and weekends wide open.
> I think I have what I need. Here's what I'll build for you:
> Week one: short daily problem sets on series and convergence, since that's the biggest gap.
> Polar and parametric get a shorter pass, with a timed mini-quiz at the end of the week.
> Weekends are for one longer timed practice block and reviewing what you missed.
> Anything else I should know?

**Student:** nope, looks good. thanks

**Tangent:** (test clean-up: 1 new task(s), 1 new fact(s) removed)

#### Plan brief (as shown, then discarded)

```
Calc BC test a week from this Friday (Dec 11): series and convergence, polar and parametric solid
Round 1: what you'll get this week

Solve 6 convergence test problems

Monday at 7:00 PM: solve 6 convergence test problems.

Mon, Nov 30 · 7:00 PM

Why Series is your shakiest unit, and you said working problems is what sticks, so we start with the tests themselves.

Because you said you learn best by working problems, and rereading notes doesn't stick for you

You'll have 6 solved problems and a list of which tests tripped you up

Redo missed series problems and add 4

Tuesday at 7:00 PM: redo missed series problems and add 4.

Tue, Dec 1 · 7:00 PM

Why Tuesday is free, so you can fix yesterday's misses while they're fresh and see which tests you still mix up.

Because Tue, Dec 1 is free on your calendar

You'll have corrected misses plus 4 new series problems

Solve 5 Taylor and Maclaurin problems

Wednesday at 7:00 PM: solve 5 Taylor and Maclaurin problems.

Wed, Dec 2 · 7:00 PM

Why This step gets you 5 solved Taylor problems and a short formula sheet.

You'll have 5 solved Taylor problems and a short formula sheet

Solve 6 polar and parametric problems

Friday at 7:00 PM: solve 6 polar and parametric problems.

Fri, Dec 4 · 7:00 PM

Why Polar and parametric are your second weak spot, and since polar area is already fine, this focuses on parametric and polar derivatives.

Because you said “Polar area is fine though”

You'll have 6 solved problems and a clear list of parametric gaps

Take a 30-minute polar parametric quiz

Monday at 7:00 PM: take a 30-minute polar parametric quiz.

Mon, Dec 7 · 7:00 PM

Why The quiz is a real deadline, and you said you lock in when there's one, so this checks the shorter pass before the test.

You'll have a scored mini-quiz with misses marked

Redo quiz misses and review series

Tuesday at 7:00 PM: redo quiz misses and review series.

Tue, Dec 8 · 7:00 PM

Why With the test days away, you fix what the quiz showed and give series one last scored pass.

Because Tue, Dec 8 is free on your calendar

You'll have a fixed-misses list and one last series review

Why this plan

Nothing is on your calendar until you confirm. I'll check in as each step comes up; when round 1 is done, round 2 is built from what worked.

Confirm
Edit
Discard
Reply to Tangent
```

### Instagram, camera-shy (`ig-shy`)

Screenshots: `round7/live/ig-shy-brief.png`, `round7/live/ig-shy-talk.png`.

#### Conversation

**Student:** I want to start an Instagram account

**Tangent:** An Instagram account is a good fit for someone who wants to get better at public speaking. Short videos force you to say things clearly in under a minute, and that's most of the skill.
> Honest caveat: I don't know what you want the account to be about yet, and that changes almost everything. A study-tips account, a sports account and a commentary account all start differently.
> The part I'd settle first is the format. Talking to a camera is the hard bit, so pick the lowest-pressure version you can keep doing. Voiceovers on screen recordings, or hands-only shots of you working, grow plenty of accounts. You don't have to show your face on day one.
> One thing from what you've said: you forget things that aren't written down, and you work best with a deadline. So a posting schedule with a real date will do more for you than any amount of good intentions. Once you know the topic, I can help you pick a posting rhythm and a first batch of ideas.
> Want me to turn this into a plan? I'll ask a few quick things first so it fits you.

**Student:** (clicked Plan this into my calendar)

**Tangent:** An Instagram account is a good thing to start, and the best ones usually begin with one clear idea of who it's for. I'll ask you a few things so I can plan this around you.
> What's the account going to be about?

**Student:** my sketchbook art, mostly ink and watercolor

**Tangent:** Ink and watercolor sketchbook work gives you a clear visual style to build around.
> Where's the account right now? Is it brand new, or do you already have some posts or followers? (Brand new, nothing posted yet / A few posts, very few followers / Some posts and a small following already)

**Student:** Brand new, nothing posted yet.

**Tangent:** Brand new, so we start from scratch and build the habit.
> How many hours a week could you realistically put into making and posting? (1 to 2 hours / 3 to 5 hours / 6 or more hours)

**Student:** About 20 minutes a day on weekdays, so maybe 1 to 2 hours a week.

**Tangent:** Twenty minutes a day on weekdays is a workable rhythm for ink and watercolor posts.
> How do you feel about being on camera, or would you rather just show the art? (Happy to show my face / Hands and voice only / Art only, no face / Not sure yet)

**Student:** Art only, no face please. Showing my hands while I draw is fine though.

**Tangent:** Art only, hands okay. That's a clean setup.
> I think I have what I need. Here's what I'll build for you:
> Week one: set up a simple profile with a clear art-only bio, and film a few short process clips of your hands inking and painting.
> Keep the rhythm to about three short posts a week that fit your 20-minute weekday slots.
> We'll pick a posting day and a simple content mix once we know your main goal.
> Anything else I should know?

**Student:** Nope, looks good. Thanks.

**Tangent:** (test clean-up: 0 new task(s), 2 new fact(s) removed)

#### Plan brief (as shown, then discarded)

```
Start an Instagram for your ink and watercolor sketchbook art, art only, no face
Round 1: what you'll get this week

Set up art-only Instagram profile

Monday at 3:30 PM: set up art-only Instagram profile.

Mon, Nov 30 · 3:30 PM

Why A clear handle, bio and photo come first so the first post lands on a real account; this is the profile step you asked for in week one.

You'll have a live profile with an art-only bio

Pick three sketchbook pages to post

Tuesday at 3:30 PM: pick three sketchbook pages to post.

Tue, Dec 1 · 3:30 PM

Why You're brand new with nothing posted, so choosing your best ink and watercolor pages now gives the first posts a focused, consistent look.

Because you said “my sketchbook art, mostly ink and watercolor”

You'll have three chosen pages photographed in good light

Film two hands-only inking clips

Wednesday at 3:30 PM: film two hands-only inking clips.

Wed, Dec 2 · 3:30 PM

Why You said hands while you draw is fine, so process clips give you face-free video that shows the art being made.

Because you said “Showing my hands while I draw is fine”

You'll have two short raw clips of hands inking

Film watercolor wash clip

Friday at 3:30 PM: film watercolor wash clip.

Fri, Dec 4 · 3:30 PM

Why Painting is the other half of your sketchbook style, so a hands-only watercolor clip rounds out the mix before you start posting.

Because you said “ink and watercolor”

You'll have 1 short clip of hands painting a wash

Write three captions for posts

Saturday at 9:30 AM: write three captions for posts.

Sat, Dec 5 · 9:30 AM

Why Captions are quick to draft in one sitting, and posting your first piece early matters since you want to get the account moving.

Because you said “I want to start an Instagram account”

You'll have three written captions ready to post

Post first piece and review

Sunday at 9:30 AM: post first piece and review.

Sun, Dec 6 · 9:30 AM

Why Writing the posts down with days attached helps, since you do best with written tasks and deadlines and tend to forget otherwise.

Because you said you do best when tasks are written down and have a deadline

You'll have your first post live on the account

Why this plan

Nothing is on your calendar until you confirm. I'll check in as each step comes up; when round 1 is done, round 2 is built from what worked.

Confirm
Edit
Discard
Reply to Tangent
```

### Wedding (`wedding`)

Screenshots: `round7/live/wedding-brief.png`.

#### Conversation

**Student:** I want to plan a wedding

**Tangent:** (question card)
> 1. Whose wedding is this, and what's your role? (options: My own someday / A family member's / A friend's / School project)
> 2. Is there a date you're working toward? (options: Under 3 months / Within a year / No date yet / Just exploring)
> 3. What do you actually want out of this? (options: Full real plan / Practice for fun / Help someone else plan)

**Student:** 1. A family member's. It's my older sister Maya's, and I'm her maid of honor.
> 2. Within a year. It's Saturday June 13 next year.
> 3. Help someone else plan. I'm doing the venue, the bridal shower, and the day-of schedule.

**Tangent:** (test clean-up: 0 new task(s), 0 new fact(s) removed)

#### Plan brief (as shown, then discarded)

```
Help plan a family member's wedding, happening within the next year
Round 1: what you'll get this week

Write 8 questions for couple

Monday at 3:30 PM: write 8 questions for couple.

Mon, Nov 30 · 3:30 PM

Why You said this is a family member's wedding and you're helping, so their answers have to come first, before any plan is made.

Because you said “Help someone else plan”

You'll have a written list of 8 questions to ask them

Ask couple your 8 questions

Wednesday at 3:30 PM: ask couple your 8 questions.

Wed, Dec 2 · 3:30 PM

Why Budget, guest count and date range decide every later choice, and you don't know any of them yet.

You'll have their notes on budget, guests, date range and must-haves

Sketch month-by-month wedding timeline

Thursday at 3:30 PM: sketch month-by-month wedding timeline.

Thu, Dec 3 · 3:30 PM

Why You said it's within a year. Working backward from that window shows what has to happen first and when.

Because you said “Within a year”

You'll have a one-page timeline from now to the wedding

Build the shared wedding checklist

Saturday at 9:30 AM: build the shared wedding checklist.

Sat, Dec 5 · 9:30 AM

Why You tend to forget things that aren't written down, so one checklist with owners and deadlines keeps the whole family on track.

You'll have a checklist with owners and deadlines for the wedding

Compare the six venues side by side

Sunday at 9:30 AM: compare the six venues side by side.

Sun, Dec 6 · 9:30 AM

Why The venue sets the date and the guest limit, so it's the first big booking.

Because Sat, Dec 5 is free on your calendar

You'll have a filled comparison table of six venues

Why this plan

Nothing is on your calendar until you confirm. I'll check in as each step comes up; when round 1 is done, round 2 is built from what worked.

Confirm
Edit
Discard
Reply to Tangent
```

## What changed, per commit

| Commit | What changed |
|---|---|
| `2ebaa38` r7: phase 0 | Mapped today's AI conversation and wrote the round plan (`ROUND7-PLAN.md`). No code. |
| `5b8357f` r7: phase 1 | Talk → Discovery → Ready state machine (`lib/conversation/state.ts`). Domains and question rules in `config/discovery.json`. A Haiku discovery turn that asks one question at a time with choices, judges when it has enough, and always offers Skip and Stop. A question gate in `compose`, the voice guide, a wider memory gate (K11), and bugbash drivers that skip discovery. 22 files. |
| `e258906` r7: phase 2 | A short knowledge brief per topic. The planning brief can check the web: topic only, never the student's details, at most 2 searches, skipped past $0.30/day. Cached per topic. Search priced into `estimateCostUsd`. 16 files. |
| `7a9b515` r7: phase 3 | Plan brief content: the goal in their words, the approach plus an honest caveat, round 1 steps with why, "Because you said" quotes checked against the student's own words, "You'll have", and what was assumed. A step gate (filler, comfort clash, missing skill, false "said") that rewrites up to twice, then drops. Round 1 is 3–6 steps sized to the time they said they have. 17 files. |
| `20f527a` r7: phase 4 | The eval harness (sim student, judge, code checks, swap test, spend ledger) and 12 cases. Four fix loops (D49–D69): busy days and stated days and hours read in code, `fitDays`, one updated Ready summary, keeping the purpose, the placed slot as the brief's "when", session caps, `alignSteps`, no invented weak areas or promises, "weekends are free". |
| r7: phase 5 | Live runs through the real chat UI (`scripts/live-round7.ts`), this report. No product code changed. |

## Live findings

What the live runs showed that the evals couldn't, because the evals call the pipeline directly:

1. **The Home router saves "I have a Calculus BC test" as a quick to-do**, in every live attempt. In the final run it guessed "today" ("Added Calculus BC test to today for now"). The student only reached the conversation by asking again ("can you help me plan for it?"). The talk reply then took the guessed date as real and gave same-day cramming advice ("The test is today at 3:30") until the student corrected it in discovery. After that the brief used the right date (Dec 11). Not fixed: this round left routing alone, and the router fixtures still pass.
2. **"I want to plan a wedding" goes to the older three-question card**, not Round 7 discovery. It asked whose wedding, when, and what they want, all at once, then went straight to a plan. The brief dropped most of what the student said. "Saturday June 13" became "within a year". Being maid of honor in charge of the venue, the bridal shower and the day-of schedule became "ask the couple 8 questions", and the shower and schedule never appear. "Compare the six venues" invents a list the student never mentioned.
3. **A typed reply to a talk answer goes to the older slot cards** ("Tangent's question" with Type answer, Skip and Stop and plan), not to discovery. This happened in live attempt 2, when the sim typed an answer instead of tapping "Plan this into my calendar".
4. **Test conversations stay in memory.** The widened memory gate saves the student's answers as facts, which is by design. In the final run that was 1 fact from Calc and 2 from Instagram. But it saved the same "40 minutes on weeknights after dinner" fact twice in slightly different words, so nothing catches near-duplicates. In earlier attempts, the next run's talk reply then quoted those facts before the student had said anything. The driver now removes the plans, tasks and facts each case adds. The leftovers from earlier attempts (4 facts and 1 to-do) were removed through the app's own forget and delete actions, so student-b is back to its 9 facts.
5. **Talk replies lean on the account's stored goal** ("a good fit for someone who wants to get better at public speaking"), even for an art account that has nothing to do with it. The brief that followed stayed hands-only, as the student asked.
6. **Smaller brief slips the step gate let through:**
   - a "why" that only restates the step ("This step gets you 5 solved Taylor problems…");
   - a "why" that doesn't match its step (Instagram's last step);
   - a "Because Sat, Dec 5 is free" on a Sunday step (wedding).

## Needs Sid

Nothing is blocked on keys or settings. Three things need a decision:

- **The 4.2 bar.** It was not met (3.46) after the 4 allowed fix loops. The weakest areas are question relevance (3.13) and sufficiency and timing (3.04). Wedding still reaches Ready after 2 questions; the spec wants 6 or more.
- **The Home router** (live findings 1–3): should "I have a test" and "plan a wedding" start the conversation instead of saving a to-do or showing the older card? That is a routing change, which this round left alone.
- **`r4-how-do-i-get`** ("how do I get better at chess") routes to Tangents in `npm run eval:pipeline`. Its routing path is unchanged since `2aa7f19` (D69).

## Checks (Phase 5)

All on this branch, Phase 5 working tree:

- `npm test`: 1244 tests, 1244 pass, 0 fail. This includes the router fixtures (`lib/pipeline/fixtures.test.ts`).
- `npx tsc --noEmit`: exit 0, no output.
- `npm run lint`: exit 0, 0 errors. Its 4 warnings are all in files Round 7 didn't touch (`AddFlow.tsx`, `CaptureHome.tsx`, `PathScene.tsx`).
- `npm run build`: exit 0, "Compiled successfully".
- Bugbash on the production build, signed in as student B:
  - `tests/bugbash/journeys-ai.spec.ts` on phone-light and laptop-light: 8 passed, 0 failed.
  - `tests/bugbash/kitems.spec.ts` on laptop-light: 5 passed, 0 failed.
- Live runs: 3 of 3 reached a plan brief, with 0 page errors and 0 API responses of 400 or above.

## EXTRA (beyond the spec's letter)

- `scripts/live-round7.ts`: a Playwright driver for the live runs (student-b storage state, Haiku sim, screenshots, transcripts, clean-up of the plans, tasks and facts each case makes). Not an npm script.
- `scripts/eval-round7.ts` and `npm run eval:round7` (Phase 4): sim, judge, code checks, swap test, spend ledger.
- The live server ran with `TANGENT_PERF=1` so the production build logs per-call cost.
