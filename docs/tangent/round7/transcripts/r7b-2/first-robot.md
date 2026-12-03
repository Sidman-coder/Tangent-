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

**Tangent:** A robot for the science fair is a great first build, and the best ones are usually the simple ones that actually work live. I'll ask you a few things so I can plan this around you.  
  
What should the robot do, and what question does it help answer?  
  
When is the fair?

**Student:** Um, I was thinking a small robot that follows a line or avoids walls? Not totally sure what question it answers though. The fair is in mid-February.

**Tangent:** Mid-February gives us about ten weeks, which is plenty of room for a first robot.  
  
Which one sounds more interesting to you, and do you have a guess at what it could help answer? (Line following: how well a sensor tracks a path / Wall avoiding: how well distance sensors detect obstacles / Not sure yet, or something else)  
  
What have you built or coded before?

**Student:** Probably wall avoiding? Seems more like something you could show off live. And I've never built or coded anything before, so I'm starting from zero.

**Tangent:** Starting from zero is totally workable for this, and wall avoiding is a good pick for a live demo.  
  
Does your school have a robotics kit or parts you can borrow, or would you buy your own? (School has a kit I can borrow / I'd buy a basic kit myself / Not sure yet, or something else)  
  
How much time a week do you have, and which days are taken?

**Student:** I'm not sure yet, I'd have to ask my teacher if the school has any kits. If not, I'd buy one with my budget, which is about $60. I can do about 3 days a week for 45 minutes, plus some time on weekends.

**Tangent:** Three 45-minute days plus weekends is workable for a first build.  
  
Is there anyone who could help you with the building or coding, like a teacher, parent or club? (Teacher / Parent or family member / Robotics club / Nobody yet, or something else)  
  
Want to make the question simple, like does the robot turn faster on smooth or rough surfaces? (Does it avoid walls more reliably at higher speeds? / Does sensor distance change how well it avoids walls? / Does battery level change how it performs?, or something else)

**Student:** My dad can help with tools and stuff on weekends, but he doesn't know coding. I'm not sure about the question yet. I like the one about sensor distance, since that seems easy to test.

**Tangent:** Sensor distance is a good pick, since you can measure it with a ruler and repeat it easily.  
  
I think I have what I need. Here's what I'll build for you:  
- Round 1: pick up the basic parts and learn how the sensor reads distance.  
- Build a simple chassis with one distance sensor and a motor setup your dad can help with.  
- Write a short program that turns the robot when it gets close to a wall, and run a few test trials to record the distances.  
  
Anything else I should know?

**Student:** nope, looks good. Thanks!

*Questions asked: 8. Planned because: go after Ready.*

## Plan

```
Goal line: Build a wall-avoiding robot to show off live at the mid-February science fair
Approach: Start small: get the parts sorted, learn how a distance sensor reads before touching the build, then assemble one chassis with a single sensor and a simple motor setup. Once it turns away from a wall, run repeated trials at different sensor distances and write down what you measure. Honest caveat: I don't know yet whether your school has a kit, so the first step finds that out, and the first build may not work perfectly, which is why the recorded trials matter more than one clean demo.

Round 1 steps:
1. Check kits and pick parts (Sat, Dec 5 at 9:30 AM)
   Why it matters: You said you're not sure if the school has a kit, so asking your teacher first keeps you from spending your $60 when you might not need to.
   Since you said / Because: you said “I'd have to ask my teacher if the school has any kits”
   You'll have: a short parts list and a kit-or-buy decision
   If-then: Saturday at 9:30 AM: check kits and pick parts.
2. Try one distance sensor sketch (Sun, Dec 6 at 9:30 AM)
   Why it matters: You're starting from zero on coding, so a 15-minute tiny try that prints a distance in a ruler check is a low-stakes first win before the full build.
   Since you said / Because: (none)
   You'll have: a sensor printing distances you checked with a ruler
   If-then: Sunday at 9:30 AM: try one distance sensor sketch.
3. Build the chassis with Dad (Sat, Dec 12 at 9:30 AM)
   Why it matters: Your dad can help with tools on weekends, so the physical build, mounting the motors and sensor, goes on a Saturday session when he's around.
   Since you said / Because: you said your dad can help with tools on weekends, but not coding
   You'll have: an assembled chassis with motors and one sensor mounted
   If-then: Saturday at 9:30 AM: build the chassis with Dad.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- Spread from today to Sat, Dec 12
- Your goal runs to Sun, Jan 31; later rounds cover the rest
- Everything lands before your fair (Feb 1)
- Built from your answers above
- Starting from the idea stage
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice
- 45-minute sessions, starting from zero coding and building
- Budget around $60 if the school has no kit

What I used about you: Your dad can help with tools on weekends, but not coding

Calendar tasks the plan would add (date, time, title, notes):
- 2026-12-05 09:30 Check kits and pick parts
    Ask your teacher whether the school has a robotics kit, then write a short parts list and decide kit or buy within your $60 budget. | YOU'LL HAVE: a short parts list and a kit-or-buy decision | WHEN: Saturday at 9:30 AM: check kits and pick parts. | WHY: You said you're not sure if the school has a kit, so asking your teacher first keeps you from spending your $60 when you might not need to. | BEC
- 2026-12-06 09:30 Try one distance sensor sketch
    Wire up the distance sensor and run a tiny sketch that prints a reading, then check two or three readings against a ruler. | YOU'LL HAVE: a sensor printing distances you checked with a ruler | WHEN: Sunday at 9:30 AM: try one distance sensor sketch. | WHY: You're starting from zero on coding, so a 15-minute tiny try that prints a distance in a ruler check is a low-stakes first win before the full 
- 2026-12-12 09:30 Build the chassis with Dad
    With your dad's help on tools, mount the motors to the chassis and attach the distance sensor at the front, then test that the wheels turn. | YOU'LL HAVE: an assembled chassis with motors and one sensor mounted | WHEN: Saturday at 9:30 AM: build the chassis with Dad. | WHY: Your dad can help with tools on weekends, so the physical build, mounting the motors and sensor, goes on a Saturday session w
```

## Cost

Discovery $0.0039 · web lookup $0.0000 · plan $0.0268 · (eval only: sim $0.0006, judge $0.0486)

## Code checks

- PASS plan made: 3 brief steps, 3 tasks
- PASS ≤12 questions: 8 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 3 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 4.0 | Short, encouraging and natural, with no gushing; it affirms each answer briefly. |
| Question relevance | 4.0 | Questions on the robot's purpose, experience, kit, helper and test question all shaped the plan. One example (smooth vs rough surfaces) didn't match its own options. |
| Choice vs open | 4.0 | Options were used for quick picks like the robot type, kit and helper, and open questions for the personal ones. The mismatched example in the last choice question was a small flaw. |
| Interview feel (inverted: 5 = not an interview) | 3.0 | Seven or so questions, two per turn, start to feel like a form, though each reply acknowledged the previous answer. |
| Sufficiency timing | 4.0 | It covered goal, date, experience, kit, time and helper, then stopped. That is about right for a big first-robot goal, and it stopped once it had enough. |
| Plan specificity | 4.0 | Each step has a concrete output: a parts list, a sensor printing ruler-checked distances, and an assembled chassis. But there are only three steps, and no step teaches basic coding. |
| Comfort and constraint fit | 3.0 | Budget, dad's weekend help and zero experience are respected. But the sensor sketch on Sunday comes right after only deciding kit-or-buy, so parts may not be in hand yet, and the 3 weekday sessions go unused. |
| Purpose clarity | 4.0 | The goal line and approach clearly say it's a wall-avoiding robot with trials at different sensor distances. The 'why' lines link each step to the build. |
| Honesty | 4.0 | The quoted 'you said' lines are true, and the caveat about the kit and an imperfect first build is honest. Some assumptions ('working on your own', 'standard milestones') are generic and slightly off. |
| Personalization | 4.0 | It draws on the dad-with-tools-but-no-coding detail, the $60 budget, the teacher kit question and starting from zero. The weekday time and the sensor-distance question are less visible in the steps. |

Average: 3.80

Sample 1: The plan is concrete and honest, and it ties the dad, budget and kit-check details to real steps with clear outputs. The biggest problem is sequencing and coverage: the sensor sketch is scheduled before parts are secured, the weekday sessions are unused, and the interview ran a bit long.
Sample 2: The plan is warm, uses the student's actual details (Dad, $60 budget, zero coding, wall avoiding) and has concrete outputs with honest caveats. Its biggest problem is sequencing: it schedules the sensor sketch and chassis build before parts could be bought, and it has no ordering or setup step.
