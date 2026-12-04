# first-robot (case 6), Round 7: "build my first robot for the science fair"

Simulated student: A 9th grader, excited but new to all of it. Short, honest answers.

What they'd say if asked:
- You're in 9th grade; the science fair is in mid-February.
- You have never built a robot and you've never coded before.
- Budget is about $60.
- Your dad has basic tools (screwdrivers, a drill) you can use on weekends.
- You were thinking a small robot that follows a line or avoids walls, but you're open.
- You can work on it about 3 days a week for 45 minutes, plus some weekend time.

## Conversation

**Student:** build my first robot for the science fair

**Tangent:** A science fair robot is a great first build, and you've got a real goal to work toward. I'll ask you a few things so I can plan this around you.  
  
When is the fair, and are there rules on budget or which parts you can use?  
  
How much have you done with wiring or code so far? (None yet / Arduino or Lego kits / Some Python / Lots already)

**Student:** Fair's in mid-February. I don't think there are rules on parts, but my budget is about $60.  
  
I've never done wiring or code. Nothing yet.

**Tangent:** Mid-February gives you about ten weeks, which is plenty if we start simple.  
  
What should your robot actually do? Something like following a line, avoiding walls, or sorting objects works well?  
  
How many hours a week can you realistically give this, and which days are already taken?

**Student:** Line-following or wall-avoiding sounds good to me, I'm open to either. I can do about 45 minutes, 3 days a week, plus some time on weekends. Weekdays are mostly fine, I'd just need to check my schedule for specific days.

**Tangent:** Three 45-minute days plus weekends is a workable rhythm for a first robot.  
  
Does anyone around you, like a parent, teacher or club, know electronics or coding? (Yes, a teacher or club leader / Yes, a parent or relative / No one really, or something else)  
  
What would a good result at the fair look like for you? (It works reliably in front of judges / I understand how every part works / I place or win a ribbon, or something else)

**Student:** No one really knows electronics or coding, but my dad's pretty handy with tools. For a good result, I'd say it works reliably in front of judges, and I understand how the parts work well enough to explain them.

**Tangent:** Handy dad and a $60 budget is a workable start.  
  
I think I have what I need. Here's what I'll build for you:  
- Round 1 is about one week: learn the parts (motor, sensor, microcontroller) and wire one motor to a battery.  
- Pick the line-following or wall-avoiding task so the parts list can be finalized within the $60 budget.  
- Keep the first session on parts and how they work, since you need to explain them at the fair.  
  
Anything else I should know?

**Student:** Nope, looks good. Just one thing: I'm not totally sure yet which one I want, line-following or wall-avoiding, so can you help me pick before we get to the parts list?

**Tangent:** Good, that's enough to help you pick, and your dad's handiness covers the physical build.  
  
What I said I'd build stays the same, with that added.  
  
Anything else I should know?

**Student:** Nah, I think that's it. Thanks!

*Questions asked: 6. Planned because: second extra after Ready.*

## Plan

```
Goal line: Build my first robot for the mid-February science fair, working reliably and explainable part by part
Approach: Start with how the parts work, pick the task with a quick comparison, then wire one motor to a battery before touching code. Line-following and wall-avoiding both fit a first robot, so the pick comes from which sensor is easier to explain and test. Honest caveat: I don't know your fair's rules or whether your project needs pre-approval, so that gets checked early. Reliability in front of judges isn't guaranteed, but small tested steps with repeated trials is the most dependable path from zero.

Round 1 steps:
1. Learn motor, sensor, microcontroller basics (Sat, Dec 12 at 9:30 AM)
   Why it matters: You said you've never done wiring or code, and you need to explain each part to judges, so this comes before any buying.
   Since you said / Because: (none)
   You'll have: a one-page cheat sheet of what each part does
   If-then: Saturday at 9:30 AM: learn motor, sensor, microcontroller basics.
2. Pick line-following or wall-avoiding (Sun, Dec 13 at 3:30 PM)
   Why it matters: You said you're open to either, so we compare their sensors and cost against your $60 to lock the parts list.
   Since you said / Because: you said “Line-following or wall-avoiding sounds good”
   You'll have: one chosen task and a draft parts list under $60
   If-then: Sunday at 3:30 PM: pick line-following or wall-avoiding.
3. Wire one motor to a battery (Sat, Dec 19 at 11:00 AM)
   Why it matters: Your dad's handy with tools, so he can help with the physical hookup, and a spinning motor is the first proof the basics work.
   Since you said / Because: (none)
   You'll have: a motor spinning from a battery, with a written explanation
   If-then: Saturday at 11:00 AM: wire one motor to a battery.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- I picked mornings and afternoons; change any time.
- Spread from today to Sat, Dec 19
- Your goal runs to Sun, Feb 14; later rounds cover the rest
- Everything lands before your fair (Feb 15)
- Built from your answers above
- Starting from the idea stage
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice
- 45-minute sessions, matching the time you said you have

What I used about you: (nothing)

Calendar tasks the plan would add (date, time, title, notes):
- 2026-12-12 09:30 Learn motor, sensor, microcontroller basics
    Read a short overview of what a DC motor, a line or distance sensor, and a microcontroller each do, then write a one-page cheat sheet in your own words explaining each part's job in a robot. | YOU'LL HAVE: a one-page cheat sheet of what each part does | WHEN: Saturday at 9:30 AM: learn motor, sensor, microcontroller basics. | WHY: You said you've never done wiring or code, and you need to explain 
- 2026-12-13 15:30 Pick line-following or wall-avoiding
    Compare the sensors, wiring difficulty, and parts cost of a line-following robot against a wall-avoiding robot, then choose one and draft a parts list that stays under $60. | YOU'LL HAVE: one chosen task and a draft parts list under $60 | WHEN: Sunday at 3:30 PM: pick line-following or wall-avoiding. | WHY: You said you're open to either, so we compare their sensors and cost against your $60 to lo
- 2026-12-19 11:00 Wire one motor to a battery
    With your dad's help on the physical hookup, connect one small DC motor to a battery pack through a switch, confirm it spins, then explain in writing why it spins and which way the current flows. | YOU'LL HAVE: a motor spinning from a battery, with a written explanation | WHEN: Saturday at 11:00 AM: wire one motor to a battery. | WHY: Your dad's handy with tools, so he can help with the physical h
```

## Cost

Discovery $0.0041 · web lookup $0.0217 · plan $0.0374 · (eval only: sim $0.0006, judge $0.0334)

## Code checks

- PASS plan made: 3 brief steps, 3 tasks
- PASS ≤12 questions: 6 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 3 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 4.0 | Tone is calm and natural throughout, not gushing; the closing 'Handy dad and a $60 budget is a workable start' is a nice human touch, though a couple of transitions feel slightly formulaic. |
| Question relevance | 4.0 | All questions were genuinely plan-shaping (timeline, budget, experience, support, success definition, task choice); no repeated or already-known info was asked, though asking 'which days are already taken' when the calendar was empty was slightly redundant. |
| Choice vs open | 4.0 | Good use of choice lists for experience level and success definition; open question for hours/days was appropriate; the task-choice question could have offered the two options more cleanly rather than listing three examples. |
| Interview feel (inverted: 5 = not an interview) | 4.0 | Four questions across three turns felt conversational rather than interrogative; the rhythm was natural and the student never seemed burdened. |
| Sufficiency timing | 3.0 | Stopped at the right depth for most things, but the final 'Anything else I should know?' was asked twice in a row after the student had already said they were done, which added unnecessary friction. |
| Plan specificity | 4.0 | Steps have concrete outputs (cheat sheet, chosen task + draft parts list, motor spinning with written explanation) and real actions; 'Read a short overview' in step 1 is slightly vague about what source to use. |
| Comfort and constraint fit | 5.0 | Respects the $60 budget, zero prior experience (learning before buying), dad's tool help on weekends, and the need to explain parts to judges; no constraint is violated. |
| Purpose clarity | 5.0 | Goal line, approach, and each step's 'why it matters' clearly connect to the fair deadline and the dual success criteria (works reliably, explainable); the logic chain is easy to follow. |
| Honesty | 5.0 | Caveat about fair rules and pre-approval is proactively included; reliability caveat is honest; 'What I assumed' section is transparent and reasonable; no false claims about the student. |
| Personalization | 4.0 | Plan references zero-experience start, dad's handiness, $60 cap, and the judge-explanation requirement in concrete ways; 'What I used about you' section is oddly left blank despite the plan clearly using student-provided details. |

Average: 4.20

Sample 1: The biggest strength is purpose clarity and honesty: every step ties visibly to the fair deadline and the student's dual success criteria, with transparent caveats. The biggest problem is the redundant double 'Anything else I should know?' after the student had already closed out, and the 'What I used about you' section being left blank despite the plan clearly drawing on student-provided facts.
Sample 2: The biggest strength is purpose clarity and honesty: every step ties visibly to the fair deadline and the student's dual success criteria, with transparent caveats. The biggest problem is the redundant double 'Anything else I should know?' after the student had already closed out, and the 'What I used about you' section being left blank despite the plan clearly drawing on student-provided facts.
