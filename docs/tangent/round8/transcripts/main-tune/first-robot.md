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

**Tangent:** A robot for the science fair is a great project, and it's a big one, so let's get the basics pinned down first. I'll ask you a few things so I can plan this around you.  
  
When is the fair?  
  
What have you built or coded before?

**Student:** The fair is in mid-February. I've never built a robot or coded anything before.

**Tangent:** Mid-February gives you about ten weeks, which is plenty if we pace it.  
  
What parts or kit do you already have, or can you get, and roughly what's your budget? (Nothing yet, starting from scratch / A basic beginner kit (Arduino or similar) / School or club lab access / Some parts at home already, or something else)  
  
About how many hours a week can you put in, and which days are already packed?

**Student:** Nothing yet, starting from scratch. Budget is about $60. I can work about 3 days a week for 45 minutes each, plus some time on weekends.

**Tangent:** Starting from zero with $60 is workable if we keep the build simple.  
  
Is anyone around who can help you with this, like a parent, teacher or club? (A parent or family member / A teacher or science club / Nobody, I'm doing it solo, or something else)  
  
What would a good result at the fair look like for you? (Finishing a working robot / Winning a prize or ribbon / Learning how it all works, or something else)

**Student:** My dad can help with the tools stuff on weekends. He has screwdrivers and a drill. For a good result, I'd say finishing a robot that actually works and being able to explain how it works.

**Tangent:** Mid-February gives us about ten weeks, which is plenty if we start with the basics.  
  
I think I have what I need. Here's what I'll build for you:  
- Round 1 (about one week): learn what a microcontroller, motor and sensor do, and wire up one motor so it spins on command.  
- Set up a simple test log so every run gets written down, since the judges will want numbers, not just a demo.  
- Pick the robot's job next so we can choose the sensor and budget parts around it.  
  
Anything else I should know?

**Student:** Sounds good. One thing: I was thinking a line-following robot, so maybe we pick that as the job? Otherwise nope, looks good.

**Tangent:** A line-following robot is a solid first build, and with $60 and your dad's tools it's doable.  
  
Updated. Here's what I'll build for you:  
- Round 1 (about one week): get the Arduino-style board, a motor driver and two motors wired up, with the first code making the wheels turn.  
- Then you'll learn how the line sensors read the floor so the basics of following a line make sense.  
- We'll keep the first week light and fit the parts list inside your $60 budget.  
  
Anything else I should know?

**Student:** Nope, that works for me. Thanks!

*Questions asked: 6. Planned because: go after Ready.*

## Plan

```
Goal line: Build a line-following robot that works, and explain how it works, for the mid-February science fair
Approach: Start with a short basics lesson, then price out a parts list that fits your $60, then wire the board, motor driver and two motors so the wheels turn from your first code. Line sensors and the test log come right after that, with the weekend building done alongside your dad and his tools. A working robot at the fair isn't guaranteed, but small wired-and-tested pieces are the most reliable way for a first-timer to finish something real.

Round 1 steps:
1. Learn board, motor, sensor basics (today at 3:30 PM)
   Why it matters: Since you said "I've never built a robot or coded anything before", one short lesson on what each part does comes before touching any wires.
   Since you said / Because: you said “never built a robot or coded anything”
   You'll have: a one-page sketch of how the parts connect
   If-then: Monday at 3:30 PM: learn board, motor, sensor basics.
2. Price a parts list under $60 (Thu, Dec 10 at 3:30 PM)
   Why it matters: With $60 total, you need the board, motor driver, two motors and line sensors costed before the weekend so your dad can help you buy and build.
   Since you said / Because: (none)
   You'll have: a parts list with prices totaling under $60
   If-then: Thursday at 3:30 PM: price a parts list under $60.
3. Wire motors and spin the wheels (Mon, Dec 14 at 3:30 PM)
   Why it matters: A line follower can't work until both motors run on command, so this is the first real proof the build is on track.
   Since you said / Because: (none)
   You'll have: two motors spinning from your first uploaded code
   If-then: Monday at 3:30 PM: wire motors and spin the wheels.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- Spread from today to Sun, Dec 13
- Your goal runs to Sun, Jan 31; later rounds cover the rest
- 1 session moved off days that were already full
- Everything lands before your fair (Feb 1)
- Built from your answers above
- Starting from the idea stage
- General steps that fit any category
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice

What I used about you: (nothing)

Calendar tasks the plan would add (date, time, title, notes):
- 2026-12-07 15:30 Learn board, motor, sensor basics
    Watch a short intro to what a microcontroller, motor driver, DC motor and line sensor each do, then sketch how they connect on one page before touching any wires. | YOU'LL HAVE: a one-page sketch of how the parts connect | WHEN: Monday at 3:30 PM: learn board, motor, sensor basics. | WHY: Since you said "I've never built a robot or coded anything before", one short lesson on what each part does co
- 2026-12-10 15:30 Price a parts list under $60
    List the board, motor driver, two motors, line sensors, wire and a chassis, then look up each price at a store and total them to confirm the list stays under $60. | YOU'LL HAVE: a parts list with prices totaling under $60 | WHEN: Thursday at 3:30 PM: price a parts list under $60. | WHY: With $60 total, you need the board, motor driver, two motors and line sensors costed before the weekend so your 
- 2026-12-14 15:30 Wire motors and spin the wheels
    Connect the two motors to the motor driver and board following your sketch, then upload a short test program so both wheels spin on command; have your dad check the wiring before you power it on. | YOU'LL HAVE: two motors spinning from your first uploaded code | WHEN: Monday at 3:30 PM: wire motors and spin the wheels. | WHY: A line follower can't work until both motors run on command, so this is 
```

## Cost

Discovery $0.0041 · web lookup $0.0217 · plan $0.0363 · (eval only: sim $0.0006, judge $0.0338)

## Code checks

- PASS plan made: 3 brief steps, 3 tasks
- PASS ≤12 questions: 6 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 2 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 4.0 | Tone is friendly and encouraging without being gushing; the repeated 'Mid-February gives us about ten weeks' line appearing twice is a small awkward hiccup. |
| Question relevance | 4.0 | Questions about timeline, prior experience, budget, schedule, support, and goal outcome all directly shaped the plan; nothing redundant was asked. |
| Choice vs open | 4.0 | Good use of choice lists for budget/kit and support type; the 'good result' question with choices was smart, though the open question about hours/days could have been a choice list too for a beginner. |
| Interview feel (inverted: 5 = not an interview) | 4.0 | Three rounds of questions across four turns felt conversational rather than interrogative; the student never seemed pressured. |
| Sufficiency timing | 3.0 | The robot type (line-follower) was only revealed after Tangent said 'I think I have what I need,' meaning it stopped one question too early and had to revise the plan mid-stream. |
| Plan specificity | 4.0 | Steps have concrete outputs (one-page sketch, priced parts list, motors spinning from uploaded code) and real actions; 'watch a short intro' is slightly vague but acceptable for week one. |
| Comfort and constraint fit | 5.0 | Dad's tools and weekend availability are woven into step 3; $60 budget is the explicit constraint on step 2; no-coding-experience is addressed in step 1. |
| Purpose clarity | 5.0 | Goal line, approach paragraph, and each step's 'why it matters' clearly trace the path from zero knowledge to a working robot at the fair. |
| Honesty | 4.0 | The caveat 'a working robot at the fair isn't guaranteed' is good; 'What I used about you: (nothing)' is odd given the plan clearly uses stated facts, but it's a template artifact rather than a false claim. |
| Personalization | 4.0 | Line-follower choice, dad's tools, $60 cap, and zero prior experience all appear in the plan; the 'What I used about you: (nothing)' label contradicts this but the plan body itself is well-personalized. |

Average: 4.10

Sample 1: The biggest strength is purpose clarity and comfort fit: every step has a concrete output, the $60 budget and dad's tools are genuinely integrated, and the honesty caveat about completion is well-placed. The biggest problem is that Tangent declared it had enough information before asking about robot type, forcing a mid-conversation plan revision and revealing a premature stop in the questioning flow. False "you said": "Since you said 'I've never built a robot or coded anything before'" — this is accurate and fine, but the plan footer says 'What I used about you: (nothing)', which contradicts using this stated fact throughout the plan.
Sample 2: The biggest strength is purpose clarity and comfort fit: every step has a concrete output, the $60 budget and dad's tools are genuinely integrated, and the honesty caveat about completion is well-placed. The biggest problem is that Tangent declared it had enough information before asking about robot type, forcing a mid-conversation plan revision and revealing a premature stop in the questioning flow. False "you said": "Since you said 'I've never built a robot or coded anything before'" — this is accurate and fine, but the plan footer says 'What I used about you: (nothing)', which contradicts using this stated fact throughout the plan.
