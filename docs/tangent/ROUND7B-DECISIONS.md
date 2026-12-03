# Round 7b decisions

Choices made in the unattended run. Newest at the bottom of each fix.

## FIX 1
- B1. homeRoute is unchanged (its tests pin it). The new rules sit on top, in `lib/pipeline/goal-talk.ts`, used by `routeMessage`, so Home, Capture, project and step chats and the palette all get them.
- B2. "Explicit date" means a day or a clock time (Friday, Dec 11, 12/11, tomorrow, 3pm, "in 5 days"). "March" or "next week" alone isn't one, so "I have a chem test next week" talks first.
- B3. A dated to-do stays a quick capture, even for a test ("chem quiz friday"): the date is said.
- B4. A long-range goal typed with the "Enter starts a Tangent" hint showing ("get into MIT") still opens Tangents. It's a separate, labelled feature and not the old card; changing it would be a UI change.
- B5. The goal check (`isGoalMessage`) covers: an exam with no date, "I want to…", "I need to… (a big thing)", "help me…", "plan…", "study for X", bare goals ("college apps"). One errand ("I want to buy milk") stays a to-do.
- B6. A typed reply under the plan offer: a detail starts the questions with that detail kept; a question keeps talking; "no thanks" ends the offer; "cool" keeps it. A command, an errand, a dated to-do ("dentist Fri 3pm") or a new unrelated goal leaves the conversation (`lib/conversation/continue.ts`).
- B7. If the browser forgets the pending question (a reload), the goal and answers are read back from the talk itself.
- B8. "delete all my tasks" typed in the middle of the questions is still the confirm card.
- B9. Home's AI router can still hear a "new plan" the word rules missed. On Home that is now talked about first. Words with a clock time keep today's path, so "study … Thursday at 4pm for 45 minutes" still saves.
- B10. The ⌘K Add sheet has no room for a talk, so a goal or a new project carries on at Home, the same as the palette's typed box already did. No UI changed.
- B11. What old code remains, and why: slot cards (`lib/context/grill.ts`, `SlotQuestionCard`) still serve "grill me" and adding to a picked existing project; the three-question card (`clarifyQuestions` in understand.ts) still serves Calendar's day chat and voice, which have no conversation to continue.

## FIX 2
- B12. Root cause: the model could mark a must-have "assume", and a turn with no questions went straight to Ready. Code now counts: a big goal needs 6 asked questions and every must-have filled or skipped.
- B13. Two new domains in `config/discovery.json` (business, college), and tighter hints ("act" no longer matches any sentence with the word; "+" hints need all their words).
- B14. "Never invent specifics" covers made-up counts of things ("the six venues"), amounts and proper names that nobody said. Known tools (Khan Academy, Canva) are allowed. A made-up detail is made general, not dropped, so a plan never loses a step.
- B15. What they said but the first round doesn't use is kept in one line of the approach ("Kept from what you said: … Coming in later rounds: …"). No UI change.
- B16. The plan writer's own step titles and notes get the same treatment (`generaliseTasks`).

## FIX 3
- B17. Two facts merge when one's meaning words sit inside the other's and no number, day, part of day, before/after or "not" differs (`lib/student/same-fact.ts`). Same project only. Nothing already saved is merged or deleted.
- B18. A merge keeps whichever wording says more; a fact typed in Settings is never reworded; a guess never updates a said fact.
- B19. Discovery saves its facts one at a time. Saved together, two wordings each looked before the other existed, and both were kept.
- B20. Talk replies get a fact only if it shares the topic, or is about time, energy or comfort (`lib/student/talk-facts.ts`). Stored goals, Paths goals and the old-talk summary are filtered the same way. The list of projects under way stays (needed to spot overlap), with a prompt rule not to tie the answer to another goal.
- B21. "What are my goals?", "what should I work on?" and the like still see everything.

## FIX 4
- B22. Three new gate checks: the why only restates the step, the why is about another step or nothing in the plan, or it calls a day free that isn't the step's own day. The check compares with the placed date, again after the calendar moves a step.
- B23. A step that still fails only because of its why after 2 rewrites keeps its place. It gets a plain why: "Comes before “<next step>”, which uses it." when the two share their subject, else "One step toward your goal: <goal>."
- B24. "This step gets you …" is gone from the code, not only from the AI's answers: our own fallback wrote it.
- B25. The "doesn't match" check is careful on purpose. It passes a why about a day, a saved fact or the goal. It only rejects when at least half of the why's words belong to another step, or none of them belong anywhere in the plan.
- B26. Evidence: run over the 170 real whys in the Round 7 results files, the new checks flagged 9, all of them "This step gets you …" lines. Two good whys were flagged at first, and both checks were narrowed.
