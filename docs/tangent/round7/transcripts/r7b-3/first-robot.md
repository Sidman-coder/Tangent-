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

**Tangent:** A science fair robot is a fun build, and the best ones start with a clear question the robot can test, not just a cool machine. I'll ask you a few things so I can plan this around you.  
  
What should the robot actually do, and what science question is it testing?  
  
When is the fair, and does it have grade level or rule limits I should know about?

**Student:** I'm not totally sure what counts as a "question" yet. I was thinking a little robot that follows a line or avoids walls, maybe?  
  
The fair is in mid-February. I don't know about rules yet, I'll have to check with my teacher.

**Tangent:** Line-following or wall-avoiding both work fine as a first robot, and the science question can come straight out of that.  
  
Have you coded or built anything with electronics before, even a small project? (Nothing yet, total beginner / Some block coding or Scratch / Written code in Python or C++ / Built circuits or used an Arduino or micro:bit)  
  
What hardware do you already have, or can borrow from school? (Nothing yet / A micro:bit or Arduino kit / Basic parts from a school kit / A premade robot kit, or something else)

**Student:** Nothing yet, total beginner. I don't have any hardware, and I don't know if my school has kits to borrow. I'd have to ask.

**Tangent:** Mid-February gives us about eleven weeks, which is plenty for a first robot.  
  
How many hours a week can you realistically put into this, and which days are already packed?  
  
Is there anyone who could help you along the way, like a parent, a teacher, or a robotics club? (A parent who's handy with tech / A teacher or science club advisor / A friend who's into coding / Nobody yet, or something else)

**Student:** About 3 days a week for 45 minutes, plus some time on weekends. Weekdays are mostly fine, I just have practice on Tuesdays.  
  
My dad's pretty handy with tools, and he can help with the drill and screwdriver stuff. I don't think he knows much about coding though.

**Tangent:** Mid-February gives us about eleven weeks, which is plenty for a first build.  
  
When the judges walk up, what would make you feel the project went well? (It works reliably on the day / I can explain how it works clearly / I learned something I didn't expect / It places well, or something else)

**Student:** It works reliably on the day, and I can explain how it works without freezing up. Learning something new would be a bonus.

**Tangent:** Mid-February gives us about eleven weeks, which is plenty if we start with the basics.  
  
I think I have what I need. Here's what I'll build for you:  
- Round 1 is about one week: learn the basics of a microcontroller and make an LED blink and read one sensor.  
- We'll pick a simple testable question once you check the rules with your teacher.  
- Each session stays at 45 minutes, with the weekend time saved for hands-on testing.  
  
Anything else I should know?

**Student:** Nope, looks good. Thanks!

*Questions asked: 7. Planned because: go after Ready.*

## Plan

```
Goal line: A first robot that works reliably at the mid-February science fair, and I can explain it
Approach: Start with the basics before any real building: get a microcontroller blinking an LED, then reading one sensor, since a line-follower or wall-avoider is just a sensor feeding code that drives a motor. Once you've checked the rules with your teacher, we turn your idea into a simple, testable question, then build around it and run repeated trials so your results can be trusted. No guarantee it'll run flawlessly on fair day, but a robot that does one task, tested many times, is the most reliable path for a first-timer.

Round 1 steps:
1. Learn what a microcontroller does (today at 6:30 PM)
   Why it matters: Since you said "Nothing yet, total beginner", we start with what the board is and how code reaches it before touching any parts.
   Since you said / Because: (none)
   You'll have: a plain-words sketch of how a board, code and parts connect
   If-then: Monday at 6:30 PM: learn what a microcontroller does.
2. Make an LED blink (Thu, Dec 3 at 6:30 PM)
   Why it matters: A blinking LED is the smallest working project, and it proves your code, board and wiring all talk to each other.
   Since you said / Because: (none)
   You'll have: an LED blinking from code you wrote
   If-then: Thursday at 6:30 PM: make an LED blink.
3. Read one sensor's values (Sun, Dec 6 at 9:30 AM)
   Why it matters: Reading a sensor is the first step toward your line-follower or wall-avoider idea, and Sunday's open time suits hands-on testing.
   Since you said / Because: (none)
   You'll have: live sensor readings printed on your screen
   If-then: Sunday at 9:30 AM: read one sensor's values.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- Spread from today to Sun, Dec 6
- Your goal runs to Sun, Jan 31; later rounds cover the rest
- Everything lands before your fair (Feb 1)
- Built from your answers above
- Starting from the idea stage
- Working on your own, with check-ins you can share with a teacher
- Standard milestones: idea, research, build, write-up, practice
- 45-minute sessions, with weekend time saved for hands-on testing
- Starting with a beginner board like Arduino or micro:bit, since you have no hardware yet

What I used about you: (nothing)

Calendar tasks the plan would add (date, time, title, notes):
- 2026-11-30 18:30 Learn what a microcontroller does
    Watch a short beginner video on what a microcontroller is, then write a plain-words sketch of how the board, the code and the parts connect. | YOU'LL HAVE: a plain-words sketch of how a board, code and parts connect | WHEN: Monday at 6:30 PM: learn what a microcontroller does. | WHY: Since you said "Nothing yet, total beginner", we start with what the board is and how code reaches it before touchi
- 2026-12-03 18:30 Make an LED blink
    Wire one LED to the board with a resistor, upload a blink sketch you type yourself, and change the blink speed to confirm your code controls it. | YOU'LL HAVE: an LED blinking from code you wrote | WHEN: Thursday at 6:30 PM: make an LED blink. | WHY: A blinking LED is the smallest working project, and it proves your code, board and wiring all talk to each other.
- 2026-12-06 09:30 Read one sensor's values
    Wire a single sensor such as a light sensor or potentiometer to an analog pin, then write code that prints its readings to the serial monitor and watch them change as you move it. | YOU'LL HAVE: live sensor readings printed on your screen | WHEN: Sunday at 9:30 AM: read one sensor's values. | WHY: Reading a sensor is the first step toward your line-follower or wall-avoider idea, and Sunday's open 
```

## Cost

Discovery $0.0041 · web lookup $0.0000 · plan $0.0367 · (eval only: sim $0.0006, judge $0.0537)

## Code checks

- PASS plan made: 3 brief steps, 3 tasks
- PASS ≤12 questions: 7 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 1 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 3.0 | Friendly and encouraging, but it repeats the "Mid-February gives us about eleven weeks" line three times, which sounds canned. |
| Question relevance | 3.0 | Questions on experience, hardware, time and support were useful, but it never asked about budget, which decides what hardware can be bought. |
| Choice vs open | 3.5 | Later questions gave quick options, but the opening open question about a "science question" confused the student, and the choice lists were fairly generic. |
| Interview feel (inverted: 5 = not an interview) | 3.0 | Four turns with two stacked questions each, plus a vague "what makes it go well" question, felt somewhat like a form. |
| Sufficiency timing | 3.0 | It stopped without knowing the budget or how the student would get a board, yet asked a success-criteria question the plan barely used. |
| Plan specificity | 3.5 | Steps name concrete actions and outputs: wire an LED with a resistor, type a blink sketch, print sensor readings to the serial monitor. |
| Comfort and constraint fit | 2.5 | The student has no hardware, but the LED step is Thursday and the sensor step is Sunday, with no step to get a board or parts. The $60 budget and dad's tools go unused. Tuesday practice and the 45-minute sessions are respected. |
| Purpose clarity | 4.0 | The goal line is clear, and the approach explains that a line-follower is a sensor feeding code that drives a motor, so each step visibly builds toward it. |
| Honesty | 3.5 | It gives a fair no-guarantee caveat, but the assumptions say the goal runs to Jan 31 and the fair is Feb 1, which conflicts with the stated mid-February date. "Working on your own" also contradicts the student's mention of their dad. |
| Personalization | 3.0 | It uses the beginner status, the line-follower and wall-avoider idea, and Tuesday practice, but "What I used about you" is empty and the plan ignores the budget, dad's tools and the success goal. |

Average: 3.20

Sample 1: The plan has concrete, beginner-appropriate steps that clearly build toward a line-follower or wall-avoider. But it never asks about budget or plans how to get a board and parts before the Thursday wiring step, and it states the fair date wrongly as Feb 1. False "you said": "Working on your own, with check-ins you can share with a teacher" (assumption contradicts that the student's dad is helping; the teacher check-ins were never discussed) | "Everything lands before your fair (Feb 1)" (the fair is mid-February, not Feb 1)
Sample 2: The plan is coherent for a total beginner, with a clear progression and concrete early steps, and it is honest about reliability. It never asked about budget or planned how to get hardware, so the Thursday step may not be doable, and it ignored what the student said about their dad and budget.
