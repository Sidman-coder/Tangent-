# Bug bash: findings (Phase 2 onward)

Each finding: ID, severity (Blocker / Major / Minor / Polish), where, steps, expected vs actual, evidence, root cause, status.
K-items (Phase 1) are in PROGRESS.md and DECISIONS.md.

## B1 · Major · /api/state (and every signed-in read) after a session refresh
- **Steps:** use a session whose access token has expired, so the server refreshes it, then load any signed-in page or `GET /api/state`.
- **Expected:** the page loads.
- **Actual:** sometimes `500` with an empty body; the app gets "Unexpected end of JSON input". Server log: `Error: [store] getAppState: JWT issued at future` `code: 'PGRST303'`.
- **Evidence [ran]:** twice, `tests/bugbash/setup/onboard-a.spec.ts` (first run) and `tests/bugbash/isolation.spec.ts` (first run), at the first request of a stored session; server log `scratchpad/server3003.log`.
- **Root cause:** a freshly issued JWT can carry an `iat` a moment ahead of PostgREST's clock; PostgREST rejects it (401 PGRST303) and `lib/store.ts` `fail()` throws. `app/api/state/route.ts` has no catch, so Next answers an empty 500. Nothing retried. About once an hour per student (token lifetime).
- **Status:** fixed 706d91d (`lib/supabase/skew-retry.ts`, retried in the server Supabase client; test `lib/skew-retry.test.ts`). The empty-body 500 itself: B3.

## B2 · Major (security) · a foreign id answers 500 with raw SQL
- **Steps:** as B, `POST /api/sessions {action:"open", scope:{type:"task", taskId:<A's task>}}`, or `POST /api/context {action:"remember", fact, projectId:<A's project>}`.
- **Expected:** a plain "not found"; nothing created.
- **Actual:** `500 {"error":"[store] createChatSession: insert or update on table \"chat_sessions\" violates foreign key constraint …"}`. Nothing of A's changed (the composite foreign key refuses it), but the table and constraint names reach the client.
- **Evidence [ran]:** `tests/bugbash/isolation.spec.ts`, 53 calls as B with A's ids: A's data unchanged, no A text in any response; these two 500s.
- **Root cause:** route catch blocks return `e.message`.
- **Status:** fixed 2b3c5a5 (with B3).

## B3 · Major (security) · caught errors go to the client as raw text, uncaught ones as an empty 500
- **Where:** 13 route catch blocks returned `{ error: e.message }` (brief-config, brief-sources/find, chat (2), confirm, context, cron/daily-brief, cron/proactive, daily-brief, notifications, plans, sessions, state PUT, voice-token); routes without a catch (e.g. `GET /api/state`) answered an empty 500.
- **Expected:** a plain sentence, never Postgres/PostgREST/store text; the reason in the server log only.
- **Root cause:** no shared error answer; `withUser` didn't catch.
- **Status:** fixed 2b3c5a5 (`lib/api-error.ts`, `withUser` catch-all; guard `lib/api-error.test.ts`).

## B4 · Minor · renaming someone else's (or a deleted) chat says ok
- **Steps:** as B, `POST /api/sessions {action:"rename", sessionId:<A's chat>, title}`.
- **Expected:** 404; **Actual:** `200 {ok:true}`, nothing renamed (false success).
- **Evidence [ran]:** `tests/bugbash/isolation.spec.ts` (now asserts no non-idempotent call on a foreign id claims success).
- **Root cause:** the route ignored `renameChatSession`'s boolean. Deletes and dismissals that find nothing stay ok on purpose (D17).
- **Status:** fixed 5998de3.

## B5 · Minor security · zod and source-map-js advisories (npm audit)
- **Evidence [ran]:** `npm audit --omit=dev` listed zod <4.6.6 (GHSA-mrhx-c7xc-m3w5, memory on oversized collections) and source-map-js 1.2.1 (GHSA-68fv-2mgg-jv7q).
- **Fix:** `npm audit fix` (lockfile only): zod 4.6.7, source-map-js 1.2.4. Within the existing semver ranges.
- **Status:** fixed faf64b1 (`npm audit --omit=dev` now lists only next and its postcss).

## B6 · Major security · Next.js 14.2.35 advisories need a major upgrade
- **Evidence [ran]:** `npm audit --omit=dev` lists 26 Next advisories (1 critical) and postcss (bundled by Next). 14.2.35 is the last 14.x (`npm view next versions`); the fix is Next 15/16, which brings React 19 and async `cookies()`/`headers()`.
- **Exposure [code]:** on Vercel, not Windows-hosted; no `"use server"` actions; no `images`/`rewrites` in `next.config.mjs` (local images only); middleware is the auth gate.
- **Status:** NEEDS-SID item 3 (a framework upgrade isn't a smallest fix and can't be proven safe unattended).

## B7 · Major security · no per-student or per-IP request limits
- **Evidence [code]:** before this fix, only failed passwords (`lib/auth/password.ts`, 5 per 15 min) and the daily AI budget (`lib/ai/call.ts`) were limited. One tab or script could send unlimited AI calls up to the budget, unlimited writes, and unlimited code checks or sign-up emails. Supabase's per-IP limits see Vercel's IP for server-side calls, so they don't tell students apart.
- **Fix:** `lib/rate-limit.ts` (sliding window, in memory, no schema) applied in `middleware.ts`. AI routes: 30/min per student, 300/min per IP. Writes: 150/min per student, 1500/min per IP. Sign-in routes: 10 per 10 min per email, 60 per 10 min per IP. Over: `429 {code:"rate_limited", error:"That's a lot at once. Wait a minute, then try again."}` with `Retry-After`. Reads aren't limited. Test `lib/rate-limit.test.ts`; live `tests/bugbash/limits.spec.ts`.
- **Status:** fixed 16aa3ff. Live [ran] `tests/bugbash/limits.spec.ts` on port 3004: first 429 at write 103 (B's isolation writes shared the window), `Retry-After: 33`, reads still 200; 11th code check for one email 429.

## B8 · Major security · text fields had no server-side length limit
- **Evidence [code]:** only some routes trimmed (`facts` 300, context import 80,000, changesets 20,000). Task titles, notes, chat messages and settings fields reached the database at any length.
- **Fix:** `lib/text-limits.ts` checked once in `withUser` (every signed-in route). Titles, names and ids: 500. Notes, messages, pasted text: 20,000. Anything else: 10,000. Context import: 80,000. Whole body: 1 MB. Over: `413 {code:"too_long", error:"That's too long to save. Shorten it and try again."}`; nothing is cut quietly. Test `lib/text-limits.test.ts`; live `tests/bugbash/limits.spec.ts`.
- **Status:** fixed e0f8ffe. Live [ran] `tests/bugbash/limits.spec.ts`: 5,000-character title 413 with the plain sentence, nothing saved; 5,000-character notes 200.

## B9 · Minor · no "Report a problem" in Help and privacy
- **Fix:** a "Report a problem" row on `/settings/privacy` (Get help) opens `mailto:tangentai.admin@gmail.com` with the page the student came from and the local time; no name, email or content.
- **Status:** fixed be3c3f1.

## B10 · Major · React error #310 on every app open and every old address
- **Where:** `/` with no `tg_entered` cookie (every new browser session, signed in), `/?capture=1`, `/today`, `/ai`, `/path`. Phone and laptop.
- **Steps:** signed in, open `/today` (or open the app in a new browser session).
- **Expected:** lands on `/` (or `/capture`) with a clean console. **Actual:** lands, but logs `Minified React error #310` (hooks order) from Next's AppRouter.
- **Evidence [ran]:** `tests/bugbash/redirects.spec.ts` failed 5 of 8 on the old build; the sweep found it on `/today` (`docs/bugbash/raw/sweep/phone-light-B-_today.json`).
- **Root cause:** those pages called `redirect()` while `app/(app)/loading.tsx` streams, so Next 14.2's client router handles the redirect and trips #310. The settings redirects don't go through that path and are clean.
- **Fix:** redirect before rendering, in middleware after the gate (signed-out visits still go to sign-in and come back): `entryRedirect` in `lib/entry.ts` (unit test `lib/entry.test.ts`). The three legacy page files are gone; `app/(app)/page.tsx` just renders Today.
- **Status:** fixed f0f8d7b. Live [ran]: `redirects.spec.ts` 8/8 on phone-light and laptop-light; `gate.spec.ts` 5/5.

## B11 · Minor (a11y) · the New Tangent dialog doesn't close with Escape
- **Where:** `/projects` "New Tangent" and `/tangents` "Start your first Tangent". Phone and laptop.
- **Steps:** open the dialog, press Escape.
- **Expected:** it closes, like Cancel (every other modal in the app does). **Actual:** it stays open; on a keyboard, the only way out is tabbing to the X.
- **Evidence [ran]:** the sweep at phone-light as B. After "New Tangent", every later control on the page timed out because the open dialog covered it (`docs/bugbash/raw/sweep/phone-light-B-_projects.json`, `…_tangents.json`).
- **Root cause:** `components/tangents/NewPathDialog.tsx` has no keydown handler. `DeletePathDialog` has one.
- **Fix:** the same Escape handler as `DeletePathDialog`, calling `onCancel`. Focus mode (`FocusView`) is left alone: it's a timer with its own Stop button, and Escape would end the session.
- **Status:** fixed 3e6e62f. `tests/bugbash/escape.spec.ts` failed 4/4 dialog cases on the old build and passes 6/6 at phone-light and laptop-light on the new one [ran].

## B12 · Minor · first sign-up screen says only the name is required, but age is too
- **Where:** first-run setup, screen 1 ("Hey, I'm Tangent. Who are you?"), whenever age is asked (new students; Redo setup on another device).
- **Steps:** sign up, type a first name, leave age empty.
- **Expected:** the copy matches what Continue needs. **Actual:** "Only your name is required." while Continue stays disabled until an age is chosen.
- **Evidence [ran]:** the escape test's page snapshot as B after Redo setup: name "Bea" filled, Continue `[disabled]`, age "Choose your age" (`test-results/escape-…-phone-light/error-context.md`).
- **Root cause:** the subline in `components/FirstRun.tsx` is fixed text; the age field is conditional (`askAge`) and required (`ready = canContinue && (!askAge || age)`).
- **Fix:** `aboutSubline(askAge)` in `lib/onboarding.ts` says "Only your name and age are required." when age is on the screen. Unit test in `lib/onboarding.test.ts` failed before the fix and passes after [ran].
- **Status:** fixed 07fe7cf. Live [ran]: `journey1.spec.ts` (phone-light) sees "Only your name and age are required." with Continue disabled until age is chosen.

## B13 · Minor (a11y) · buttons are smaller than 44px to tap on a phone
- **Where:** phone width, signed in and out: small buttons (Add a task, Connect Canvas, Request an invite), chips and calendar filters, the task check, the setup sheet's mic and Answer, the `/capture` page (lens tabs, check, Start, Open app →), footer Privacy/Terms, What Tangent knows (Edit/Forget, the Tell box, map points).
- **Steps:** at 390 px, tap 21.5 px from the centre of the control (just inside a 44 px square).
- **Expected:** every pressable thing has a 44 px hit area (TANGENT-STYLE `--tap`). **Actual:** the tap lands on the background or a neighbour; hit areas were 41–42 px, and some controls had none.
- **Evidence [ran]:** the sweep's tap probe; then `tests/bugbash/tap-targets.spec.ts` failed 14/14 pages at phone-light on the old build, each miss listing what the tap hit instead (e.g. `Add a task 91x36 (short; got section.calendar-agenda-shell)`).
- **Root cause:** the shared `::after` hit areas set their inset as if the control had no border, but the inset counts from inside the 1–1.5 px border, so each fell 2–3 px short. The calendar filter row scrolls sideways, which clipped its chips' hit areas. Two neighbouring hit areas in the setup sheet overlapped (8 px gap). The capture page, footer links, fact buttons, Tell box and map points had no hit area.
- **Fix (CSS only, same look):** insets add the border back (`ui.css`: sm button, chip, filter chip, task check; `get-to-know-you.css`: mic and Answer, gap 10 px); room inside the filter scroller (`calendar.css`); centred 44 px hit areas on the capture controls and map points; `min-width: 44px` on the footer links and fact buttons; a 44 px Tell box. Map points shrunk by depth are exempt (D30). Screenshots after: scratchpad `b13-*.png`, layout unchanged.
- **Status:** fixed 9ecf055. `tap-targets.spec.ts` 14/14 at phone-light on the new build [ran].

## B14 · Minor (a11y) · screen readers hear names that don't match the text; "Not asked yet" is low contrast
- **Where:** laptop sidebar account link (every signed-in page); What Tangent knows map (`/settings`, `/settings/context`), both themes.
- **Steps:** run axe (WCAG 2.1 AA) on any signed-in page at 1440 px, and on `/settings/context` at any size.
- **Expected:** no serious violations. **Actual:** `label-content-name-mismatch` (serious) on the account link and every empty map area; `color-contrast` (serious) on "Not asked yet" (4.29:1 and 4.05:1 at full opacity).
- **Evidence [ran]:** `tests/bugbash/a11y.spec.ts` 36 failed / 68 passed on the old build (`docs/bugbash/raw/a11y/*.json`).
- **Root cause:** the account link's text is "S" + "Sam" (the avatar letter counts as text even though it's `aria-hidden`), which isn't in its label "Sam: account settings". Map pills read "Goals" + "Not asked yet" run together, with no space between. Project satellites cut the name in the text ("Isolation check proje…"), so it no longer matches the full name in the label. "Not asked yet" was 70% ink.
- **Fix:** the avatar letter is drawn with CSS (`data-initial`); a space between the area name and "Not asked yet"; satellites cut by CSS (`max-width: 22ch`), not in the text; "Not asked yet" at 80% ink. The other a11y findings were test issues: signed out, an unknown path goes to sign-in (D31); depth-faded map points (D32).
- **Status:** fixed b95a204. `a11y.spec.ts` 108/108 at phone and laptop, light and dark [ran]; screenshot scratchpad `b14-ctx.png`.

## B15 · Minor · the calendar's "add on this date" link opens the Add form under the day panel
- **Where:** `/calendar?date=YYYY-MM-DD&add=1` (the deep link the calendar supports for "jump straight into adding"), phone and laptop.
- **Steps:** open `/calendar?date=2026-12-02&add=1`, type a title, press Add.
- **Expected:** the task is added. **Actual:** the day panel opens too, on top; its scrim covers the form, so Add can't be pressed.
- **Evidence [ran]:** `tests/bugbash/forms.spec.ts` failed at `add.dblclick()` on the old build at phone-light and laptop-light: "`<div class="ui-sheet-scrim">` … intercepts pointer events".
- **Root cause:** the deep link calls `openTaskDate()` (which selects the day, so its panel opens) and then opens the form. The in-app "Add task for this day" closes the panel first (`setSelectedDay(null)`); the deep link didn't.
- **Fix:** the deep link closes the day panel as the in-app button does. Also found in the same test: the same title on the same date is one task by design (D33), a test issue.
- **Status:** fixed 3304565. `forms.spec.ts` 2/2, run twice back to back [ran].

## B16 · Minor · page loads use up the per-minute AI allowance chat and voice share
- **Where:** `lib/rate-limit.ts` (added in this bash); every signed-in page load (the bell POSTs `/api/proactive`).
- **Steps:** as one student, load app pages about 15 times in a minute, then send a chat message.
- **Expected:** the chat message goes through. **Actual:** the page-load checks count against the 30/min AI limit, so it fills up; later AI calls in that minute get 429 "That's a lot at once."
- **Evidence [ran]:** `forms.spec.ts` run twice back to back on the old build: "429 POST /api/proactive" ×5–6 and "429 POST /api/short-titles" ×6–7 in each run. `lib/rate-limit.test.ts` "limitKind('POST','/api/proactive')" expected write, got ai.
- **Root cause:** `/api/proactive` was in the AI routes, but it makes at most one model call per 4 hours per student (`lib/proactive.ts`). Its spend is covered by that throttle and the daily budget.
- **Fix:** `/api/proactive` counts as a write (150/min), with a unit test.
- **Status:** fixed e60136c. Rate-limit test 3/3; `forms.spec.ts` passes twice back to back with no 429s [ran].

## B17 · Major · Calendar, All tasks and School load forever when Tangent can't be reached
- **Where:** `/calendar`, `/tasks`, `/projects/school`, phone and laptop.
- **Steps:** open any of them while `/api/tasks` fails (server error, timeout, or no connection).
- **Expected:** the page says it can't load, in plain words, and recovers when it can. **Actual:** a loading skeleton (or a blank page on `/tasks`) with `aria-busy="true"`, forever, with no message.
- **Evidence [ran]:** `tests/bugbash/failures.spec.ts` "every /api/* 500" and "timeout" on the old build: `/calendar`, `/projects/school`, `/tasks` `busy: true` at phone-light and laptop-light.
- **Root cause:** `AppStateProvider` records `error` when the load fails, but these pages only check `!state`, so they show the loading state until data arrives.
- **Fix:** a shared `components/ui/LoadError.tsx` (EmptyState: "Can't reach Tangent right now. Your things are safe. Tangent keeps trying on its own." and a "Try again" button) replaces the skeleton when `!state && error`. The provider keeps polling every 4 s, so the page fills in by itself when the connection returns. The spec now also requires the message on these pages. Same run: the back/reload test closes Home's daily question first (D34), a test issue.
- **Status:** fixed e7a3d1e; `failures.spec.ts` 12/12 at phone-light and laptop-light [ran]. Screenshots scratchpad `b17-phone_tasks.png`, `b17-laptop_calendar.png`.

## B18 · Major · a long task or project name makes Home wider than a phone
- **Where:** Home (`/`), Today's time groups, phone.
- **Steps:** as B, add a task today with a 480-character name in a project with a long name; open Home at 390px.
- **Expected:** the page fits the screen; the project header ellipsizes and the title wraps. **Actual:** Home is 914px wide on a 390px phone, so the phone zooms the whole page out (522px sideways at the set viewport).
- **Evidence [ran]:** `tests/bugbash/time-edges.spec.ts` "200 tasks and 15 projects" (390 `/` sideways 517px) and the new "long project name on Today › Home stays on screen" (received 522 before the fix).
- **Root cause:** `.today-block` is a grid item in `.today-section` with the default `min-width: auto`, so the track grows to the min-content of its nowrap project header and the title row instead of ellipsizing.
- **Fix:** `.today-block { min-width: 0; }` in `components/today/today.css`. The test harness also measured sideways scroll against `innerWidth`, which an emulated phone widens to fit the content; it now uses the set viewport (D36).
- **Status:** fixed; the B18 test passes at phone-light and laptop-light on the rebuilt server [ran].

## B19 · Polish · a long next title fills Home's greeting
- **Where:** Home greeting line ("4 left today · next: … at 8:00 AM"), any size.
- **Steps:** have the next timed item today carry a long title (a pasted paragraph, a long Canvas name).
- **Expected:** one glance: the title shortened. **Actual:** the whole title, 12 lines at 390px for a 480-character title [ran] screenshot `docs/bugbash/raw/time/heavy-390-_.png`.
- **Root cause:** `glanceLine` (`lib/today-sections.ts`) put `next.title` in whole.
- **Fix:** it uses the existing `clipTitle` (word break plus ellipsis) at 36 characters.
- **Status:** fixed; `lib/today-sections.test.ts` "glance line shortens a long next title" failed before, passes after [ran].

## B20 · Minor · Escape doesn't close "How did it go?"
- **Where:** the card that opens after Done (Home, Calendar, task detail), also "Why not today?" and the saved note. Any size, keyboard.
- **Steps:** mark a task Done; the card opens with focus on its first chip; press Escape.
- **Expected:** the card skips, like its Skip. **Actual:** nothing; focus stays in the card and on a phone it keeps covering Home's buttons [ran] phone-light sweep of B `/` ("Hide until tomorrow", "COMING UP": `div.step-follow role=dialog` intercepts pointer events), `tests/bugbash/step-follow.spec.ts` failed at phone-light and laptop-light (still visible after Escape).
- **Root cause:** `components/today/StepFollowUp.tsx` is a non-modal `role="dialog"` that takes focus but has no Escape handling.
- **Fix:** an `onKeyDown` on each variant: Escape calls the same Skip/Close the card's own buttons call.
- **Status:** fixed; `step-follow.spec.ts` "Escape closes the card" passes at phone-light and laptop-light on the rebuilt server [ran].

## B21 · Polish · a short task title is a narrow tap target
- **Where:** task rows' title button (opens the task), phone (under 768px): Tasks, Projects, Calendar list.
- **Steps:** have a task with a short title ("Hw", "x"); tap beside the letters.
- **Expected:** a 44px target (TANGENT-STYLE --tap, as B13). **Actual:** 44px tall but only as wide as the words: 9px for "x", 23px for "Hw" [ran] phone-light sweep B `/tasks` ("X 9x44, got div.ui-task-row-main"), `tap-targets.spec.ts` "short task title" received 23.25.
- **Root cause:** `.ui-task-title-button { width: fit-content }`; B13 only added block padding.
- **Fix:** `min-width: 44px` in the same phone rule (`components/ui/ui.css`).
- **Status:** fixed; `tap-targets.spec.ts` 15/15 at phone-light on the rebuilt server [ran].

## B22 · Major · on a phone, Month shows nothing on a day with one or two steps
- **Where:** Calendar → Month, phone (720px and under).
- **Steps:** have one step on a day; open Month on a phone.
- **Expected:** a short colour bar under the date (the phone design). **Actual:** the bar is 0px wide, so the day looks empty and the step can't be pressed or dragged; only days with "+N more" showed bars [ran] probe at 390px: `.cal-event` 0x5; `tests/bugbash/month-view.spec.ts` "a day with one step shows it" failed at phone-light ("hidden"), passed at laptop-light. Found by journey 6 (D39).
- **Root cause:** on phones `.cal-event { width: 100% }` of `.cal-events`, and `.cal-events` sits in a centred column (`.cal-day { align-items: center }`), so it shrank to its contents; bars alone have no content width.
- **Fix:** `.calendar-page .cal-events { align-self: stretch }` in the phone rule (`app/(app)/calendar/calendar.css`).
- **Status:** fixed; `month-view.spec.ts` passes at phone-light and laptop-light on the rebuilt server [ran].

## B23 · Minor · after dragging a step in Month, the next tap does nothing
- **Where:** Calendar → Month, drag a step to another day (mouse or long press).
- **Steps:** drag a step to another day; then tap any day or step.
- **Expected:** the day panel (or the step) opens. **Actual:** the first tap is ignored; the second works [ran] probe: no click event from the drop; panel count 0 after the 1st click, 1 after the 2nd; `month-view.spec.ts` "after a drag, the next tap on a day opens it" failed before the fix. Found by journey 6.
- **Root cause:** `useMonthDrag` skips the click that ends a drag with a flag cleared only by the next click. The drop moves the step to its new day before the click, so that click never reaches a step or a day and the flag stayed armed for the student's next tap. Escape-cancelling a drag armed it the same way.
- **Fix:** the skip lasts until the end of the pointerup's task (the click a drag makes comes in that task); Escape arms it on the button's release (`components/calendar/useMonthDrag.ts`).
- **Status:** fixed; `month-view.spec.ts` 3/3 (incl. a drag that ends on its own day still doesn't open the step) and `journey6.spec.ts` 2/2 on the rebuilt server [ran].

## B24 · Major · "Plan this" on a goal that mentions class or "due" asks a question instead of planning
- **Where:** Home → talk-first answer → "Plan this"; also any message routed to plan (forcePlan) or to a task (forceTask).
- **Steps:** ask "I want to get better at public speaking for class, how do I start?"; tap "Plan this".
- **Expected:** a plan brief with Confirm. **Actual:** a chat reply asking "Do you want me to turn this into a week-long practice plan…?" [ran] journey 3 ended "settled"; server log: `talk route: plan home` → `needsAgentTools matched "class" (canvas keyword)` → agent loop → assistant_reply.
- **Root cause:** `lib/voice-handler.ts` sent every message with a Canvas word ("class", "due", "?") to the agent tool loop, even when the student had already asked to plan; the loop answers in chat.
- **Fix:** `agentToolsFor(text, opts)` in `lib/agent-route.ts`: a plan or task request uses the loop only when it names a data source (`needsDataTools`); the voice handler calls it.
- **Status:** fixed; `lib/agent-route.test.ts` B24 test failed before, passes after; journeys 3 and 7 pass at phone-light and laptop-light on the rebuilt server [ran].

## B25 · Major · "Start this" on a Tangent answers and asks "Want me to plan it?" again
- **Where:** Tangents → an idea → "Start this".
- **Steps:** open a Tangent; tap "Start this" on an idea.
- **Expected:** Home plans it and offers Confirm (ROUND4-PLAN.md: it goes to Home's planning flow and creates the project). **Actual:** an answer plus "Want me to plan it?" — the student asked twice [ran] journey 8 timed out on the answer; server log routed it `answer`.
- **Root cause:** "Start this" sends "Plan: <goal>" (`lib/tangent-start.ts`); Round 5A's talk-first routing (`lib/pipeline/talk-route.ts`) didn't count that label as a request to plan.
- **Fix:** `PLAN_LABEL` (`/^plan\s*:\s*\S/i`) routes like an explicit plan request.
- **Status:** fixed; `lib/pipeline/talk-route.test.ts` B25 test failed before, passes after; server log on the rebuilt server shows `talk route: plan home` and a plan brief with Confirm [ran] (journey 8 harness re-run pending).

## B26 · Minor · answering the daily question with the choice it offers is treated as a skip
- **Where:** Home → "One question" sheet ("You said things slip your mind. What do you forget most: assignments, dates, or stuff people tell you?"), any size.
- **Steps:** type "assignments" (the first choice the question names); tap Answer.
- **Expected:** "Got it. Tangent will plan with that." and the fact is saved. **Actual:** "No problem. Tangent will leave that one." and nothing is saved [ran] user simulation (Sam, step 1→2), screenshot `docs/bugbash/sims/sam-patel-step2.png`; `lib/student/follow-ups.test.ts` B26 test failed (`kind: 'empty'`).
- **Root cause:** `replyFor` (`lib/student/follow-ups.ts`) drops vague answers with `isVagueValue`, whose pattern counts "assignment(s)" as vague (like "a big test"); it didn't know the question itself offered that word.
- **Fix:** an answer that is exactly one of the choices listed after the question's colon is always an answer.
- **Status:** fixed; B26 test passes, 14/14 in follow-ups.test.ts [ran]. Live re-check after the next rebuild.

## B27 · Major · "plan this" in a step's chat describes a plan and asks, instead of drafting one
- **Where:** any step → its sheet → "Ask about …" box (`components/chat/InlineAsk.tsx`), when the step's notes name a source word ("syllabus", "email", "canvas").
- **Steps:** capture "algebra test friday"; open it; type "plan this".
- **Expected:** a draft plan with Confirm (talk route `plan`). **Actual:** a text plan ending "I can add these as study sessions with deadlines. Want me to?"; nothing to save [ran] user simulation (Sam, step 5→6), `docs/bugbash/sims/sam-patel-step6.png`; server log `talk route: plan task` → `Detected Gmail/Canvas/Calendar command — running agent tool loop` → `assistant_reply`.
- **Root cause:** the chat route appends the step's note ("(The student is asking about this one task: …" plus its notes) to the request. `ownWords()` (`lib/agent-route.ts`) cut the project note and the answers but not the step note, so "syllabus" in the step's tidy notes counted as the student naming a data source (B24's `needsDataTools`).
- **Fix:** `ownWords()` also cuts at the step note.
- **Status:** fixed; `lib/agent-route.test.ts` B27 test failed before, passes after (6/6) [ran]. Live [ran] on the rebuilt :3004 (signed in as B): "plan this" in the Algebra test chat showed the draft "New plan: Algebra Test Prep Week" with Confirm/Discard; server `talk route: plan task`, no tool loop.

## B28 · Major · A step's or the calendar's ask box can answer "What did you mean?" with no way to reply
- **Where:** step sheet "Ask about …" and the calendar rail's ask box (`components/chat/InlineAsk.tsx`).
- **Steps:** in a step's chat, after Tangent offers something, reply "yes".
- **Expected:** Tangent talks back (the box has no intent taps). **Actual:** the reply "What did you mean?" with none of its three taps (Make a plan / Just add one task / Just talking); typing again starts over [ran] user simulation (Sam, step 7), `docs/bugbash/sims/sam-patel-step7.png`; server log `talk route: add task` → route clarify.
- **Root cause:** the router's "clarify" route always asks the intent question. Home and the palette's hand-off render its taps; InlineAsk only renders text, and sends `clarify: false`, which gates only the plan questions, not this one.
- **Fix:** the chat route passes `intentTaps: showsIntentTaps(scope)` (false for `task` and `rail`); `understandAndRoute` then talks instead of asking.
- **Status:** fixed; `lib/pipeline/talk-route.test.ts` B28 test failed before, passes after (9/9) [ran]. Live [ran] on the rebuilt :3004 (signed in as B): "yes" in the step chat got a talked reply, 0 "What did you mean?" (`docs/bugbash/sims/recheck-b28-yes.png`).

## B29 · Minor · A step's notes show machine dates and a raw "DUE:"
- **Where:** step sheet notes (`components/TaskDetail.tsx`), calendar day panel and Next up (all via `lib/note-parts.ts`).
- **Steps:** capture "algebra test friday"; open it.
- **Expected:** "Friday, Dec 4 at 3:30 PM"; the due date on its own labelled line. **Actual:** Goal "…on Friday, 2026-12-04 at 15:30."; Time "about 2 sessions of 40 min DUE: 2026-12-04 15:30" [ran] user simulation (Sam, step 5), `docs/bugbash/sims/sam-patel-step5.png`.
- **Root cause:** the tidy model and the DUE line write ISO dates and 24-hour times; `noteParts` showed them as written, and `DUE:` wasn't a label, so it ran into the part before it.
- **Fix:** display-side only: `DUE` is a label ("Due"; a lone DUE line splits too), and each part's ISO dates and 24-hour times read as "Dec 4" / "3:30 PM". Stored notes are unchanged (the K1 DUE guard still reads them).
- **Status:** fixed; `lib/note-parts.test.ts` B29 test failed before, passes after (4/4) [ran]. Live [ran] on the rebuilt :3004 (signed in as B): Goal "…Friday, Dec 4 at 3:30 PM.", Due "Dec 4 3:30 PM" (`docs/bugbash/sims/recheck-b29-step-notes.png`).

## B30 · Minor · What Tangent knows lists work hours out of order and says "about 10 in 10"
- **Found by:** heuristic test, finding F05 (`user-simulation-tests/heuristic/results/2026-11-29-heuristic-tangent-localhost-site-bugbash.md`).
- **Steps:** as B, open Settings → What Tangent knows → Tangent noticed.
- **Expected:** "You usually finish work around 4am, 5am and 6am." and "You finish every step that comes due." **Actual:** "…around 5am, 4am and 6am." and "You finish about 10 in 10 of the steps that come due." [ran] site crawl snapshot, `user-simulation-tests/heuristic/results/shots-2026-11-29/context.png`.
- **Root cause:** `noticedHabits` (lib/student/observations.ts) joined the best hours busiest-first, and rounded the follow-through rate into "N in 10" even at 10. The hours themselves are in the student's timezone (lib/student/step-events.ts), so they are right; B's test runs happened overnight.
- **Fix:** the student-facing lines only: hours in clock order; a rate that rounds to 10 reads "every" (all) or "nearly every". The AI's context lines are unchanged.
- **Status:** fixed; `lib/student/behaviour.test.ts` B30 test failed before (showed the exact live text), passes after [ran].

## B31 · Minor · A project activity promises "It'll ask before suggesting anything" above steps it already suggested
- **Found by:** heuristic test, finding F04.
- **Steps:** as B, open a project whose activity ("Speech class") has no detail and a suggested move under it.
- **Expected:** no promise the screen contradicts. **Actual:** "Tangent doesn't know what this is yet. It'll ask before suggesting anything." directly above "Watch two recorded debate rounds" [ran] site crawl snapshot, `user-simulation-tests/heuristic/results/shots-2026-11-29/project.png`.
- **Root cause:** `WorkCard` (components/path/PathPlan.tsx) showed the full unknown-activity note whenever the activity had no detail, whatever was under it.
- **Fix:** `unknownWorkNote(ideaCount)` (lib/path-format.ts): the "ask before suggesting" half shows only while nothing is suggested. Steps nesting under "What you already do" is the project model (moves branch off what the student already does), so it stays.
- **Status:** fixed; `lib/path-format.test.ts` failed before (no such rule), passes after [ran].

## B32 · Minor · A ticked task's done toggle is named "Not done: …" while pressed
- **Found by:** heuristic test, finding F01.
- **Steps:** tick a task on Home, Calendar or All tasks; read its button's accessible name.
- **Expected:** one name ("Done: Algebra test") with its pressed state saying whether it's done. **Actual:** `button "Not done: x" [pressed]` [ran] site crawl snapshot (Calendar), `user-simulation-tests/heuristic/results/shots-2026-11-29/calendar.png`. A screen reader heard "Not done, pressed", which reads as the opposite of the state.
- **Root cause:** four toggles (calendar day panel, AgendaView, TodayRow, TaskRow) flipped their aria-label with the state as well as setting aria-pressed.
- **Fix:** constant `Done: <title>` name; aria-pressed carries the state. `tests/bugbash/journey6.spec.ts` now un-ticks with `{ name: "Done: …", pressed: true }`.
- **Status:** fixed; `lib/done-toggle.test.ts` failed before (calendar page still flipped its name), passes after [ran].

## B33 · Major · When planning fails, Round 2 offers a one-step fake round, then says "Draft not found"
- **Found by:** final full run, journey 7 (phone-light), while the Anthropic key was at its usage limit (NEEDS-SID 0).
- **Steps:** finish a project's round, open the review, press Start round 2 while the AI can't plan.
- **Expected:** a plain "couldn't plan right now" message. **Actual:** [ran] trace `test-results/journeys-ai-…-Confirm-then-the-project-phone-light/trace.zip`: `POST /api/rounds propose` answered a draft of one loose task titled `Plan round 2 of my "…" project` (no project), the sheet offered it as round 2, and `schedule` answered 404 "Draft not found".
- **Root cause:** `propose` passed on whatever `handleVoiceText` drafted; when plan generation fails it falls back to one generic task (`lib/voice-handler.ts`, "Plan requested:"), which isn't a round. Only `schedule` checked the draft belonged to the project.
- **Fix:** `isProjectDraft` (`lib/round-review.ts`: has steps, every op points at the project) used by `propose` (answers 503 "Couldn't plan round N just now. Try again in a little while.") and `schedule`; the sheet shows the server's message.
- **Status:** fixed; `lib/round-review.test.ts` "isProjectDraft" failed before (not a function), passes after [ran].

## B34 · Minor · Calendar's background labels log a 502 whenever the AI can't answer
- **Found by:** final full run, `two-tabs.spec.ts` (phone-light), while the Anthropic key was at its limit.
- **Steps:** open Calendar with a long task title while the AI is unavailable (org limit, or the student's own AI budget used up).
- **Expected:** full titles, no error. **Actual:** [ran] trace `test-results/two-tabs-…-phone-light/trace.zip`: `POST /api/short-titles` 502, console "Failed to load resource: … 502 (Bad Gateway)" on every visit; `tests/bugbash/short-titles.spec.ts` received 502.
- **Root cause:** the route answered 502 when the label call failed, though labels are a background nicety the student never asked for and the client already skips a failed batch (`lib/short-titles.ts`).
- **Fix:** answer 200 `{ ok: false, labels: {} }`; the page keeps the full titles.
- **Status:** fixed; `tests/bugbash/short-titles.spec.ts` failed before (502) [ran]; passes after the rebuild (Phase 4).

## B35 · Minor · /tangents can throw React #418 (hydration mismatch) when the list loads before the page hydrates
- **Found by:** final full run, `failures.spec.ts` "every /api/* timeout" (laptop-light).
- **Steps:** open /tangents while `/api/path` answers fast (here: aborted at once) and the page chunk hydrates after the sidebar.
- **Expected:** no page errors. **Actual:** [ran] `scratchpad/final-run.log`: `/tangents` pageErrors "Minified React error #418", then #422 (React re-renders the page on the client). Nothing visible breaks, but every such load logs it and throws away the server HTML.
- **Root cause:** `useTangents` started from the module's shared list (`useState(snapshot)`). The sidebar's copy of the hook hydrates first and loads the list; when that settles before the page hydrates, the page's first render shows the list (or the empty state) while the server HTML says "Loading your Tangents…".
- **Fix:** `useSyncExternalStore` with a server snapshot (`components/tangents/useTangents.ts`): hydration renders the server's loading state, then the shared list.
- **Status:** fixed; `lib/tangents-hydration.test.ts` failed before (`<p>loaded 1</p>`), passes after [ran].
