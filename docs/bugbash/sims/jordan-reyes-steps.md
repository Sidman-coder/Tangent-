# jordan-reyes-s8k step log (bug bash)

Run: bug bash Phase 2 user simulation, headless Chromium 390x844 (phone), production build on bugbash/beta-1 (:3004) rebuilt with B26-B29, account B ("Bea", signed in by storageState).
Profile: docs/bugbash/sims/profiles/jordan-reyes-s8k.md (from the 2026-11-18 run, commit 65dc938).
Task: "Add something from your week that you need to get ready for, get Tangent to plan it into your calendar, save the plan, then mark the first step done and tell Tangent how it went."
Step cap: 15. Account B is a test account; anything earlier runs left on it (Sam's "Algebra test") is a test artifact.

## Step 1 — Home

```json
{"action": "I tap the 'What do you want to add?' box and type 'Start Environmental Club - need a faculty sponsor, 5 signatures and a meeting room by January'. I leave 'Goes to' on Auto and tap Add. I almost tap 'Say it' instead, but I'm not walking anywhere and I don't know if the mic will ask for permission.", "clarityLevel": "High", "doubtDetected": true, "reason": "The add box sits right at the top, so I know where to start. I'm not sure what 'Goes to: Auto' will do with a club thing, whether it goes to School, Projects or Personal, but I'm not going to mess with it. The Algebra test card says Fri 3:30 PM, which is right in practice. It's not my plan yet, but it caught my eye.", "abandoned": false, "estimatedTimeSeconds": 25, "emotionalState": "This is easy. There's one box and one button, which is what I want. The 3:30 PM on that test card bugs me a bit, because that's practice, and if Tangent puts stuff at that time I'm out.", "memory": "I just opened Tangent and there's a box at the top to add stuff, so I'm dumping the Environmental Club in there: sponsor, 5 signatures, room by January. I left it on Auto and I'm not sure where it'll file it, School or Projects. There's already an Algebra test card set for Friday 3:30, right when I'm at practice, so I'm watching whether this thing knows I have soccer 3:30-5:30 every weekday. I want to see an actual plan with times next, not a bunch of questions."}
```

## Step 2 — Draft plan ("Planning with Tangent", Brief tab), about 20 s after Add

Note (orchestrator, factual): the add was routed to planning and showed a 5-step draft with Confirm / Edit / Discard (`jordan-reyes-step2.png`). Account B has never been told about soccer: Home shows "Setup: 1 step left", and Jordan's profile lists "assumes soccer practice is known without being told" as a wrong assumption. The plan placed steps at Tue and Wed 3:30 PM, Fri 4:30 PM and Sat 9:30 AM, and its Why lines call Tue and Wed "free". While it was planning, the disabled "Reply to Tangent" box still held the sent words (seen in the step-2 read before the plan arrived); it was empty once the plan showed.

```json
{"action": "I check the times first: Sunday 9:30 AM is fine, but Tuesday 3:30, Wednesday 3:30 and Friday 4:30 are all during practice, and Saturday 9:30 AM is when I have games. I don't tap Confirm. I hit Back to Today and leave.", "clarityLevel": "High", "doubtDetected": true, "reason": "The plan is easy to read and the times are right there, and that's the problem. Four of the five steps land on soccer: three during weekday practice and one on Saturday morning game time. It even says Tuesday and Wednesday are 'free', so it clearly has no idea about my schedule. One step during practice is enough for me to stop trusting it.", "abandoned": true, "estimatedTimeSeconds": 12, "emotionalState": "I'm annoyed. It says 'Tuesday is free' and 'Wednesday is free' when that's literally practice, and then it puts the room form on Saturday morning when I have a game. If it can't get my week right, I'm not putting this in my calendar.", "memory": "I typed in the Environmental Club thing and it thought for a bit, then gave me a clean 5-step list with real times, which is what I wanted. But it put asking teachers, the pitch and the signatures all at 3:30-4:30 on weekdays, right when I'm at practice, and the room form on Saturday morning during my game. It kept saying those days are 'free', so it doesn't know about soccer at all. The Sunday checklist step was fine, but I'm not confirming a plan that's mostly wrong, so I'm out."}
```

**Stop reason:** abandoned at step 2.
