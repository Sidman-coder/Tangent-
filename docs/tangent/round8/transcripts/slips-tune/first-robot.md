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

**Tangent:** A first robot for the science fair is a great project, and the best ones start with a clear science question the robot helps answer. I'll ask you a few things so I can plan this around you.  
  
When is the fair and judging, so we know how much time we have?  
  
What have you already built or coded, even something small? (Nothing yet, I'm starting from scratch / Some coding (Scratch, Python, Arduino) / Some building or electronics / I've done a robot kit before, or something else)

**Student:** The fair is in mid-February, and I've never coded or built a robot before. I'm starting from scratch.

**Tangent:** Mid-February gives us about ten weeks, which is plenty if we start the testing early.  
  
Do you already have a science question in mind, like friction, light sensors or how speed changes with battery power? (Friction or surfaces / Light or sensors / Speed or battery power / Not sure yet, or something else)  
  
Do you know if the fair allows a beginner robot kit, or do you need to build from parts? (Kit is allowed / Parts only / Not sure yet, or something else)

**Student:** Not sure yet, but I kind of like the idea of a robot that follows a line or avoids walls, so maybe something about how well sensors work? And I don't know if kits are allowed, I'll have to check the fair rules.

**Tangent:** A line-follower or wall-avoider is a good fit for a first build, and sensor accuracy makes a clear testable question.  
  
How much time can you realistically give this each week, and which days are already taken?  
  
Is anyone around who could help you learn the coding or the electronics? (A parent or relative / A teacher or science club / Nobody yet, I'll learn on my own, or something else)

**Student:** I can do about 45 minutes, 3 days a week, plus some time on weekends. Mondays and Wednesdays are mostly free, but Thursdays I have band practice. For help, my dad can help with tools and maybe some wiring, but he doesn't know coding. I'll probably have to figure out the coding myself with online tutorials.

**Tangent:** Three 45-minute slots with Thursdays gone works fine.  
  
Which sensor question do you want to test, like how distance or light changes what the robot reads? (How distance to a wall changes the sensor reading / How light level changes a line sensor / How surface color changes line-following accuracy, or something else)  
  
What would a good result at the fair look like for you? (It works and I can explain every part / I get a clear result from repeated trials / I place well or win an award, or something else)

**Student:** How surface color changes line-following accuracy, I think. And a good result for me is that it works and I can explain every part, since I'm new to all this. Winning would be a bonus, but I don't really expect it.

**Tangent:** Mid-February gives us about ten weeks, which is plenty for a first robot if we start with basics.  
  
Did the fair rules say anything about kits, or is that still unchecked? (Kits are allowed / Kits are not allowed / I haven't checked yet, or something else)

**Student:** I haven't checked yet. I'll look at the rules tonight and let you know.

**Tangent:** A line-follower testing surface color is a clean science question, and it fits a first build.  
  
I think I have what I need. Here's what I'll build for you:  
- Round 1 is about learning the basics: getting one motor and one light sensor reading in code.  
- Then we build a simple chassis and get it following a line on one surface color.  
- Keep the first test to one color and a few repeated runs so the data stays readable.  
  
Anything else I should know?

**Student:** Nope, looks good. I'll check the kit rules tonight and get back to you if it changes anything.

*Questions asked: 9. Planned because: go after Ready.*

## Plan

```
Goal line: A first robot for the mid-February science fair that follows a line, and I can explain every part
Approach: Start with the smallest working pieces: get one motor spinning and one light sensor reading in code, then build a simple chassis and get it following a line on a single surface color. Keep the first test to one color with a few repeated runs, so the data stays readable and the science question (how surface color changes line-following accuracy) has a real answer. Winning isn't guaranteed and you said you don't expect it, but a working robot with clean repeated trials is the most reliable way to a project you can explain end to end.

Round 1 steps:
1. Read light sensor values on paper (Sat, Dec 12 at 7:00 PM)
   Why it matters: You've never coded, so one tiny win comes first: seeing the sensor's numbers change when you move it over dark and light paper.
   Since you said / Because: you said “never coded or built a robot”
   You'll have: a sensor readout you've watched change on light and dark
   If-then: Saturday at 7:00 PM: read light sensor values on paper.
2. Spin one motor from code (Sun, Dec 13 at 7:00 PM)
   Why it matters: Your robot needs motor control before it can steer, and your dad can help with the wiring while you write the code yourself.
   Since you said / Because: (none)
   You'll have: one motor that starts, stops and changes speed on command
   If-then: Sunday at 7:00 PM: spin one motor from code.
3. Tape a test line, sketch chassis (Sat, Dec 19 at 7:00 PM)
   Why it matters: One line on one surface color is the controlled setup for your question, and the chassis sketch shows what to build with your dad next.
   Since you said / Because: you mentioned “How surface color changes line-following accuracy”
   You'll have: a taped test track and a simple chassis sketch
   If-then: Saturday at 7:00 PM: tape a test line, sketch chassis.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- Spread from today to Sat, Dec 19
- Your goal runs to Sun, Jan 31; later rounds cover the rest
- Everything lands before your fair (Feb 1)
- Built from your answers above
- Starting from the idea stage
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice
- 45-minute sessions
- Kits might be allowed; you're checking the fair rules tonight

What I used about you: Your dad can help with tools and wiring, so you won't be doing all the hands-on work alone

Calendar tasks the plan would add (date, time, title, notes):
- 2026-12-12 19:00 Read light sensor values on paper
    Load a basic sensor-reading example, run it, and move the light sensor slowly across dark and light paper while watching the printed numbers change. | YOU'LL HAVE: a sensor readout you've watched change on light and dark | WHEN: Saturday at 7:00 PM: read light sensor values on paper. | WHY: You've never coded, so one tiny win comes first: seeing the sensor's numbers change when you move it over da
- 2026-12-13 19:00 Spin one motor from code
    Wire one motor through a driver to the board, then write code that starts it, stops it, and changes its speed, with your dad checking the wiring. | YOU'LL HAVE: one motor that starts, stops and changes speed on command | WHEN: Sunday at 7:00 PM: spin one motor from code. | WHY: Your robot needs motor control before it can steer, and your dad can help with the wiring while you write the code yourse
- 2026-12-19 19:00 Tape a test line, sketch chassis
    Tape one straight black line on a single light-colored surface, then sketch a simple chassis showing where the motors, sensor and battery will go. | YOU'LL HAVE: a taped test track and a simple chassis sketch | WHEN: Saturday at 7:00 PM: tape a test line, sketch chassis. | WHY: One line on one surface color is the controlled setup for your question, and the chassis sketch shows what to build with 
```

## Cost

Discovery $0.0051 · web lookup $0.0000 · plan $0.0279 · (eval only: sim $0.0008, judge $0.0347)

## Code checks

- PASS plan made: 3 brief steps, 3 tasks
- PASS ≤12 questions: 9 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 1 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 4.0 | Tone is calm and encouraging without being gushing; 'A first robot for the science fair is a great project' is natural, though some transitions feel slightly formulaic. |
| Question relevance | 3.0 | Never asked about budget (critical for kit vs. parts decision and component choices) or about tools/workspace, both of which directly shape the plan; the kit-rules question was asked twice, which is redundant. |
| Choice vs open | 4.0 | Good use of choice lists for most questions; the open 'how much time / which days' question was appropriate, but the repeated kit-rules question at the end added unnecessary friction. |
| Interview feel (inverted: 5 = not an interview) | 3.0 | Five rounds of questions across six turns is on the heavy side for a beginner with a fairly standard goal; the repeated kit question made it feel slightly form-like. |
| Sufficiency timing | 3.0 | Stopped without ever learning the budget, which is essential for recommending an Arduino kit vs. a Raspberry Pi vs. a pre-built kit; that gap leaves the plan hardware-agnostic in a way that could derail step 1. |
| Plan specificity | 3.0 | Steps name concrete actions and outputs, but 'read light sensor values on paper' and 'spin one motor from code' assume a specific board and sensor that were never chosen; without naming the hardware (e.g., Arduino Uno + IR sensor), the student can't actually execute step 1. |
| Comfort and constraint fit | 3.0 | Dad's role (tools/wiring, not coding) is respected; Thursday band practice is avoided; but the plan schedules Saturday Dec 12 and Sunday Dec 13 back-to-back without acknowledging weekend time was described as 'some' not unlimited, and no budget constraint is reflected. |
| Purpose clarity | 5.0 | Goal line, approach paragraph, and per-step 'why it matters' are all clear and well-connected; the science question thread (surface color → sensor accuracy) runs through the whole plan. |
| Honesty | 4.0 | Winning caveat is honest and tied to what the student actually said; 'What I assumed' section is transparent; however, 'Your goal runs to Sun, Jan 31' is an invented deadline not stated by the student. |
| Personalization | 4.0 | Dad's wiring help, band on Thursdays, never-coded status, and the specific science question are all woven in correctly; budget absence means hardware recommendations are generic. |

Average: 3.60

Sample 1: The plan's purpose clarity is its strongest asset—the science question, approach, and per-step rationale form a coherent, readable thread from goal to output. The biggest problem is that budget was never asked, so the plan schedules hands-on sensor and motor steps without ever naming or recommending specific hardware the student can actually buy for ~$60.
Sample 2: The plan's purpose clarity is its strongest asset—the science question, approach, and per-step rationale form a coherent, readable thread from goal to output. The biggest problem is that budget was never asked, so the plan schedules hands-on sensor and motor steps without ever naming or recommending specific hardware the student can actually buy for ~$60.
