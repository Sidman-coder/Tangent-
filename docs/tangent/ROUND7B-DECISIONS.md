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
