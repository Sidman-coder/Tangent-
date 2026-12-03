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

**Tangent:** A science fair robot is a great first build, and the best ones answer one clear question with real measurements. I'll ask you a few things so I can plan this around you.  
  
What science question do you want the robot to help answer?  
  
When is the fair, and are there rules on robot size, power or budget?

**Student:** Hmm, I don't really have a science question yet. Maybe something about how well it can follow a line or avoid walls? The fair is in mid-February, and I don't know about any rules yet.

**Tangent:** A line-follower or wall-avoider is a good starting point, and it's easy to measure.  
  
Have you built or coded anything with electronics before? (No, this would be my first time / I've done some Arduino or LEGO robotics / I've coded, but not with hardware / I'm pretty experienced)  
  
What parts, tools or budget do you have?

**Student:** No, this would be my first time with anything electronic. I've never coded either. I have about $60, and my dad has basic tools like screwdrivers and a drill I can use on weekends.

**Tangent:** A first robot on $60 with no coding yet is a real starting point, and a line-following or wall-avoiding robot is a good first build.  
  
How much time can you realistically put in each week between now and February? (1 to 2 hours / 3 to 5 hours / 6 or more hours)  
  
Is anyone around who could help with wiring or code, like a parent, teacher or club? (Yes, a parent / Yes, a teacher or club / No one yet, or something else)

**Student:** About 3 hours a week, mostly 45-minute sessions on three weekdays plus some time on weekends. For help, my dad can do the tools part, but he doesn't know much about coding, so I'd probably need to figure out the code myself or find something online.

**Tangent:** Three 45-minute sessions plus weekends is workable, and $60 with your dad's tools is a real start.  
  
Want to pick the science question first, or start with the line-following idea and shape the question around it? (Start with line following / Start with wall avoidance / Help me pick a question, or something else)

**Student:** Start with line following, I guess. I'm not sure what question to ask yet, so maybe you can help me figure that part out.

**Tangent:** Line following it is, and that's a solid starting point for a first build.  
  
What would a good result at the fair look like to you? (The robot works reliably / I can explain how it works / I get a clear graph of results / Just finishing it, or something else)

**Student:** Honestly, I'd say it works reliably and I can explain how it works. A graph would be cool too if it's not too hard to make.

**Tangent:** Line following plus a graph is a solid first build, and it's very doable from zero.  
  
Which of these feels closest to what you'd want to test with the line follower? (How fast it can go before it loses the line / How well it handles sharp turns / Whether a different sensor setup works better, or something else)

**Student:** Probably how well it handles sharp turns. That seems like something I could measure and graph pretty easily.

**Tangent:** Sharp turns is a good test: easy to measure and easy to graph.  
  
I think I have what I need. Here's what I'll build for you:  
- Round 1 is about one week: learn the basics of wiring a motor and sensor to a small board.  
- Pick a simple microcontroller kit that fits the $60 and get it working with a single sensor.  
- Plan a first line-following test on a simple track with a sharp turn, so you can start collecting trial data.  
  
Anything else I should know?

**Student:** Nope, looks good. Thanks!

*Questions asked: 9. Planned because: go after Ready.*

## Plan

```
Goal line: Build my first robot, a line follower, for the science fair in mid-February
Approach: Start with the basics (what a microcontroller, motor and sensor do), get one sensor reading on a small board, then wire a motor and plan a first sharp-turn test track. The sharp-turn question gives you something measurable to graph later. Honest caveat: I don't know the fair's rules yet and I can't promise the robot will be reliable by February, but starting with tiny working pieces is the most dependable path for someone new to both wiring and code.

Round 1 steps:
1. Sketch a line follower's parts (today at 3:30 PM)
   Why it matters: One short intro to what a motor, sensor and board each do comes before you spend any of the $60, so you buy the right kit.
   Since you said / Because: (none)
   You'll have: a hand-drawn diagram of a line follower's parts
   If-then: Monday at 3:30 PM: sketch a line follower's parts.
2. Choose a starter kit under $60 (Wed, Dec 9 at 5:30 PM)
   Why it matters: You said you have about $60, so picking the kit now (and checking the fair rules) means it can arrive before the weekend with your dad.
   Since you said / Because: (none)
   You'll have: a chosen kit and a short list of rules to check
   If-then: Wednesday at 5:30 PM: choose a starter kit under $60.
3. Run your first sensor code (Thu, Dec 10 at 4:30 PM)
   Why it matters: Since you said you've never coded, this step is just reading one sensor and printing the numbers, which is the base for following a line.
   Since you said / Because: (none)
   You'll have: a sensor printing different numbers on black and white
   If-then: Thursday at 4:30 PM: run your first sensor code.
4. Wire one motor to the board (Fri, Dec 11 at 6:30 PM)
   Why it matters: A spinning motor is the other half of a line follower, and wiring it now leaves the next session free to test.
   Since you said / Because: (none)
   You'll have: a motor that spins from your own code
   If-then: Friday at 6:30 PM: wire one motor to the board.
5. Plan a sharp-turn test track (Mon, Dec 14 at 3:30 PM)
   Why it matters: Since you picked sharp turns as the thing to measure, a taped track with one turn is where your first trial data comes from.
   Since you said / Because: you mentioned “how well it handles sharp turns”
   You'll have: a taped track and a trial-log table ready to fill
   If-then: Monday at 3:30 PM: plan a sharp-turn test track.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- I picked afternoons and evenings; change any time.
- Spread from today to Mon, Dec 14
- Your goal runs to Sun, Feb 14; later rounds cover the rest
- Everything lands before your fair (Feb 15)
- Built from your answers above
- Starting from the idea stage
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice
- 45-minute sessions on weekdays

What I used about you: (nothing)

Calendar tasks the plan would add (date, time, title, notes):
- 2026-12-07 15:30 Sketch a line follower's parts
    Draw a simple diagram of a line follower labeling the motor, the sensor and the board, and write one sentence on what each one does. | YOU'LL HAVE: a hand-drawn diagram of a line follower's parts | WHEN: Monday at 3:30 PM: sketch a line follower's parts. | WHY: One short intro to what a motor, sensor and board each do comes before you spend any of the $60, so you buy the right kit.
- 2026-12-09 17:30 Choose a starter kit under $60
    Compare the or three beginner microcontroller kits that include a motor and an infrared line sensor, keep the total under $60, and check the science fair rules for robot size and power limits. | YOU'LL HAVE: a chosen kit and a short list of rules to check | WHEN: Wednesday at 5:30 PM: choose a starter kit under $60. | WHY: You said you have about $60, so picking the kit now (and checking the fair 
- 2026-12-10 16:30 Run your first sensor code
    Load a basic example that reads your infrared sensor and prints its values, then hold the sensor over black and white paper and note the different numbers. | YOU'LL HAVE: a sensor printing different numbers on black and white | WHEN: Thursday at 4:30 PM: run your first sensor code. | WHY: Since you said you've never coded, this step is just reading one sensor and printing the numbers, which is the
- 2026-12-11 18:30 Wire one motor to the board
    Connect one small DC motor to the board through a transistor or motor driver so the board can switch it on and off safely, then run a short test program that spins it forward and stops it. | YOU'LL HAVE: a motor that spins from your own code | WHEN: Friday at 6:30 PM: wire one motor to the board. | WHY: A spinning motor is the other half of a line follower, and wiring it now leaves the next sessio
- 2026-12-14 15:30 Plan a sharp-turn test track
    Sketch a taped track on the floor with one sharp 90-degree turn, mark the start and finish lines, and draw a trial-log table with columns for each run's turn success and time. | YOU'LL HAVE: a taped track and a trial-log table ready to fill | WHEN: Monday at 3:30 PM: plan a sharp-turn test track. | WHY: Since you picked sharp turns as the thing to measure, a taped track with one turn is where your
```

## Cost

Discovery $0.0060 · web lookup $0.0000 · plan $0.0411 · (eval only: sim $0.0009, judge $0.0379)

## Code checks

- PASS plan made: 5 brief steps, 5 tasks
- PASS ≤12 questions: 9 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 2 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 4.0 | Tone is calm and encouraging without being gushing; transitions like 'Line following it is' feel natural, though some responses are a bit clipped. |
| Question relevance | 3.0 | The science-question and rules questions were reasonable, but asking about a 'good result' and then separately asking which variable to test were both low-yield given the student had already said line-following and sharp turns; the 'good result' question didn't meaningfully change the plan. |
| Choice vs open | 4.0 | Good use of choice lists for experience level, time, and help availability; the 'good result' and 'which to test' questions were also choice-based where choices were appropriate, so the balance is solid. |
| Interview feel (inverted: 5 = not an interview) | 3.0 | Six separate question turns for a fairly simple first-robot goal feels like a lot; the student gave short, cooperative answers but the back-and-forth stretched longer than necessary. |
| Sufficiency timing | 2.0 | Tangent asked six rounds of questions before planning; budget, timeline, experience, and robot type were all known by turn 3, yet it kept asking about 'good result' and 'which variable'—information that could have been assumed or folded into the plan with a disclosed assumption. |
| Plan specificity | 4.0 | Steps have concrete outputs (diagram, chosen kit, sensor printing numbers, motor spinning, taped track with log table) and real actions; 'compare two or three beginner kits' is slightly vague on which kits to compare but otherwise solid. |
| Comfort and constraint fit | 4.0 | Respects the $60 budget, dad's tools on weekends, no-coding background (sensor read before motor wire), and 45-minute weekday sessions; step 3 (sensor code) is scheduled Thursday before the kit could realistically arrive if ordered Wednesday, which is a minor timing mismatch. |
| Purpose clarity | 5.0 | Goal line, approach paragraph, and per-step 'why it matters' all connect clearly to the science fair question and the sharp-turn measurement; the narrative arc from zero to first data is easy to follow. |
| Honesty | 5.0 | Explicitly flags unknown fair rules, no guarantee of reliability by February, and labels assumptions transparently; no false 'you said' claims found. |
| Personalization | 4.0 | Plan reflects the student's specific constraints (no coding, $60, dad's tools, sharp-turn question, mid-February fair) throughout; 'What I used about you' section is oddly blank given how much student info shaped the plan. |

Average: 3.80

Sample 1: The plan's biggest strength is its clarity and honesty: each step has a concrete output, the approach paragraph ties everything to the sharp-turn science question, and caveats are stated plainly. The biggest problem is over-interviewing: Tangent asked six rounds of questions when the plan-critical information (budget, timeline, experience, robot type) was fully in hand by turn three, making the conversation feel unnecessarily long for a straightforward first-build goal.
Sample 2: The plan's biggest strength is its clarity and honesty: each step has a concrete output, the approach paragraph ties everything to the sharp-turn science question, and caveats are stated plainly. The biggest problem is over-interviewing: Tangent asked six rounds of questions when the plan-critical information (budget, timeline, experience, robot type) was fully in hand by turn three, making the conversation feel unnecessarily long for a straightforward first-build goal.
