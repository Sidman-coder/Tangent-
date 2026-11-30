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

**Tangent:** A robot for the science fair is a fun build, and it's a good one to start early because the parts and the testing eat more time than you'd think. I'll ask you a few things so I can plan this around you.  
  
When is the fair and judging, so I know how much runway we have?

**Student:** mid-February. I don't know the exact day yet, but it's the middle of the month.

**Tangent:** Mid-February gives us a good runway, about eleven weeks from now, so we can build in stages and not panic at the end.  
  
Have you built or coded anything with electronics before, even a small project? (Nothing yet, starting fresh / Some Scratch or basic coding / Built a circuit or used an Arduino before / Built a robot before)

**Student:** Nothing yet, starting fresh. I've never coded before either.

**Tangent:** Mid-February gives us about eleven weeks, and starting fresh on both code and electronics is totally workable if we pace it.  
  
Do you already have an Arduino-type kit or any parts, or will we need to figure out sourcing and a budget? (I have a kit already / I have a few loose parts / Nothing yet, need to budget and buy, or something else)

**Student:** Nothing yet, I need to budget and buy. I've got about $60 to spend.

**Tangent:** Mid-February with zero coding and zero electronics, and a $60 budget. That's tight but workable if we keep the first robot simple.  
  
Is there anyone around who could help you, like a parent, a teacher, or a robotics club? (A parent who can help with tools or setup / A teacher or school club / Nobody, I'd be doing it solo, or something else)  
  
Does your fair have rules on electronics or batteries, and what grade are you in?

**Student:** I'm in 9th grade. My dad can help with tools and stuff on weekends, but he doesn't know anything about coding. I'm not sure about the fair rules on batteries yet, I'll have to check.

**Tangent:** Ninth grade, zero coding, $60, and your dad good with tools on weekends. That's a workable start, and starting from scratch just means we build the basics in order.  
  
When the judges walk up, what would make you feel the project worked for you? (It reliably does its one task at the demo / I understand how it works and can explain it clearly / I learned to code, even if the robot is simple / I get a good placement or award, or something else)

**Student:** I think it's that it reliably does its one task at the demo, and I can explain how it works without freezing up. Getting a good award would be nice, but I'd rather it actually work.

*Questions asked: 6. Planned because: discovery unavailable.*

## Plan

```
Goal line: Build my first robot for the science fair: it reliably does one task and I can explain it
Approach: Pick one simple task for the robot, like stopping before it hits a wall, so it ties to a testable question. Learn just enough Arduino to get one sensor and one motor working on the bench, then build the chassis with your dad on weekends and run documented trials. Honest caveat: I don't know the exact fair day or the battery rules yet, and your first build might fail a trial. But a small robot with logged tests and notes on what broke is the most reliable way to get a demo that works and an explanation you won't freeze on.

Round 1 steps:
1. Pick the robot's one task (Mon afternoon)
   Why it matters: You said success is a robot that reliably does one task, so locking one simple task now keeps the build small enough to finish.
   Since you said / Because: you said “reliably does its one task at the demo”
   You'll have: a one-sentence task and a testable question
   If-then: Monday at 3:30 PM: write one-sentence robot task.
2. Price an Arduino kit under $60 (Wed afternoon)
   Why it matters: You told us you've got nothing yet and about $60, so we check what a kit, motor driver and battery pack cost before buying anything.
   Since you said / Because: you said you have about $60 to spend on parts and your dad can help with tools on weekends
   You'll have: a shopping list totaling under $60
   If-then: Wednesday at 3:30 PM: price Arduino kit under $60.
3. Check fair rules on batteries (Thu afternoon)
   Why it matters: You weren't sure about battery rules, and a rule surprise in February could force a rebuild, so we find out now.
   Since you said / Because: you said “not sure about the fair rules on batteries”
   You'll have: a note of the fair's electronics and battery rules
   If-then: Thursday at 3:30 PM: check fair battery rules.
4. Try blinking an LED with code (Sat morning)
   Why it matters: You're starting from zero on coding, so a small 15-minute try with the Arduino tutorial gets you comfortable before the robot parts.
   Since you said / Because: (none)
   You'll have: a blinking LED and your first uploaded program
   If-then: Saturday at 9:30 AM: blink an LED with code.
5. Sketch the chassis with your dad (Sun morning)
   Why it matters: Your dad can help with tools on weekends, so Sunday is the day to plan the body, wheel layout and part placement.
   Since you said / Because: you said you have about $60 to spend on parts and your dad can help with tools on weekends
   You'll have: a labeled chassis sketch and a parts-to-tools list
   If-then: Sunday at 9:30 AM: sketch the chassis with Dad.

What I assumed:
- Here's round 1: your first week of steps. When you finish them, Tangent plans the next round from how they went.
- Spread from today to Sun, Dec 6
- Your goal runs to Mon, Feb 1; later rounds cover the rest
- Built from your answers above
- About 3–4 hours a week to start; tell me if that’s too much
- Working on your own, with check-ins you can share with a teacher
- Mid-February fair, so I'm planning around about 10 weeks, with the first 5 sessions here
- About 45 minutes per session
- Starter Arduino kit around $35 to $40, leaving a cushion inside your $60
- Simple obstacle-avoiding rover as the default, until you pick your own task

What I used about you: You have about $60 to spend on parts and your dad can help with tools on weekends; You're starting from zero on both electronics and coding, so we'll begin with the basics

Calendar tasks the plan would add (date, time, title, notes):
- 2026-11-30 15:30 Write one-sentence robot task
    Pick one simple task the robot can do reliably, such as driving to a line and stopping or avoiding a wall, and write it as one testable sentence. | YOU'LL HAVE: a one-sentence task and a testable question | WHEN: Monday at 3:30 PM: write one-sentence robot task. | WHY: You said success is a robot that reliably does one task, so locking one simple task now keeps the build small enough to finish. | 
- 2026-12-02 15:30 Price Arduino kit under $60
    List a basic Arduino starter kit, a motor driver and a battery pack, then compare prices from two sellers to keep the total under $60. | YOU'LL HAVE: a shopping list totaling under $60 | WHEN: Wednesday at 3:30 PM: price Arduino kit under $60. | WHY: You told us you've got nothing yet and about $60, so we check what a kit, motor driver and battery pack cost before buying anything. | BECAUSE: you s
- 2026-12-03 15:30 Check fair battery rules
    Find the science fair's official rules on electronics and batteries, then write down any limits on battery type, voltage or safety requirements. | YOU'LL HAVE: a note of the fair's electronics and battery rules | WHEN: Thursday at 3:30 PM: check fair battery rules. | WHY: You weren't sure about battery rules, and a rule surprise in February could force a rebuild, so we find out now. | BECAUSE: you
- 2026-12-05 09:30 Blink an LED with code
    Follow the Arduino Blink tutorial to write and upload your first program that turns an LED on and off every second, so you learn the basic upload workflow before any robot parts arrive. | YOU'LL HAVE: a blinking LED and your first uploaded program | WHEN: Saturday at 9:30 AM: blink an LED with code. | WHY: You're starting from zero on coding, so a small 15-minute try with the Arduino tutorial gets
- 2026-12-06 09:30 Sketch the chassis with Dad
    Sit down with your dad to draw a labeled sketch of the robot body, wheel layout and where the motors, battery and board will sit, then list the tools you'll need for building it. | YOU'LL HAVE: a labeled chassis sketch and a parts-to-tools list | WHEN: Sunday at 9:30 AM: sketch the chassis with Dad. | WHY: Your dad can help with tools on weekends, so Sunday is the day to plan the body, wheel layou
```

## Cost

Discovery $0.0047 · web lookup $0.0000 · plan $0.0276 · (eval only: sim $0.0005, judge $0.0377)

## Code checks

- PASS plan made: 5 brief steps, 5 tasks
- PASS ≤12 questions: 6 asked
- PASS 0 banned generic steps: none
- PASS 0 false 'you said' lines: 4 checked

## Judge (Sonnet)

| Dimension | Score | Note |
|---|---|---|
| Warmth and natural voice | 3.5 | Friendly and encouraging, but each turn re-summarizes the same 'mid-February, zero coding, $60' line, which gets repetitive and slightly formulaic. |
| Question relevance | 3.0 | Timeline, experience, budget and success definition were all useful, but the help question was bundled with a rules/grade question and never asked about the robot idea or weekly time, which would change the plan. |
| Choice vs open | 4.0 | Offered quick multiple-choice options for experience, kit and help, and the success question suited an option list, though the options were sometimes a bit leading. |
| Interview feel (inverted: 5 = not an interview) | 3.0 | Five turns, one with a double question and a recap each time; it edges toward a form, though the replies stay conversational. |
| Sufficiency timing | 3.0 | Reasonable stopping point, but it never asked about weekly time or what kind of robot the student wanted, and it asked a stacked question mid-way. |
| Plan specificity | 4.0 | Steps have real outputs (shopping list under $60, rules note, blinking LED, labeled chassis sketch), though 'pick the task' and 'price a kit' are mildly generic. |
| Comfort and constraint fit | 3.5 | Beginner coding gets a learning step and the budget and dad's weekend help are respected, but the 15-minute blink step on a 45-minute slot and the Sunday sketch are fine while no weekday-vs-weekend time was actually asked, so the schedule is guessed. |
| Purpose clarity | 4.0 | The goal line and approach are clear (one task, sensor and motor on the bench, chassis, logged trials) and each step links to the demo and explanation. |
| Honesty | 3.0 | Caveats about unknown fair date, battery rules and possible failed trials are honest, but the step 2 and 5 'you said' lines attach the dad/tools fact to a pricing step where it is irrelevant, step 4 has no real 'you said', and step 1 says 'you said success is...' which is true. |
| Personalization | 4.0 | Uses $60 budget, dad's weekend tool help, zero coding and the reliable-demo goal; it could not be swapped wholesale, though the student's line-follower/wall-avoid idea was never drawn out. |

Average: 3.50

Sample 1: The plan is concrete and beginner-appropriate, with honest caveats and good use of the budget, dad's help and zero-coding starting point. The main problems are that Tangent never asked about the robot idea or weekly time, and that some 'you said' lines are padded with irrelevant facts. False "you said": Step 2 'you said you have about $60 to spend on parts and your dad can help with tools on weekends' (the dad part is irrelevant to pricing a kit) | Step 5 'you said you have about $60 to spend on parts and your dad can help with tools on weekends' (the budget is irrelevant to sketching a chassis)
Sample 2: The plan is strong at fitting a true beginner: concrete starter steps, a coding warm-up before any hardware, the budget and dad's weekend help respected, and an honest caveat that the first build might fail. The main problems are sloppy attribution lines (recycled 'you said' text that doesn't fit the step), small inconsistencies (10 vs 11 weeks, 15 vs 45 minutes, an invented teacher check-in), and not asking about weekly time or the robot idea. False "you said": Step 2 Because: "you said you have about $60 to spend on parts and your dad can help with tools on weekends" (the dad part is irrelevant to pricing a kit) | Step 5 Because: "you said you have about $60 to spend on parts and your dad can help with tools on weekends" (the budget part is irrelevant to sketching a chassis)
