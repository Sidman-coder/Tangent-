# Heuristic evaluation report — tangent-localhost

> Nielsen heuristic evaluation with synthetic severity raters — **user-simulation · heuristic-test**.
> **Site:** http://localhost:3004 (production build, bug-bash branch) · **Date:** 2026-11-29 · **Mode:** site · **Scope:** Signed-in app, capped at 8 pages (cap hit). Not evaluated: /settings/schedule, /settings/activity, /settings/security, /settings/privacy, /settings/notifications, /settings/data, /settings/account. The signed-out sign-in page named in the business summary is not among the evaluated screens. No error probing was run (site mode, no form submission).
> **Pages inspected:** 8 — Home (/), Calendar (/calendar), Projects (/projects), Settings (/settings), To do capture page (/capture), What Tangent knows (/settings/context), All tasks (/tasks), Project page (/tangents/<one project>)
> **Raters:** tangent-localhost-power · tangent-localhost-average · tangent-localhost-low-literacy

**Business:** Tangent is a phone-first planner for high school students (13-18). Students capture anything, answer only the questions that would change the plan, and confirm a dated plan onto their calendar (capture -> plan -> done). Parents decide whether to allow it. A failed conversion is a student who gets a plan they do not trust or cannot find after confirming and stops using it, or a parent who cannot judge whether the app is safe.

> **Bug-bash follow-up (added after the report):** F05 → fixed as B30, F04 (the contradicting note) → fixed as B31, F01 → fixed as B32. F11 and F12 already confirm before acting (see Method note). The other findings are design or product calls, listed for Sid in `docs/bugbash/NEEDS-SID.md`.

## Coverage

| Heuristic | Status |
|---|---|
| 1. Visibility of system status | 2 findings. No async action was captured mid-flight, so loading and confirmation feedback cannot be judged. The findings cover status that the interface misreports in its static state. |
| 2. Match between system and the real world | 4 findings. The four most severe are reported. |
| 3. User control and freedom | Clean. All 8 screens were swept. Back links are present: "Settings", "Tangents", "To do" and "Open app →". The filters default to a visible "All", and the setup card offers "Hide until tomorrow". Destructive controls with no visible safeguard are filed under #5, where the harm is primary. |
| 4. Consistency and standards | 4 findings. The four most severe are reported. |
| 5. Error prevention | 2 findings. No confirmation dialogs were captured, so whether a confirmation follows a tap cannot be checked. |
| 6. Recognition rather than recall | 1 finding. |
| 7. Flexibility and efficiency of use | Clean. All screens were swept. Lists in scope are short (1 task, 1 project, 3 agenda days), and visible accelerators exist: example chips under "Try one", category filters and calendar view tabs. Keyboard shortcuts and gestures cannot be exercised from a snapshot. |
| 8. Aesthetic and minimalist design | 4 findings. Screenshots were used. Capped at 4. Also seen: on the tasks screen (tasks.png) the "Upcoming" count "1" sits on its own line, detached from the heading. |
| 9. Help users recognize, diagnose, and recover from errors | Not observable. No error state (failed capture, failed save, validation message, offline) was captured in any of the 8 screens. The only states shown are empty states ("Nothing scheduled.", "Nothing due now"). |
| 10. Help and documentation | 1 finding. The help content behind "Help and privacy" (/settings/privacy) is outside the captured scope, so its quality is not judged. |

## Findings by priority

| # | Description | Heuristic | Business | Usability | Priority | Convergence | Reason | Suggested fix |
|---|---|---|---|---|---|---|---|---|
| F11 | Icon-only project delete sits right beside the Plan/Map toggle | Error prevention | 3 | 2.7 | 8.1 | 3/3 | Deleting a project by accident loses a confirmed plan. The power student and the parent both fear that one slip next to Plan/Map wipes a whole project. | Move "Delete this Tangent" into an overflow menu away from the Plan/Map toggle and show an undo toast after deletion. |
| F07 | Logo goes to /capture, a second "home" with no main nav | Consistency and standards | 2 | 2.0 | 4.0 | 2/3 | Two homes make confirmed tasks harder to find. The power student pays the extra hop several times a day. | Point the header logo to "/" and rename the capture page so it is not presented as a second home. |
| F17 | Three competing scheduling buttons per step; "Go to it" is vague | Aesthetic and minimalist design | 2 | 2.0 | 4.0 | 2/3 | This adds friction at the core plan step. Students can't tell which button puts the step on the calendar. | Rename the "Go to it" button to "Pick a time" and have it open the same scheduler as "Put it on your calendar". |
| F12 | "Forget everything" wipe shows no visible confirmation or undo | Error prevention | 2 | 2.0 | 4.0 | 1/3 | An accidental wipe degrades later plans. The parent can't tell whether pressing it is safe. | Make the "Forget everything" button open a confirmation that requires a second deliberate tap and states that the action cannot be undone. |
| F04 | Unstarted step filed under "What you already do", contradicting its note | Match between system and the real world | 2 | 2.0 | 4.0 | 0/3 | A self-contradicting plan is the "plan they do not trust" failure. The parent starts to doubt anything else the app says. | Move the step cards out of "What you already do" into a separate "Your steps" section, and remove the "It'll ask before suggesting anything" line once a suggestion exists. |
| F13 | Home shows "Coming up" only as a bare count | Recognition rather than recall | 2 | 1.7 | 3.4 | 2/3 | Upcoming items are hidden behind a count. Students need an extra tap every session to see what is coming. | Show the first two or three "Coming up" items inline on Home, with the count as a "See all" link. |
| F16 | Projects page puts creation UI above the student's existing projects | Aesthetic and minimalist design | 2 | 1.7 | 3.4 | 2/3 | Returning students can't see confirmed projects on arrival and must scroll past the composer on every visit. | Put the existing projects list first on Projects and collapse the composer behind the "New Tangent" button. |
| F05 | "Tangent noticed" habit stats read as garbled machine output | Match between system and the real world | 2 | 1.7 | 3.4 | 1/3 | Garbled inferences undermine the parent's safety judgment. To the parent, "10 in 10" and finishing work at 4am are scary. | Render the habit stats as a time range ("usually 4–6am") and plain fractions ("all 10 steps"). |
| F03 | Project progress uses jargon: moves, kept, branch | Match between system and the real world | 2 | 1.7 | 3.4 | 0/3 | Unreadable progress breeds distrust. "Kept" doesn't say whether the step is on the calendar. | Rename "moves" to "steps" and "kept" to "saved, not scheduled" across the project list and project screen. |
| F06 | Capture destination labeled only with system term "Goes to: Auto" | Match between system and the real world | 2 | 1.7 | 3.4 | 0/3 | An unknown destination risks the "cannot find after confirming" failure. Students have to go looking for what they captured. | Replace "Auto" on the Home capture chip with "Tangent decides: task or project". |
| F08 | Projects are called "Tangents" inside the Projects area | Consistency and standards | 2 | 1.3 | 2.6 | 1/3 | Unclear names for where plans live. The parent fears "Delete this Tangent" deletes the whole app or account. | Use "project" for the "New Tangent" button, the "Tangents" list heading, the back link and the delete label. |
| F18 | Only help entry is filed under "Your privacy" in Settings | Help and documentation | 2 | 1.3 | 2.6 | 1/3 | There is no in-context help for project terms. The parent says they would have nowhere to turn. | Add a short "How projects work" help link on the project screen next to the progress chips. |
| F14 | Decorative map pushes stored facts below fold; areas shown thrice | Aesthetic and minimalist design | 2 | 1.3 | 2.6 | 0/3 | Parents judging stored data must scroll past decoration before seeing a single real fact. | Remove the "Areas" button list and put the fact sections above the map visualization. |
| F10 | Voice and submit buttons labeled differently on every screen | Consistency and standards | 2 | 1.0 | 2.0 | 0/3 | Inconsistent labels at capture, the first step of the loop. All raters still recognize the mic button whatever it is called. | Label every voice-input button "Say it" and every text-submit button "Add". |
| F15 | Five overlapping ways to add facts on one page | Aesthetic and minimalist design | 1 | 1.3 | 1.3 | 0/3 | Clutter on a supporting page. The parent is unsure which buttons change things. | Merge "Ask me one" and "Grill me now" into one "Answer a few questions" button. |
| F01 | Done toggle's announced name states the action, not the status | Visibility of system status | 1 | 1.0 | 1.0 | 0/3 | Assistive-technology users may misread finished items. All raters go by the visible check mark. | Give the completion toggle a fixed name such as "Algebra test, completed" and let only its pressed state change. |
| F02 | Calendar heading says "November" for a mostly-December range | Visibility of system status | 1 | 1.0 | 1.0 | 0/3 | A minor orientation error. The date range printed beside the heading resolves it for every rater. | Label the calendar heading with the range's months, for example "Nov – Dec", whenever the range crosses a month boundary. |
| F09 | Category filters change set, control type and wording across screens | Consistency and standards | 1 | 1.0 | 1.0 | 0/3 | Sorting friction only. Raters rarely compare filters from one screen to the next. | Use one category set (School/Projects/Personal) with the same control type and the label "School" on every screen. |

## Finding detail

### F11 — Icon-only "Delete this Tangent" sits right beside the view toggle · Priority 8.1

- **Heuristic:** Error prevention (secondary: User control and freedom; Recognition rather than recall)
- **Screen(s):** Project page
- **Evidence:**
  - > "radio "Map"" — Project page
  - > "button "Delete this Tangent"" — Project page
  - > "button "Remove Speech class"" — Project page
- **Business impact:** 3 — Deleting a whole project by accident is a confirmed plan the student can no longer find, which is the failure the summary names.
- **Ratings:** power 3 — "I flip Plan/Map in quick bursts on my phone, and an unlabeled trash right next to it with no sign of a confirm or undo could wipe a whole project plan. One slip like that and I'd stop trusting the app with my week." · average 2 — "If I hit that trash icon by accident while switching to Map and my project plan disappeared with no undo, I'd stop trusting the app with my real deadlines." · low-literacy 3 — "A plain trash icon with no words, sitting right beside a button I would tap while poking around, with nothing saying it asks first or can be undone, is exactly the kind of thing that leaves me scared to touch anything."
- **Divergence:** Aligned across raters.
- **Confidence:** Medium. Placement is from the screenshot. Whether a confirmation dialog follows the tap was not captured. (A post-evaluation code check is noted in the Method note.)
- **Suggested fix:** Move "Delete this Tangent" into an overflow menu away from the Plan/Map toggle and show an undo toast after deletion.

### F07 — Two competing home screens; logo goes to capture, not Home · Priority 4.0

- **Heuristic:** Consistency and standards (secondary: User control and freedom)
- **Screen(s):** Home, To do capture page, All tasks, Calendar
- **Evidence:**
  - > "link "Tangent, go to the capture home"" — Home
  - > "/url: /capture" — Home
  - > "link "Home"" — Calendar
  - > "link "Open app →"" — To do capture page
  - > "link "To do"" — All tasks
- **Business impact:** 2 — Two different 'homes' with different contents make confirmed tasks harder to find.
- **Ratings:** power 2 — "I tap the logo out of habit between classes, and landing on a To do page with no main nav, then taking another hop to get Home, is friction I'd pay several times a day." · average 2 — "If I tap the logo expecting Home and land on a To do page with no nav, I'd feel lost during a two-minute check-in and have to look for 'Open app' to get back to my plan." · low-literacy 2 — "If I tapped the logo to get back to the start, I would land on a different page with no menu and only 'Open app'. I would feel lost until I found my way back."
- **Divergence:** The raters split on importance. Both students mark it important and the parent does not. The cost falls on students who navigate daily, not on an occasional visitor.
- **Confidence:** High
- **Suggested fix:** Point the header logo to "/" and rename the capture page so it is not presented as a second home.

### F17 — Three competing scheduling buttons for one step; "Go to it" is vague · Priority 4.0

- **Heuristic:** Aesthetic and minimalist design (secondary: Recognition rather than recall)
- **Screen(s):** Project page
- **Evidence:**
  - > "strong: Pick a time to start “Watch two recorded debate rounds”" — Project page
  - > "button "Go to it"" — Project page
  - > "button "Put it on your calendar"" — Project page
  - > "button "Start this"" — Project page
- **Business impact:** 2 — Putting a step on the calendar is the core 'plan' step, and competing buttons add friction there.
- **Ratings:** power 2 — "Scheduling steps after Confirm is something I do constantly, and having to choose between Go to it, Put it on your calendar and Start this for each step adds hesitation and wasted taps every time." · average 2 — "I'd just want this step on my calendar, and with 'Go to it', 'Put it on your calendar' and 'Start this' all there, I wouldn't be sure which one does that." · low-literacy 2 — "I could not tell what 'Go to it' does compared with 'Start this' or 'Put it on your calendar', so I would be afraid to press any of them."
- **Divergence:** The raters split on importance. Both students mark it important and the parent does not. It hurts the students who schedule steps, while the parent only observes.
- **Confidence:** Medium. What "Go to it" and "Start this" actually do was not captured.
- **Suggested fix:** Rename the "Go to it" button to "Pick a time" and have it open the same scheduler as "Put it on your calendar".

### F12 — "Forget everything" wipe offers no visible confirmation or undo · Priority 4.0

- **Heuristic:** Error prevention (secondary: User control and freedom)
- **Screen(s):** What Tangent knows
- **Evidence:**
  - > "button "Redo setup"" — What Tangent knows
  - > "Clears every fact here and the habits Tangent noticed. Your tasks, projects and chats stay." — What Tangent knows
  - > "button "Forget everything"" — What Tangent knows
- **Business impact:** 2 — Losing all planning context by accident degrades later plans and forces the setup questions to be asked again.
- **Ratings:** power 2 — "I rarely go to the bottom of that page, but an accidental wipe would mean Tangent asks me again about things it already knew, which is exactly what I hate." · average 1 — "I'd rarely scroll to the bottom of that page, and the button tells me my tasks and projects stay, so it's low risk for me." · low-literacy 3 — "I would be checking how to wipe what the app knows about my child, and one tap that clears everything with no 'are you sure' and no undo means I can't tell whether pressing it is safe."
- **Divergence:** The low-literacy parent diverges at 3 against the average student's 1, and is the only rater who marks it important. This is a parent-trust issue: the parent is the one who goes looking for the wipe control.
- **Confidence:** Medium. The behavior after the tap was not captured; a confirmation may already exist. (A post-evaluation code check is noted in the Method note.)
- **Suggested fix:** Make the "Forget everything" button open a confirmation that requires a second deliberate tap and states that the action cannot be undone.

### F04 — New step nested under "What you already do", contradicting its own note · Priority 4.0

- **Heuristic:** Match between system and the real world
- **Screen(s):** Project page
- **Evidence:**
  - > "heading "What you already do" [level=2]" — Project page
  - > "Tangent doesn't know what this is yet. It'll ask before suggesting anything." — Project page
  - > "strong: Watch two recorded debate rounds" — Project page
  - > "button "Start this"" — Project page
- **Business impact:** 2 — A plan that contradicts itself is the 'plan they do not trust' failure named in the summary.
- **Ratings:** power 2 — "When I edit my project plan after Confirm, finding a new step filed under What you already do makes me doubt which steps are really mine to do, and I'd have to check each time." · average 2 — "Finding a step I haven't started under 'What you already do' would make me wonder whether Tangent understood my plan at all, though I could still tap Start this." · low-literacy 2 — "The card says Tangent will ask before suggesting anything, and then there is a suggestion right under it. That makes me wonder whether anything else the app tells me is true."
- **Divergence:** Aligned across raters.
- **Confidence:** High
- **Suggested fix:** Move the step cards out of "What you already do" into a separate "Your steps" section, and remove the "It'll ask before suggesting anything" line once a suggestion exists.

### F13 — Home collapses "Coming up" to a bare count · Priority 3.4

- **Heuristic:** Recognition rather than recall (secondary: Aesthetic and minimalist design)
- **Screen(s):** Home
- **Evidence:**
  - > "button "Coming up 1"" — Home
  - > "generic "Recent activity 3"" — Home
  - > "paragraph: Sunday, November 29 · Nothing planned today" — Home
- **Business impact:** 2 — Upcoming plan items hidden behind a count make confirmed work harder to find from the main screen.
- **Ratings:** power 2 — "I glance at Home many times a day to see what's coming, and a bare count means an extra tap every single session just to see the item." · average 2 — "In my quick check-ins I want to see what's coming at a glance, and a bare 'Coming up 1' next to 'Nothing planned today' makes me tap again to find out what my plan says." · low-literacy 1 — "When I want to see what my child has coming up, I can tap the 'Coming up' heading to open it. It is one extra tap on a rare visit."
- **Divergence:** The raters split on importance. Both students mark it important and the parent does not. The cost grows with how often someone opens Home, so it falls on students.
- **Confidence:** Medium. home.png shows the section collapsed with a chevron; what the chevron opens was not captured.
- **Suggested fix:** Show the first two or three "Coming up" items inline on Home, with the count as a "See all" link.

### F16 — Creation UI buries the student's existing projects below the fold · Priority 3.4

- **Heuristic:** Aesthetic and minimalist design (secondary: Recognition rather than recall)
- **Screen(s):** Projects
- **Evidence:**
  - > "button "New Tangent"" — Projects
  - > "region "Start a project"" — Projects
  - > "button "Get ready for the SAT in March"" — Projects
  - > "region "Tangents"" — Projects
- **Business impact:** 2 — Returning students cannot see their confirmed projects on arrival, which risks the 'cannot find after confirming' failure.
- **Ratings:** power 2 — "I mostly open Projects to edit an existing plan, not to start one, so scrolling past the composer and example chips every visit is a repeated tax." · average 2 — "Each time I open Projects I want my debate prep plan, and having to scroll past a composer and example chips on my phone to reach it makes my confirmed plan harder to find." · low-literacy 1 — "I would scroll down and find my child's projects eventually. Having to get past the creation boxes first is only a small bother on a rare visit."
- **Divergence:** The raters split on importance. Both students mark it important and the parent does not. It hurts returning students who open Projects to continue a plan.
- **Confidence:** High
- **Suggested fix:** Put the existing projects list first on Projects and collapse the composer behind the "New Tangent" button.

### F05 — "Tangent noticed" shows garbled, machine-phrased habit statistics · Priority 3.4

- **Heuristic:** Match between system and the real world
- **Screen(s):** What Tangent knows
- **Evidence:**
  - > "You usually finish work around 5am, 4am and 6am." — What Tangent knows
  - > "You finish about 10 in 10 of the steps that come due." — What Tangent knows
- **Business impact:** 2 — Garbled inferences shown on the 'what Tangent knows' page make it harder for parents to judge safety and for students to trust the plans.
- **Ratings:** power 1 — "I almost never open the habits panel, so garbled stats there barely affect my daily bursts." · average 1 — "I'd almost never open that panel, and if I did, '5am, 4am and 6am' would just look like a glitch to laugh at, not something that stops my plan." · low-literacy 3 — "This is the exact page I would read to see what the app has figured out about my child. Garbled lines like '10 in 10' and finishing work at 4am would scare me and make me doubt the whole thing."
- **Divergence:** The low-literacy parent diverges at 3 against 1 from both students, and is the only rater who marks it important. This mainly hurts the parent who decides whether the app is allowed, not the students using it.
- **Confidence:** Medium. The numbers may be test data. The finding rests on the template phrasing (unordered hour list, "about N in N"), which looks structural.
- **Suggested fix:** Render the habit stats as a time range ("usually 4–6am") and plain fractions ("all 10 steps").

### F03 — Project progress uses internal jargon: moves, kept, branch · Priority 3.4

- **Heuristic:** Match between system and the real world (secondary: Help and documentation)
- **Screen(s):** Projects, Project page
- **Evidence:**
  - > "1 you already do · 1 move kept" — Projects
  - > "text: kept" — Project page
  - > "button "Branch from this"" — Project page
  - > "button "Suggest more moves"" — Project page
- **Business impact:** 2 — Students who cannot read a project's progress are more likely to distrust the plan and stop using it.
- **Ratings:** power 1 — "I'd figure out what moves and kept mean after a day of use. The words are odd, but they don't add any taps when I edit a plan." · average 2 — "'1 move kept' doesn't tell me whether my step is actually on the calendar, and that's exactly what I need to know before I stop thinking about it." · low-literacy 2 — "I would have no idea what 'moves', 'kept' or 'Branch from this' mean, so I could not tell whether my child's steps are actually scheduled. I would just have to ask my kid."
- **Divergence:** Aligned across raters.
- **Confidence:** High
- **Suggested fix:** Rename "moves" to "steps" and "kept" to "saved, not scheduled" across the project list and project screen.

### F06 — Capture destination labeled with system term "Auto" · Priority 3.4

- **Heuristic:** Match between system and the real world (secondary: Visibility of system status)
- **Screen(s):** Home, Projects
- **Evidence:**
  - > "button "Goes to: Auto"" — Home
  - > "button "Goes to: New project"" — Projects
- **Business impact:** 2 — Students who do not know where a captured item lands are at risk of the 'cannot find after confirming' failure.
- **Ratings:** power 2 — "I capture 5 to 10 times a day, and Goes to: Auto never tells me where an item lands, so at first I'd keep checking whether it became a task or a project, until I learn the routing." · average 2 — "When I add an essay I want to know where it will show up so I can find it later, and 'Auto' doesn't tell me that, so I'd have to go look for it." · low-literacy 1 — "I am not the one adding tasks, so I would hardly look at the 'Goes to: Auto' label even though I don't know what Auto means."
- **Divergence:** Aligned across raters.
- **Confidence:** Medium. The chip's menu options and what happens after capture were not captured.
- **Suggested fix:** Replace "Auto" on the Home capture chip with "Tangent decides: task or project".

### F08 — Projects are called "Tangents" inside the Projects area · Priority 2.6

- **Heuristic:** Consistency and standards (secondary: Match between system and the real world)
- **Screen(s):** Projects, Project page
- **Evidence:**
  - > "heading "Projects" [level=1]" — Projects
  - > "button "New Tangent"" — Projects
  - > "heading "Tangents" [level=2]" — Projects
  - > "link "Tangents"" — Project page
  - > "button "Delete this Tangent"" — Project page
- **Business impact:** 2 — Unclear names for where long plans live hurt students' ability to find a plan after confirming it.
- **Ratings:** power 1 — "I'd work out on the first visit that Tangents means projects. It's sloppy naming but costs me nothing after that." · average 1 — "I'd work out after one tap that a Tangent is just a project, so the naming wouldn't slow me down." · low-literacy 2 — "I already find the word 'Tangents' confusing because it is also the app's name, so a button saying 'Delete this Tangent' would make me afraid it deletes the whole app or account."
- **Divergence:** The raters split on importance. Only the low-literacy parent marks it important. Students learn the term after one visit, but for the parent the overlap with the app's name makes destructive labels frightening.
- **Confidence:** High
- **Suggested fix:** Use "project" for the "New Tangent" button, the "Tangents" list heading, the back link and the delete label.

### F18 — Only help entry is filed under "Your privacy" in Settings · Priority 2.6

- **Heuristic:** Help and documentation
- **Screen(s):** Settings, Project page
- **Evidence:**
  - > "heading "Your privacy" [level=2]" — Settings
  - > "link "Help and privacy Where your words go, the policies, and how to reach us."" — Settings
  - > "button "Branch from this"" — Project page
- **Business impact:** 2 — Students stuck on project terms have no help in context, which leads to avoidable abandonment and support contacts.
- **Ratings:** power 1 — "I don't go looking for help docs. I learn by poking around, so where the help link sits doesn't matter to me." · average 1 — "I almost never look for help docs. I'd tap around or ignore the confusing words, so where the help link lives barely matters to me." · low-literacy 2 — "The only help I can find is hidden below the fold in Settings, and there is no help at all on the screen full of words I don't understand, so I would have nowhere to turn."
- **Divergence:** The raters split on importance. Only the low-literacy parent marks it important. Students learn by exploring, so missing in-context help hurts the reader who can't decode the jargon.
- **Confidence:** Medium. The help content at /settings/privacy is outside the captured scope; only where the entry sits is judged.
- **Suggested fix:** Add a short "How projects work" help link on the project screen next to the progress chips.

### F14 — Decorative map pushes stored facts below the fold, areas shown three times · Priority 2.6

- **Heuristic:** Aesthetic and minimalist design
- **Screen(s):** What Tangent knows
- **Evidence:**
  - > "group "Map of what Tangent knows. Arrow keys move between points, Enter opens one, Escape goes back."" — What Tangent knows
  - > "button "Goals, 1 fact"" — What Tangent knows
  - > "list "Areas"" — What Tangent knows
  - > "heading "Goals" [level=3]" — What Tangent knows
- **Business impact:** 2 — Parents and students judging what the app stores have to scroll past decoration to see the actual data.
- **Ratings:** power 1 — "I visit What Tangent knows rarely, so scrolling past the decorative map is a one-off annoyance for me." · average 1 — "I don't really visit What Tangent knows, so a big decorative map there wouldn't get in the way of my planning." · low-literacy 2 — "I came to see what is stored about my child, and a big decorative picture fills the screen, so I have to scroll before I see a single real fact."
- **Divergence:** Aligned across raters.
- **Confidence:** Medium. Visual prominence and faded labels come from the screenshot; scroll position beyond the first viewport was not captured.
- **Suggested fix:** Remove the "Areas" button list and put the fact sections above the map visualization.

### F10 — Voice and submit controls labeled differently on every screen · Priority 2.0

- **Heuristic:** Consistency and standards
- **Screen(s):** Home, Calendar, To do capture page, What Tangent knows
- **Evidence:**
  - > "button "Say it"" — Home
  - > "button "Say it to Tangent"" — Calendar
  - > "button "Hold to talk, or tap to type"" — To do capture page
  - > "button "Dictate"" — What Tangent knows
  - > "button "Send" [disabled]" — What Tangent knows
- **Business impact:** 2 — Capture is the first step of the core loop, and inconsistent labels add friction to the main way students start a plan.
- **Ratings:** power 1 — "I recognize a mic button whatever it's called, so the label changes don't slow my captures." · average 1 — "The mic button looks like a mic wherever I am, so it being called 'Say it' or 'Dictate' wouldn't affect me." · low-literacy 1 — "I would not be using the voice button, so the different names for it on each screen would not slow me down."
- **Divergence:** Aligned across raters.
- **Confidence:** High
- **Suggested fix:** Label every voice-input button "Say it" and every text-submit button "Add".

### F15 — Five overlapping ways to add facts on one page · Priority 1.3

- **Heuristic:** Aesthetic and minimalist design
- **Screen(s):** What Tangent knows
- **Evidence:**
  - > "textbox "Tell Tangent something"" — What Tangent knows
  - > "button "Bring it in"" — What Tangent knows
  - > "button "Ask me one"" — What Tangent knows
  - > "button "Grill me now"" — What Tangent knows
  - > "button "Add to Goals"" — What Tangent knows
- **Business impact:** 1 — Clutter on a supporting settings page that does not directly move capture, planning or completion.
- **Ratings:** power 1 — "I'd type my fact into the one box and ignore the other buttons. It's a page I barely use, so the clutter doesn't cost me." · average 1 — "I add tasks from the capture box on Home, not this page, so extra ways to add facts here would just be clutter I scroll past." · low-literacy 2 — "There are so many buttons like 'Grill me now' and 'Bring it in' on a page I wanted to just read that I would be unsure which ones change things."
- **Divergence:** Aligned across raters.
- **Confidence:** High
- **Suggested fix:** Merge "Ask me one" and "Grill me now" into one "Answer a few questions" button.

### F01 — Done toggle names state the action, not the task's status · Priority 1.0

- **Heuristic:** Visibility of system status (secondary: Consistency and standards)
- **Screen(s):** Home, Calendar, All tasks
- **Evidence:**
  - > "button "Not done: x" [pressed]" — Calendar
  - > "button "Done: Algebra test"" — Calendar
  - > "button "Done: Algebra test"" — Home
  - > "button "Done: Algebra test"" — All tasks
- **Business impact:** 1 — Students using assistive technology may misread which plan items are finished, which weakens trust in the plan.
- **Ratings:** power 1 — "I tick tasks off by sight dozens of times a week, and the circle and check are clear to me, so the announced label never comes into it for me." · average 1 — "I go by the circle and check mark, which are clear, so I'd never notice what the button is called underneath." · low-literacy 1 — "I see the circle and the check mark with my own eyes, so I would never notice what the button is called when it is read aloud."
- **Divergence:** Aligned across raters.
- **Confidence:** Medium. The screenshot shows clear visual state; the problem shows up only in the announced name, and screen-reader output was not captured.
- **Suggested fix:** Give the completion toggle a fixed name such as "Algebra test, completed" and let only its pressed state change.

### F02 — Calendar heading says November for a mostly-December range · Priority 1.0

- **Heuristic:** Visibility of system status (secondary: Match between system and the real world)
- **Screen(s):** Calendar
- **Evidence:**
  - > "heading "November Nov 29 – Dec 19" [level=1]" — Calendar
  - > "button "Next three weeks"" — Calendar
- **Business impact:** 1 — A minor orientation error on the calendar that does not block finding confirmed plans.
- **Ratings:** power 1 — "In my weekly planning pass I read the Nov 29 – Dec 19 range right next to the heading, so the wrong month is just a small oddity to me." · average 1 — "I'd see the 'Nov 29 – Dec 19' range right there and read my steps by date, so the wrong month in the heading would only puzzle me for a second." · low-literacy 1 — "The dates are printed right next to the heading, and I am only looking at my child's calendar now and then, so the month name would not confuse me."
- **Divergence:** Aligned across raters.
- **Confidence:** High
- **Suggested fix:** Label the calendar heading with the range's months, for example "Nov – Dec", whenever the range crosses a month boundary.

### F09 — Category filters change set, role and wording across screens · Priority 1.0

- **Heuristic:** Consistency and standards
- **Screen(s):** Home, Calendar, To do capture page, All tasks
- **Evidence:**
  - > "tab "School"" — Home
  - > "button "School"" — Calendar
  - > "button "Urgent"" — To do capture page
  - > "generic: Academic" — All tasks
- **Business impact:** 1 — Adds sorting friction but does not block capture, planning or completion.
- **Ratings:** power 1 — "I read filter patterns instantly. Academic vs School and a different set on To do are small mismatches I'd stop noticing within a week." · average 1 — "I hardly use the filters because I only have a few things going on, so different labels on different screens wouldn't really bother me." · low-literacy 1 — "I would never compare filter names from one screen to the next, so School versus Academic would get right past me."
- **Divergence:** Aligned across raters.
- **Confidence:** High
- **Suggested fix:** Use one category set (School/Projects/Personal) with the same control type and the label "School" on every screen.

## Fix this first

**F11 — Icon-only "Delete this Tangent" sits right beside the view toggle (Priority 8.1, 3/3 convergence):** Move "Delete this Tangent" into an overflow menu away from the Plan/Map toggle and show an undo toast after deletion. This helps all three raters, most of all the power student (3), who flips Plan/Map in quick bursts, and the low-literacy parent (3), who is scared to touch anything. A post-evaluation code check found that a confirmation dialog already exists, but the placement next to the Plan/Map toggle and the missing undo still apply.

## Method note

One expert agent was forced to enumerate all ten Nielsen heuristics across 8 signed-in screens. Three synthetic personas rated each finding's usability impact independently: a power student, an average student and a low-literacy parent. Rater coverage was 3/3. Priority = business impact × average usability impact. The findings are a lower bound because a single evaluator finds only part of a site's problems (Nielsen & Molich 1990).

How the run was done:
- **Driver:** local Playwright driver, iPhone 13 viewport 390x844, signed in as test account B via storageState.
- **Personas:** the rater personas were reused from 2026-11-18 (unattended run, decision D43).
- **Error probing:** not run (site mode, no form submission). This is why heuristic 9 is "Not observable".
- **Screenshots:** in shots-2026-11-29/, relative to user-simulation-tests/heuristic/results/.

**Scope truncation:** the 8-page cap was hit. Seven Settings subpages were not evaluated: /settings/schedule, /settings/activity, /settings/security, /settings/privacy, /settings/notifications, /settings/data and /settings/account. The business summary says the signed-out sign-in page was evaluated, but it is not among the 8 screens. The help content at /settings/privacy is therefore unjudged.

**Orchestrator notes:**
- The evidence quotes for all 18 findings were matched word for word against the trimmed snapshots.
- A code check after the evaluation was not seen by the expert or the raters. It found that F11's trash icon opens a confirmation dialog titled "Delete this Tangent?" (app/(app)/tangents/[pathId]/page.tsx:247, components/tangents/DeletePathDialog.tsx). It also found that F12's "Forget everything" opens a confirmation titled "Forget everything Tangent knows?" (components/settings/WhatTangentKnows.tsx:652). Both findings' confidence notes anticipated this. The placement concern in F11 remains. Ratings and priorities above are unchanged from the raters' input.

References: Nielsen & Molich (1990), Proc. ACM CHI'90; Nielsen (1994), Proc. ACM CHI'94; Nielsen & Mack (1994), Usability Inspection Methods, Wiley; nngroup.com — "How to Conduct a Heuristic Evaluation" and "Severity Ratings for Usability Problems".
