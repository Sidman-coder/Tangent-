# first-robot (case 6), before Round 7: "build my first robot for the science fair"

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

**Tangent:** Nice, a first robot is a great science fair project. Before I suggest a design, I need two things: when the fair is, and whether your school has rules on robot kits or only on what counts as your own work. Those change how big a build you can realistically aim for.  
  
In the meantime, here's a solid starter path that works for most fairs:  
  
## Pick a question first  
A robot is a means, not the project. Judges want a testable question, like:  
- Does wheel size change how far a robot drives on carpet vs. tile?  
- Does a light sensor make a robot follow a line more accurately at different brightness levels?  
  
## Simple beginner build  
- **Kit:** a basic two-wheel chassis (a LEGO Mindstorms or VEX IQ kit, or a Arduino starter kit with motors)  
- **Brain:** Arduino Uno or micro:bit, with a motor driver board  
- **Sensor:** one ultrasonic distance sensor (HC-SR04) or one line-tracking sensor  
- **Code:** start with the example sketches for the sensor, then change one thing  
  
## Order of work  
1. Get the motors spinning from code (one afternoon)  
2. Add the sensor and print its readings to a serial monitor  
3. Make the robot react, such as stopping at a wall  
4. Run your test: change one variable, do at least 5 trials, and record the results in a table  
  
Keeping the test simple and the data clean will matter more to judges than a fancy chassis.  
  
Two quick questions: when is your fair, and do you already have any kit or parts?

**Student:** (taps Plan this)

*Questions asked: 0. Planned because: Plan this.*

## Plan

```
Goal line: Build your first science fair robot, and this week get it designed, wired, driving, and tested so it's nearly fair-ready.
Approach: (none shown)

Round 1 steps:
1. Sketch your robot's design and parts (Mon 3:30 PM)
   Why it matters: Your whole week is open, so start with the thinking: decide what the robot will do before buying or wiring anything.
   Since you said / Because: Mon, Nov 30 is free on your calendar
   You'll have: a labeled sketch and a parts checklist
   If-then: Monday at 3:30 PM: sketch robot design and parts.
2. Assemble the chassis and mount motors (Wed 3:30 PM)
   Why it matters: Building the body first gives you a physical frame to wire onto, and Wednesday is wide open for fiddly work.
   Since you said / Because: Wed, Dec 2 is free on your calendar
   You'll have: a finished chassis with motors and wheels attached
   If-then: Wednesday at 3:30 PM: assemble chassis and mount motors.
3. Wire the controller and test motors (Thu 3:30 PM)
   Why it matters: Wiring comes right after assembly so any loose connection shows up early, with a free Thursday to debug it.
   Since you said / Because: Thu, Dec 3 is free on your calendar
   You'll have: motors spinning from your controller on command
   If-then: Thursday at 3:30 PM: wire controller and test motors.
4. Program driving and one simple task (Sat morning)
   Why it matters: Saturday morning is a long open block, which suits code-test-fix loops where the robot keeps needing small tweaks.
   Since you said / Because: Sat, Dec 5 is free on your calendar
   You'll have: a robot that drives and does one task
   If-then: Saturday at 9:30 AM: program robot to drive.
5. Test, fix, and rehearse your demo (Sun morning)
   Why it matters: A robot bound for a science fair needs a run-through, so Sunday goes to finding failures and practicing your explanation.
   Since you said / Because: you asked about “science fair”
   You'll have: a reliable robot and a 1-minute demo script
   If-then: Sunday at 9:30 AM: test, fix, and rehearse demo.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- Spread from today to Sun, Dec 6
- Your goal runs to Mon, Dec 7; later rounds cover the rest
- Spaced around your busy days
- Starting from the idea stage
- General steps that fit any category
- About 3–4 hours a week, fitted to your usual capacity
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice
- 45-60 minute sessions

What I used about you: (nothing)

Calendar tasks the plan would add (date, time, title, notes):
- 2026-11-30 15:30 Sketch robot design and parts
    Decide what your robot will do, then draw a labeled sketch of its chassis, motors, controller, and sensors, and list every part you need. | YOU'LL HAVE: a labeled sketch and a parts checklist | WHEN: Monday at 3:30 PM: sketch robot design and parts. | WHY: Your whole week is open, so start with the thinking: decide what the robot will do before buying or wiring anything. | BECAUSE: Mon, Nov 30 is 
- 2026-12-02 15:30 Assemble chassis and mount motors
    Build the robot frame from your sketch, then attach the motors and wheels so the drive system turns freely and sits square. | YOU'LL HAVE: a finished chassis with motors and wheels attached | WHEN: Wednesday at 3:30 PM: assemble chassis and mount motors. | WHY: Building the body first gives you a physical frame to wire onto, and Wednesday is wide open for fiddly work. | BECAUSE: Wed, Dec 2 is free
- 2026-12-03 15:30 Wire controller and test motors
    Connect the motors to the controller following your wiring diagram, then send simple forward and reverse commands to confirm each motor spins. | YOU'LL HAVE: motors spinning from your controller on command | WHEN: Thursday at 3:30 PM: wire controller and test motors. | WHY: Wiring comes right after assembly so any loose connection shows up early, with a free Thursday to debug it. | BECAUSE: Thu, D
- 2026-12-05 09:30 Program robot to drive
    Write and upload code that makes both motors drive the robot forward, back, and turn, then adjust speeds until it moves straight. | YOU'LL HAVE: a robot that drives forward, reverses, and turns on command | WHEN: Saturday at 9:30 AM: program robot to drive. | WHY: Saturday morning is a long open block, which suits code-test-fix loops where the robot keeps needing small tweaks. | BECAUSE: Sat, Dec 
- 2026-12-06 09:30 Test, fix, and rehearse demo
    Run the robot through its task three times, fix any failures you see, then practice explaining your design in exactly one minute. | YOU'LL HAVE: a reliable robot and a 1-minute demo script | WHEN: Sunday at 9:30 AM: test, fix, and rehearse demo. | WHY: A robot bound for a science fair needs a run-through, so Sunday goes to finding failures and practicing your explanation. | BECAUSE: you asked abou
```

## Cost

Discovery $0.0004 · web lookup $0.0000 · plan $0.0166 · (eval only: sim $0.0000, judge $0.0337)

## Code checks

- PASS plan made: 5 brief steps, 5 tasks
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 0 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 3.0 | The opening is friendly ("Nice, a first robot is a great science fair project"), but the reply is mostly a dense info dump with headers. |
| Question relevance | 2.0 | It asks when the fair is and whether the student has a kit, which are reasonable. But it skips coding experience, budget and time, and the fair date was never used in the plan. |
| Choice vs open | 2.0 | The questions are open, bundled together and buried at the end of a long reply, with no quick options. The two project-idea choices are useful, but they aren't framed as a question. |
| Interview feel (inverted: 5 = not an interview) | 4.0 | Only two questions, but they come after a wall of unrequested advice, and the student just tapped past them. It reads more like a lecture than a conversation. |
| Sufficiency timing | 1.0 | It stopped asking too soon: the student's answers were never obtained, and the plan was built blind. It never asked about coding experience, budget, tools or time, all of which this plan depends on. |
| Plan specificity | 2.5 | Steps like "assemble chassis" and "wire controller" are somewhat concrete, but no parts, sensor, kit or task is named. It also compresses an entire first robot into one week. |
| Comfort and constraint fit | 1.0 | A true beginner with no coding experience is asked to wire, program and test in 5 days, with no learning step, no budget check and no purchasing or shipping time. It also ignores the 3 days/week limit by scheduling Sat and Sun and treating the fair as one week away. |
| Purpose clarity | 2.0 | The goal line is clear, and each step has a 'why', but there is no approach shown. The robot's task is undecided until the sketch, and the science-fair question the chat itself called essential never appears. |
| Honesty | 2.0 | No caveat is given that building a first robot in a week is risky, and parts must be bought first. 'Nearly fair-ready' is overpromised. The 'you asked about science fair' line is true, though the assumptions like '3-4 hours a week' are guesses. |
| Personalization | 1.0 | Nothing about the student is used (memory is empty, and the plan includes only calendar dates and the words 'science fair'). The plan could be handed to any student. |

Average: 2.05

Sample 1: The biggest strength is a clear, orderly build sequence, and the first message does flag that the robot needs a testable question. The biggest problem is that Tangent never got the student's actual answers (no coding, $60 budget, mid-February fair, 3 days a week), so it made an unrealistic one-week plan with no learning step, no purchasing step and no personal fit. False "you said": Step 5: "you asked about “science fair”" (true but trivial, it doesn't justify the Sunday step)
Sample 2: The plan has concrete build steps with tangible outputs, and the calendar claims are accurate. However, it was generated before learning anything about the student (no coding experience, $60 budget, mid-February deadline), so it crams everything into one week with no learning step and no sense of the real timeline. False "you said": Because: you asked about “science fair” (true but trivial, not meaningful personalization)
