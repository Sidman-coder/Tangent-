# Bug bash inventory

Every route, every interactive control with the result it had when clicked, and every API route.
Controls come from the click-everything sweep (`tests/bugbash/sweep.spec.ts`, D19), [ran] on the production build
as B (signed in, fresh) and signed out at phone-light and laptop-light. A's pages are checked for layout and errors only.
Regenerate: run the sweep, then `python inventory.py <repo>` (scratchpad script, logic copied in BUGBASH-REPORT how-to).

## Pages

| Route | Who | What's on it |
|---|---|---|
| `/` | signed in | Home: Add box (type or hold to talk), area filter, today's plan, setup card, Coming up, Recent activity |
| `/` | signed out | Landing page (rewritten), sign-in and waitlist links |
| `/capture` | signed in | Capture home: hold to talk or tap to type; the first visit in a session lands here |
| `/calendar` | signed in | Week/day calendar, drag to move, rail, day panel |
| `/projects` | signed in | Projects list, new project |
| `/projects/[id]` | signed in | Project: rename, steps, round review, Round 2, chat |
| `/projects/school` | signed in | School project (classes, assignments) |
| `/tasks` | signed in | All tasks list |
| `/tangents` | signed in | Tangents (paths): ideas, Start this |
| `/tangents/[pathId]` | signed in | One tangent/path |
| `/welcome` | signed in | Welcome / first run entry |
| `/settings` | signed in | Settings index |
| `/settings/context` | signed in | Get to know you (what Tangent knows) |
| `/settings/schedule` | signed in | Schedule, busy times, connectors (Canvas) |
| `/settings/notifications` | signed in | Notification settings |
| `/settings/privacy` | signed in | Help and privacy, Report a problem (mailto) |
| `/settings/data` | signed in | Export, Delete all my data, Forget everything (final confirms never pressed: D19) |
| `/settings/account` | signed in | Account, sign out, Delete my account (final confirm never pressed) |
| `/settings/security` | signed in | Password and sessions |
| `/settings/activity` | signed in | AI activity log |
| `/settings/waitlist` | owner only | Waitlist admin; a student gets the 404 page (D18) |
| `/signin` | signed out | Sign in: password, magic link, sign up, recover |
| `/waitlist` | signed out | Join the waitlist (uninvited) |
| `/not-yet` | signed out | Not invited yet |
| `/privacy` | public | Privacy policy |
| `/terms` | public | Terms |
| `/parents` | public | For parents |
| `/goodbye` | public | After account deletion |
| `/auth/confirm` | public | Email link confirm |
| `/no-such-page` | any | 404 page |

## Redirects

| From | To |
|---|---|
| `/today` | `/` |
| `/ai` | `/` |
| `/path` | `/tangents` |
| `/?capture=1` | `/capture?capture=1` |
| `/settings/connectors` | `/settings/schedule` |
| `/settings/your-tangent` | `/settings/context` |
| `/dev/app/*, /dev/capture` | `dev-only previews, 404 in production` |

## Controls (clicked)

### `/`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | laptop, phone |
| button "New: add to Tangent" | nothing (link to this page) | laptop |
| a "Home" | nothing (link to this page) | laptop, phone |
| a "Calendar" | goes to /calendar | laptop, phone |
| a "Projects" | goes to /projects | laptop, phone |
| a "All projects" | sends a request | laptop |
| button "Notifications" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Settings" | goes to /settings | laptop, phone |
| a "Bea: account settings" | goes to /settings/account | laptop |
| button "Goes to: Auto" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Say it" | changes the page (opens, toggles or filters) | laptop, phone |
| button "All" | changes the page (opens, toggles or filters) | laptop, phone |
| button "School" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Personal" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Finish setup" | goes to /settings/context | laptop, phone |
| button "Hide until tomorrow" | changes the page (opens, toggles or filters) | laptop, phone |
| button "COMING UP 0" | changes the page (opens, toggles or filters) | laptop, phone |
| summary "Recent activity 2" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Undo: Removed " | not clicked (destructive or mailto, D19) | laptop, phone |

### `/calendar`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | laptop, phone |
| button "New: add to Tangent" | goes to / | laptop |
| a "Home" | goes to / | laptop, phone |
| a "Calendar" | nothing (link to this page) | laptop, phone |
| a "Projects" | goes to /projects | laptop, phone |
| a "All projects" | changes the page (opens, toggles or filters) | laptop |
| button "Notifications" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Settings" | goes to /settings | laptop, phone |
| a "Bea: account settings" | goes to /settings/account | laptop |
| button "Today" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Previous week" | changes the page (opens, toggles or filters) | laptop |
| button "Next week" | changes the page (opens, toggles or filters) | laptop |
| button "Week" | nothing (link to this page) | laptop |
| button "Month" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Agenda" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Recent changes" | changes the page (opens, toggles or filters) | laptop |
| button "All" | nothing (link to this page) | laptop, phone |
| button "School" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Personal" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Previous three weeks" | changes the page (opens, toggles or filters) | phone |
| button "Next three weeks" | changes the page (opens, toggles or filters) | phone |
| button "3 days" | changes the page (opens, toggles or filters) | phone |
| button "Recent changes Changes" | changes the page (opens, toggles or filters) | phone |
| button "Add a task" | changes the page (opens, toggles or filters) | phone |
| button "Say it to Tangent" | goes to / | phone |

### `/capture`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Open app →" | goes to / | laptop, phone |
| button "Hold to talk, or tap to type" | changes the page (opens, toggles or filters) | laptop, phone |

### `/projects`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | laptop, phone |
| button "New: add to Tangent" | goes to / | laptop |
| a "Home" | goes to / | laptop, phone |
| a "Calendar" | goes to /calendar | laptop, phone |
| a "Projects" | nothing (link to this page) | laptop, phone |
| a "All projects" | sends a request | laptop |
| button "Notifications" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Settings" | goes to /settings | laptop, phone |
| a "Bea: account settings" | goes to /settings/account | laptop |
| button "New Tangent" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Goes to: New project" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Say it" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Prep for my AP Chem final" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Start a robotics club at school" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Write my college essay drafts" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Get ready for the SAT in March" | changes the page (opens, toggles or filters) | laptop, phone |
| button "Start your first Tangent" | changes the page (opens, toggles or filters) | laptop, phone |

### `/projects/school`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | laptop, phone |
| button "New: add to Tangent" | goes to / | laptop |
| a "Home" | goes to / | laptop, phone |
| a "Calendar" | goes to /calendar | laptop, phone |
| a "Projects" | goes to /projects | laptop, phone |
| a "All projects" | sends a request | laptop |
| button "Notifications" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Settings" | goes to /settings | laptop, phone |
| a "Bea: account settings" | goes to /settings/account | laptop |
| button "Connect Canvas" | changes the page (opens, toggles or filters) | laptop, phone |

### `/settings`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| button "Notifications" | changes the page (opens, toggles or filters) | phone |
| a "What Tangent knows The facts it plans with, and what it stil" | goes to /settings/context | phone |
| a "Schedule and apps School hours, Canvas, calendars, and how m" | goes to /settings/schedule | phone |
| a "Notifications When Tangent nudges you, and when it stays qui" | goes to /settings/notifications | phone |
| a "Account Your name, look, and signing out." | goes to /settings/account | phone |
| a "Security Your password and how you sign in." | goes to /settings/security | phone |
| a "AI activity Everything Tangent changed for you, with undo." | goes to /settings/activity | phone |
| a "Your data Export it, see what's stored, or delete it." | not clicked (destructive or mailto, D19) | phone |
| a "Help and privacy Where your words go, the policies, and how " | goes to /settings/privacy | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | nothing (link to this page) | phone |

### `/settings/account`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| a "Notifications" | goes to /settings/notifications | phone |
| a "Schedule and apps" | goes to /settings/schedule | phone |
| a "Account" | nothing (link to this page) | phone |
| a "Security" | goes to /settings/security | phone |
| a "AI activity" | goes to /settings/activity | phone |
| a "Your data" | goes to /settings/data | phone |
| a "Help and privacy" | goes to /settings/privacy | phone |
| select "Not set Stay on top of school Make progress on bigger goals " | nothing (link to this page) | phone |
| button "Dark mode" | changes the page (opens, toggles or filters) | phone |
| button "Sign out" | not clicked (destructive or mailto, D19) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/settings/activity`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| button "Notifications" | changes the page (opens, toggles or filters) | phone |
| a "Account" | goes to /settings/account | phone |
| a "Security" | goes to /settings/security | phone |
| a "AI activity" | nothing (link to this page) | phone |
| a "Your data" | goes to /settings/data | phone |
| a "Help and privacy" | goes to /settings/privacy | phone |
| a "What Tangent knows" | goes to /settings/context | phone |
| select "Result" | nothing (link to this page) | phone |
| select "Type" | nothing (link to this page) | phone |
| button "7 days" | changes the page (opens, toggles or filters) | phone |
| button "30 days" | changes the page (opens, toggles or filters) | phone |
| button "90 days" | changes the page (opens, toggles or filters) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/settings/context`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| button "Notifications" | changes the page (opens, toggles or filters) | phone |
| a "Settings" | goes to /settings | phone |
| button "Goals, not asked yet" | changes the page (opens, toggles or filters) | phone |
| button "Classes & activities, not asked yet" | changes the page (opens, toggles or filters) | phone |
| button "Commitments, not asked yet" | changes the page (opens, toggles or filters) | phone |
| button "How you work, 2 facts" | changes the page (opens, toggles or filters) | phone |
| button "You're in 10th grade" | changes the page (opens, toggles or filters) | phone |
| button "You lock in when there's a real deadline" | changes the page (opens, toggles or filters) | phone |
| button "What's hard, 1 fact" | changes the page (opens, toggles or filters) | phone |
| button "You tend to forget things when they aren't written down" | not clicked (destructive or mailto, D19) | phone |
| button "Future, 1 fact" | changes the page (opens, toggles or filters) | phone |
| button "You're still figuring out what you're building toward, and t" | changes the page (opens, toggles or filters) | phone |
| button "Goals Not asked yet" | changes the page (opens, toggles or filters) | phone |
| button "Classes & activities Not asked yet" | changes the page (opens, toggles or filters) | phone |
| button "Commitments Not asked yet" | changes the page (opens, toggles or filters) | phone |
| button "How you work" | changes the page (opens, toggles or filters) | phone |
| button "What's hard" | changes the page (opens, toggles or filters) | phone |
| button "Future" | changes the page (opens, toggles or filters) | phone |
| a "AI activity" | goes to /settings/activity | phone |
| button "Dictate" | changes the page (opens, toggles or filters) | phone |
| button "Add to Goals" | changes the page (opens, toggles or filters) | phone |
| button "Add to Classes & activities" | changes the page (opens, toggles or filters) | phone |
| button "Add to Commitments" | changes the page (opens, toggles or filters) | phone |
| button "Add to How you work" | changes the page (opens, toggles or filters) | phone |
| button "Edit: You're in 10th grade" | changes the page (opens, toggles or filters) | phone |
| button "Forget: You're in 10th grade" | not clicked (destructive or mailto, D19) | phone |
| button "Edit: You lock in when there's a real deadline" | changes the page (opens, toggles or filters) | phone |
| button "Forget: You lock in when there's a real deadline" | not clicked (destructive or mailto, D19) | phone |
| button "Add to What's hard" | changes the page (opens, toggles or filters) | phone |
| button "Edit: You tend to forget things when they aren't written dow" | not clicked (destructive or mailto, D19) | phone |
| button "Forget: You tend to forget things when they aren't written d" | not clicked (destructive or mailto, D19) | phone |
| button "Add to Future" | changes the page (opens, toggles or filters) | phone |
| button "Edit: You're still figuring out what you're building toward," | changes the page (opens, toggles or filters) | phone |
| button "Forget: You're still figuring out what you're building towar" | not clicked (destructive or mailto, D19) | phone |
| button "Bring it in" | changes the page (opens, toggles or filters) | phone |
| button "Ask me one" | changes the page (opens, toggles or filters) | phone |
| button "Grill me now" | changes the page (opens, toggles or filters) | phone |
| a "Open" | goes to /settings/schedule | phone |
| button "Redo setup" | not clicked (destructive or mailto, D19) | phone |
| button "Forget everything" | not clicked (destructive or mailto, D19) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |

### `/settings/data`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| button "Notifications" | changes the page (opens, toggles or filters) | phone |
| a "Security" | goes to /settings/security | phone |
| a "AI activity" | goes to /settings/activity | phone |
| a "Your data" | nothing (link to this page) | phone |
| a "Help and privacy" | goes to /settings/privacy | phone |
| button "Show" | changes the page (opens, toggles or filters) | phone |
| a "Download" | nothing (link to this page) | phone |
| button "Clear" | not clicked (destructive or mailto, D19) | phone |
| button "Delete data" | not clicked (destructive or mailto, D19) | phone |
| button "Delete account" | not clicked (destructive or mailto, D19) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/settings/notifications`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| a "Notifications" | nothing (link to this page) | phone |
| a "Schedule and apps" | goes to /settings/schedule | phone |
| a "Account" | goes to /settings/account | phone |
| a "Security" | goes to /settings/security | phone |
| a "AI activity" | goes to /settings/activity | phone |
| a "Your data" | goes to /settings/data | phone |
| a "Help and privacy" | goes to /settings/privacy | phone |
| button "In-app popups" | changes the page (opens, toggles or filters) | phone |
| button "Quiet hours" | changes the page (opens, toggles or filters) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/settings/privacy`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| button "Notifications" | changes the page (opens, toggles or filters) | phone |
| a "Security" | goes to /settings/security | phone |
| a "AI activity" | goes to /settings/activity | phone |
| a "Your data" | goes to /settings/data | phone |
| a "Help and privacy" | nothing (link to this page) | phone |
| a "What Tangent knows" | goes to /settings/context | phone |
| a "Connections" | goes to /settings/schedule | phone |
| a "Read the privacy policy" | goes to /privacy | phone |
| a "Read the terms of use" | goes to /terms | phone |
| a "Read the page for parents" | goes to /parents | phone |
| button "Start tour" | goes to / | phone |
| a "Report a problem by email" | not clicked (destructive or mailto, D19) | phone |
| a "Email" | not clicked (destructive or mailto, D19) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/settings/schedule`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| a "Notifications" | goes to /settings/notifications | phone |
| a "What Tangent knows" | goes to /settings/context | phone |
| a "Schedule and apps" | nothing (link to this page) | phone |
| a "Account" | goes to /settings/account | phone |
| a "Security" | goes to /settings/security | phone |
| a "AI activity" | goes to /settings/activity | phone |
| a "Your data" | goes to /settings/data | phone |
| a "Help and privacy" | goes to /settings/privacy | phone |
| button "Connect" | changes the page (opens, toggles or filters) | phone |
| button "Choose .ics file" | nothing (link to this page) | phone |
| button "How do I get one?" | changes the page (opens, toggles or filters) | phone |
| button "Add" | changes the page (opens, toggles or filters) | phone |
| select "30 min 1 hr 1.5 hrs 2 hrs 2.5 hrs 3 hrs 3.5 hrs 4 hrs 4.5 hr" | nothing (link to this page) | phone |
| select "Sunday Monday Saturday" | nothing (link to this page) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/settings/security`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | phone |
| a "Notifications" | goes to /settings/notifications | phone |
| a "Account" | goes to /settings/account | phone |
| a "Security" | nothing (link to this page) | phone |
| a "AI activity" | goes to /settings/activity | phone |
| a "Your data" | goes to /settings/data | phone |
| a "Help and privacy" | goes to /settings/privacy | phone |
| button "Change password" | changes the page (opens, toggles or filters) | phone |
| button "Sign out everywhere" | not clicked (destructive or mailto, D19) | phone |
| a "Home" | goes to / | phone |
| a "Calendar" | goes to /calendar | phone |
| a "Projects" | goes to /projects | phone |
| a "Settings" | goes to /settings | phone |

### `/tangents`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | laptop, phone |
| button "New: add to Tangent" | goes to / | laptop |
| a "Home" | goes to / | laptop, phone |
| a "Calendar" | goes to /calendar | laptop, phone |
| a "Projects" | goes to /projects | laptop, phone |
| a "All projects" | sends a request | laptop |
| button "Notifications" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Settings" | goes to /settings | laptop, phone |
| a "Bea: account settings" | goes to /settings/account | laptop |
| button "Start your first Tangent" | changes the page (opens, toggles or filters) | laptop, phone |

### `/tasks`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent, go to the capture home" | goes to /capture | laptop, phone |
| button "New: add to Tangent" | goes to / | laptop |
| a "Home" | goes to / | laptop, phone |
| a "Calendar" | goes to /calendar | laptop, phone |
| a "Projects" | goes to /projects | laptop, phone |
| a "All projects" | sends a request | laptop |
| button "Notifications" | changes the page (opens, toggles or filters) | laptop, phone |
| a "Settings" | goes to /settings | laptop, phone |
| a "Bea: account settings" | goes to /settings/account | laptop |
| a "To do" | goes to /capture | laptop, phone |

### `/welcome`, signed in (B)

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent home" | goes to / | laptop, phone |
| a "Sign in" | goes to / | laptop, phone |
| a "Request an invite" | goes to / | laptop, phone |
| a "Read the parents' page" | goes to /parents | laptop, phone |
| summary "Who is Tangent for?" | changes the page (opens, toggles or filters) | laptop, phone |
| summary "What does it cost?" | changes the page (opens, toggles or filters) | laptop, phone |
| summary "Does it work with Canvas?" | changes the page (opens, toggles or filters) | laptop, phone |
| summary "What happens to what I tell it?" | changes the page (opens, toggles or filters) | laptop, phone |
| summary "Will it nag me?" | changes the page (opens, toggles or filters) | laptop, phone |
| a "I have an account" | goes to / | laptop, phone |
| a "Privacy" | goes to /privacy | laptop, phone |
| a "Terms" | goes to /terms | laptop, phone |
| a "For parents" | goes to /parents | laptop, phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | laptop, phone |

### `/`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent home" | nothing (link to this page) | phone |
| a "Sign in" | goes to /signin | phone |
| a "Request an invite" | goes to /signin | phone |
| a "Read the parents' page" | goes to /parents | phone |
| summary "Who is Tangent for?" | changes the page (opens, toggles or filters) | phone |
| summary "What does it cost?" | changes the page (opens, toggles or filters) | phone |
| summary "Does it work with Canvas?" | changes the page (opens, toggles or filters) | phone |
| summary "What happens to what I tell it?" | changes the page (opens, toggles or filters) | phone |
| summary "Will it nag me?" | changes the page (opens, toggles or filters) | phone |
| a "I have an account" | goes to /signin | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | goes to /terms | phone |
| a "For parents" | goes to /parents | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |

### `/goodbye`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| a "start fresh" | goes to /signin | phone |

### `/no-such-page`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| button "Sign in" | nothing (link to this page) | phone |
| button "Create account" | changes the page (opens, toggles or filters) | phone |
| button "Continue with Google" | goes to /v3/signin/identifier | phone |
| button "Password" | changes the page (opens, toggles or filters) | phone |
| button "Email code" | changes the page (opens, toggles or filters) | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | goes to /terms | phone |
| a "For parents" | goes to /parents | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |

### `/not-yet`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| button "Sign in" | nothing (link to this page) | phone |
| button "Create account" | changes the page (opens, toggles or filters) | phone |
| button "Continue with Google" | goes to /v3/signin/identifier | phone |
| button "Password" | changes the page (opens, toggles or filters) | phone |
| button "Email code" | changes the page (opens, toggles or filters) | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | goes to /terms | phone |
| a "For parents" | goes to /parents | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |

### `/parents`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent home" | goes to / | phone |
| a "Sign in" | goes to /signin | phone |
| a "Request an invite" | goes to /signin | phone |
| a "Privacy policy" | goes to /privacy | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | goes to /terms | phone |
| a "For parents" | sends a request | phone |

### `/privacy`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent home" | goes to / | phone |
| a "Sign in" | goes to /signin | phone |
| a "Request an invite" | goes to /signin | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |
| a "For parents" | goes to /parents | phone |
| a "Privacy" | sends a request | phone |
| a "Terms" | goes to /terms | phone |

### `/signin`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| button "Sign in" | nothing (link to this page) | phone |
| button "Create account" | changes the page (opens, toggles or filters) | phone |
| button "Continue with Google" | goes to /v3/signin/identifier | phone |
| button "Password" | changes the page (opens, toggles or filters) | phone |
| button "Email code" | changes the page (opens, toggles or filters) | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | goes to /terms | phone |
| a "For parents" | goes to /parents | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |

### `/terms`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| a "Tangent home" | goes to / | phone |
| a "Sign in" | goes to /signin | phone |
| a "Request an invite" | goes to /signin | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |
| a "Privacy policy" | goes to /privacy | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | sends a request | phone |
| a "For parents" | goes to /parents | phone |

### `/waitlist`, signedOut

| Control | Expected result | Seen at |
|---|---|---|
| button "Sign in" | nothing (link to this page) | phone |
| button "Create account" | changes the page (opens, toggles or filters) | phone |
| button "Continue with Google" | goes to /v3/signin/identifier | phone |
| button "Password" | changes the page (opens, toggles or filters) | phone |
| button "Email code" | changes the page (opens, toggles or filters) | phone |
| a "Privacy" | goes to /privacy | phone |
| a "Terms" | goes to /terms | phone |
| a "For parents" | goes to /parents | phone |
| a "tangentai.admin@gmail.com" | not clicked (destructive or mailto, D19) | phone |

## API routes

Expected for every route: signed out → 401 (or the sign-in redirect); someone else's id → no change and no data (D17);
over a length limit → 413 (B8); over the rate limit → 429 with Retry-After (B7); errors never carry a stack trace or SQL.

| Route | Methods |
|---|---|
| `/api/account/delete` | POST |
| `/api/actions` | GET,POST |
| `/api/age` | POST |
| `/api/ai-activity` | GET,POST,DELETE |
| `/api/ai-activity/[id]` | DELETE |
| `/api/brief-config` | GET,POST |
| `/api/brief-sources/find` | POST (AI) |
| `/api/canvas/connect` | GET,POST |
| `/api/canvas/disconnect` | POST |
| `/api/canvas/status` | GET |
| `/api/capacity` | POST |
| `/api/changesets` | GET,POST |
| `/api/changesets/[id]` | PATCH |
| `/api/changesets/[id]/confirm` | POST |
| `/api/changesets/[id]/discard` | POST |
| `/api/changesets/[id]/shown` | POST |
| `/api/changesets/[id]/undo` | POST |
| `/api/chat` | POST (AI) |
| `/api/commitments` | GET,PUT,POST |
| `/api/confirm` | GET,POST |
| `/api/context` | GET,POST |
| `/api/context/usage` | GET |
| `/api/cron/canvas` | GET (cron secret) |
| `/api/cron/daily-brief` | GET (cron secret) |
| `/api/cron/proactive` | GET (cron secret) |
| `/api/daily-brief` | POST (AI) |
| `/api/events` | POST |
| `/api/export` | GET |
| `/api/follow-up` | GET,POST |
| `/api/grill` | POST (AI) |
| `/api/grill-queue` | GET,POST |
| `/api/health` | GET (public) |
| `/api/notifications` | GET,POST |
| `/api/onboarding` | POST,PATCH,DELETE |
| `/api/opened` | POST |
| `/api/path` | GET,POST |
| `/api/path-intake` | POST (AI) |
| `/api/plans` | GET,POST |
| `/api/proactive` | POST (AI) |
| `/api/questions` | GET,POST |
| `/api/reschedule` | POST |
| `/api/reset` | POST |
| `/api/rounds` | GET,POST |
| `/api/rounds/review` | GET,POST (AI) |
| `/api/sessions` | GET,POST |
| `/api/settings` | GET,PATCH |
| `/api/short-titles` | POST (AI) |
| `/api/state` | GET,PUT |
| `/api/tasks` | GET,POST |
| `/api/today` | POST |
| `/api/voice` | GET,POST (AI) |
| `/api/voice-browser` | POST (AI) |
| `/api/voice-token` | POST (AI) |
| `/api/waitlist` | POST (public) |
| `/auth/callback` | GET |
| `/auth/magic-link` | POST |
| `/auth/password` | POST |
| `/auth/password/set` | POST |
| `/auth/recover` | POST |
| `/auth/signout` | POST |
| `/auth/signup` | POST |
| `/auth/verify` | POST |
