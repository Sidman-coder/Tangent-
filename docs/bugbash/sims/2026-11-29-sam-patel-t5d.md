# Simulation report — Sam Patel (sam-patel-t5d), 9th-grade freshman who procrastinates, end user

**Task:** Add something from your week that you need to get ready for, get Tangent to plan it into your calendar, save the plan, then mark the first step done and tell Tangent how it went.
**Result:** Abandoned (at step 7)
**Steps:** 7 · **Total estimated time:** 80 s

## Step-by-step walkthrough
| # | Screen | Action | Clarity | Doubt |
|---|--------|--------|---------|-------|
| 1 | Home, "One question" sheet open over it | Types "assignments", taps Answer to clear the popup | High | Yes |
| 2 | "One question" sheet after Answer ("No problem. Tangent will leave that one.") | Taps Done to close the sheet | Medium | Yes |
| 3 | Home (empty Today, capture box) | Types "algebra test friday" in "Type or say anything…", taps Add | High | Yes |
| 4 | Home after capture (task card "Algebra test", Fri Dec 4 3:30 PM) | Taps the card title to look for the plan | Medium | Yes |
| 5 | Task sheet "Algebra test" | Skims, avoids Done, types "plan this" in the Ask box | Medium | Yes |
| 6 | Task sheet, reply to "plan this" (plan in words, "Want me to?") | Types "yes" | Medium | Yes |
| 7 | Task sheet, reply to "yes": "What did you mean?" | Looks for sessions, finds none, closes the app (abandons) | Low | Yes |

## Per-screen detail

### Step 1 — Home, "One question" sheet open over it
- **Action & thinking:** I type "assignments" and tap Answer so the popup goes away and I can reach the add box behind it. The question is short and gives three choices, so one word feels like enough.
- **Clarity:** High · **Doubt:** Yes · **Time:** 8s
- **Emotional state:** A bit weirded out that it says I told it things slip my mind, because I don't remember that. The question is easy and doesn't ask for anything private, so I just knock it out. A little annoyed that it covers the screen when I came here to add something.
- **Accumulated memory:** "I opened the app and a popup asked what I forget most. I typed 'assignments' because that's why I get zeros. I still need to find where to put my thing for this week. I think it's the 'Type or say anything' box. I hope it doesn't keep throwing questions at me."

*(The "you said things slip my mind" wording likely comes from earlier test data on this account. That is noise, not a product finding.)*

### Step 2 — "One question" sheet after Answer
- **Action & thinking:** I see my "assignments" bubble, then "No problem. Tangent will leave that one." For a second I'm confused, then I tap Done because it's the only thing to tap.
- **Clarity:** Medium · **Doubt:** Yes · **Time:** 6s
- **Emotional state:** Weird. I answered and it talks like I said no. It's not enough to make me quit, but now I'm less sure this thing listens to me.
- **Accumulated memory:** It changes from "I answered a quick question" to "did it even keep my answer?" "It said it would 'leave that one' like I skipped. Whatever. If another popup shows up I'm gonna be annoyed."

*(Factual: the answer was dropped as vague. This is logged and fixed as B26 in 90a708b, but that fix is not in this build.)*

### Step 3 — Home (empty Today, capture box)
- **Action & thinking:** I ignore "Finish setup" and the bell, tap "Type or say anything…", type "algebra test friday" and tap the arrow. The box says "Say what's coming up above and I'll plan it", so I know this is the place. I leave "Goes to: Auto" alone because I don't understand it.
- **Clarity:** High · **Doubt:** Yes · **Time:** 12s
- **Emotional state:** Finally, no popup, just the box. It says it'll plan it, so I'm testing whether it actually does anything or just asks me more questions.
- **Accumulated memory:** I'm still unsure about the first answer. Now I've typed my thing. "'Setup: 1 step left' is nagging me and I'm ignoring it. If this asks me ten questions back I'm probably out."

### Step 4 — Home after the capture (task card "Algebra test", Fri Dec 4 3:30 PM)
- **Action & thinking:** I see "Algebra test" with "Next up" and Friday 3:30 PM, so it saved. There's no plan and no reply, so I tap the title to see if the plan is inside. I never said 3:30 and don't know where that time came from.
- **Clarity:** Medium · **Doubt:** Yes · **Time:** 8s
- **Emotional state:** Relieved that my lazy three words turned into a real item with no follow-up questions. But it's oddly quiet: no "here's your plan", and the top still says "Nothing planned today". I'm not sure it did the part I needed.
- **Accumulated memory:** First trust gain: "it actually worked". But the promise of "I'll plan it" is still open. "If tapping doesn't show me a plan, I don't know where else to look."

*(Factual: this screen was read 20 s after Add, and the capture receipt had already disappeared after 9 s. A real student would have seen the receipt briefly, so "no reply" is partly a timing artifact. The server log confirms that the task was saved and no plan was offered.)*

### Step 5 — Task sheet "Algebra test"
- **Action & thinking:** I skim and skip most of the long text. I see "FIRST STEP" and "2 sessions of 40 min", but there's no save button and nothing puts those sessions on my calendar. I won't tap the big purple Done because it might mark the whole test done. I type "plan this" in the ask box.
- **Clarity:** Medium · **Doubt:** Yes · **Time:** 20s
- **Emotional state:** The plan was hiding in here, which is kind of nice, but it's a wall of text and nothing is saved or on my calendar. The Done button makes me nervous, as if I'd be saying I already took the test.
- **Accumulated memory:** It moves from "where's the plan?" to "there's a plan, but it isn't real yet". "The only big button is Done, which I'm scared will finish the whole test. I'm hoping 'plan this' puts the sessions on the calendar, because otherwise I don't know what to tap."

*(Factual: the sheet shows raw machine dates: Goal "…on Friday, 2026-12-04 at 15:30." and Time "DUE: 2026-12-04 15:30".)*

### Step 6 — Task sheet, reply to "plan this"
- **Action & thinking:** I skim three bullets for tonight, Wednesday and Thursday, then see "I can add these as study sessions with deadlines. Want me to?" The next tap is obvious, so I type "yes".
- **Clarity:** Medium · **Doubt:** Yes · **Time:** 18s
- **Emotional state:** Relieved that the days make sense to me and the Thursday one is only 15 min, which seems doable. Impatient that it's more text and it's asking me instead of just doing it.
- **Accumulated memory:** Peak hope. It understood the test and gave me days. "I said yes. If they don't show up on my calendar after this, I'm out."

*(Factual: the server routed this as "plan task" and then ran the Gmail/Canvas/Calendar agent tool loop. It returned a text reply and no draft plan was created.)*

### Step 7 — Task sheet, reply to "yes": "What did you mean?" (ABANDONED)
- **Action & thinking:** I read "What did you mean?" under my "yes" and look around for the study sessions. They're not there and nothing new appears anywhere. I don't type again, I don't tap Done because I still think it might delete my test, and I close the app.
- **Clarity:** Low · **Doubt:** Yes · **Time:** 8s
- **Emotional state:** Annoyed and a bit insulted. It asked me a yes or no question, I said yes, and it acts like I'm the confusing one. I'm not typing a paragraph to get it to do what it already offered.
- **Accumulated memory:** It collapses into a verdict: "It's just like my parents asking me things and then not listening." Both times Tangent asked me something (step 2 and step 7), it seemed to ignore my answer.

*(Factual: "yes" was routed as "add task" and nothing was saved.)*

## Synthesis
- **Highest friction point:** Step 5 to step 7, the task sheet. Saving the plan is the core of the task, and it has no visible path. The plan shows as read-only text with no Save. "plan this" returns a text offer instead of a draft plan that can be saved. Then the natural answer "yes" goes to the add-task route and gets "What did you mean?". Each step looked like progress, but none of them saved anything.
- **Highest emotional friction point:** Step 7. Tangent asked a yes/no question and then didn't understand "yes". Sam had already seen his first answer dropped at step 2, so this repeat confirmed his fear that the app doesn't listen, and that cost the trust he had gained at step 4.
- **Final decision:** Abandons at step 7 on the task sheet, after "What did you mean?". The plan was never saved, no first step was marked done, and the check-in never happened. Sam had set this exit condition himself at step 6.
- **Emotional summary:** I didn't even get to start before it asked me a question, and when I answered it acted like I'd skipped. Weird, but fine. Then I typed three lazy words and it made a real test card, and that was honestly the best moment, because I thought maybe this app gets me. But it said it would plan it and it didn't. The plan was hidden inside the card as a big block of text with a scary Done button, and I couldn't tell if that button meant I'd already taken the test. I asked it to plan, it asked "want me to?", I said yes, and it asked what I meant. Twice it asked me something and ignored my answer. That's my parents, not something I want on my phone. I'm out.
- **Detected risks:**
  - Short answers like "assignments" and "yes" get dropped or misread. That hits this profile hardest, because he assumes one word is enough and won't retype.
  - The capture box promises "I'll plan it", but capture only creates a task. The gap between promise and result shows up in the first minute, while trust is still low.
  - There is no Save or "put on calendar" control for the plan inside the task sheet, so the student can't finish the job without chat working perfectly.
  - The large "Done" on the task sheet is ambiguous (first step or whole test?). Students like Sam avoid it, which also blocks the "mark the first step done" part of the flow.
  - Raw machine dates ("2026-12-04 15:30") and an unexplained 3:30 PM default time make the plan look less trustworthy.
  - The daily "One question" sheet covers Home before the student can do what they came for. For someone who gives up quickly, this uses up patience before the main task even starts.
  - The confirmation receipt after capture is short-lived (9 s). A distracted student may miss it and conclude that nothing happened.
- **Structural insight:** The flow relies on conversation where it needs controls. Every important change in state (answer kept, plan created, plan saved, step done) depends on Tangent parsing a free-text reply correctly, and the screen never shows a button for that action. For a student with low tolerance for ambiguity, a single misparse ends the session. Against the profile's Tangent-specific checks:
  - **Context:** Tangent used "algebra test friday" well (right date, sensible sessions). It discarded "assignments" and "yes".
  - **Different from generic apps:** Turning three words into a dated item plus a study plan was a real advantage over Todoist or a paper planner, and it was the one moment that earned trust.
  - **Follow-through:** Never reached. No step was done and no check-in happened.
  - **Trust:** Nothing asked for private details. But Sam was never told what was stored, and the "you said things slip my mind" line made him wonder what it remembers about him.
- **Fix this first:** On the task sheet, make "plan this" (and the sheet's own plan) produce the draft-plan card with dated sessions and one clear **"Add to calendar"** button, instead of a text answer ending in "Want me to?". Saving then becomes one obvious tap, and the "yes" dead end is gone because there is no longer a yes/no question to answer.

## Potential improvements

| # | Screen / moment | Actionable change | Why it matters |
|---|-----------------|-------------------|----------------|
| 1 | Task sheet, reply to "plan this" (step 6) | Route "plan this" in task chat to the draft-plan flow and render the result as a plan card (sessions with day and duration) plus an "Add to calendar" button. Don't send it to the agent tool loop that returns prose plus "Want me to?". | Saving the plan is the core of the task, and right now it has no button-based path. |
| 2 | Task sheet, reply after any Tangent offer (step 7) | When Tangent's last message ends in an offer, treat a bare affirmative ("yes", "ok", "sure", "do it") as accepting that offer and run it. Never send it to the add-task route or answer "What did you mean?". | A failure on the most natural possible reply was the direct cause of abandonment. |
| 3 | Task sheet "Done" button (step 5) | Rename the primary button to "First step done" when a first step exists (or show "Mark first step done" next to the step), and move whole-task completion to a secondary "Mark test done". | The ambiguous Done stopped Sam from ever reaching the "mark first step done" part of the task. |
| 4 | Home after capture (step 4) | When a capture is a dated event that needs preparation (a test, an essay), keep a persistent line on the card such as "Plan ready · Add to calendar" until it's acted on, rather than relying on a 9 s receipt. Remove "and I'll plan it" from the placeholder if capture won't offer a plan. | The capture box promised a plan that didn't visibly happen, and a 9 s receipt is easy to miss. |
| 5 | Task sheet Goal / Time fields (step 5) | Format dates for people, e.g. "Fri, Dec 4 · 3:30 PM" instead of "2026-12-04 15:30", and label a defaulted time as "3:30 PM (after school, change)". | Raw dates and an unexplained time make a 14-year-old trust the plan less. |
