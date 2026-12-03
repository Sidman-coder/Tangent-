# Manual steps for v3

Everything here has to be done by hand, because the build doesn't touch the Supabase dashboard, Vercel or `.env.local`. Nothing in the app crashes while a step is undone; the note under each step says what stays broken until then.

## 1. Supabase email templates

**Until this is done:** students get a sign-in link with no code in it, so the code boxes are useless. New students get the "Confirm signup" email, not "Magic Link", which is why the code seemed to work only as a sign-up link. Forgot password shows no code at all.

Go to **Supabase dashboard → Authentication → Emails → Templates**. For each of the three templates, paste the subject and body, then click **Save changes**.

### Magic Link

Subject: `Your Tangent code: {{ .Token }}`

```html
<h2>Your Tangent code</h2>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">{{ .Token }}</p>
<p>Type this code on the sign-in page. It works once and expires soon.</p>
<p>Or <a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">tap here to sign in</a> on this device.</p>
<p style="color:#666">If you didn't ask for this, you can ignore this email.</p>
```

### Confirm signup

Subject: `Your Tangent code: {{ .Token }}`

```html
<h2>Welcome to Tangent</h2>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">{{ .Token }}</p>
<p>Type this code on the sign-in page to finish setting up your account. It works once and expires soon.</p>
<p>Or <a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">tap here to sign in</a> on this device.</p>
<p style="color:#666">If you didn't ask for this, you can ignore this email.</p>
```

### Reset Password

Subject: `Your Tangent password code: {{ .Token }}`

```html
<h2>Reset your Tangent password</h2>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">{{ .Token }}</p>
<p>Type this code in Tangent to choose a new password. It works once and expires soon.</p>
<p>Or <a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">tap here to reset it</a> on this device.</p>
<p style="color:#666">If you didn't ask for this, your password hasn't changed and you can ignore this email.</p>
```

**About the link.** These templates use the `token_hash` link rather than `{{ .ConfirmationURL }}`. It's the link format `lib/auth/redirect.ts` and `/auth/callback` already expect. `{{ .ConfirmationURL }}` comes back with a one-time exchange code, and that needs a browser secret which the server-side send doesn't save (read from the code, not tested against live Supabase). If a tapped link fails after this change, swap the `href` for `{{ .ConfirmationURL }}` and tell me which one worked.

**Check it:** on `/signin`, Email code tab, send a code to an existing invited address and to a new invited address. Both emails show 6 digits. Both codes sign in. Both links sign in.

## 2. Custom SMTP before the pilot

**Until this is done:** Supabase's built-in sender allows only a few emails per hour across the whole project and isn't meant for real use. A class of students signing in together will hit "Too many emails", and that message comes from this limit.

Go to **Authentication → Emails → SMTP Settings**, turn on **Enable Custom SMTP**, and enter the host, port, username and password from a provider such as Resend or Postmark, with a sender address on your own domain. Click **Save changes**. Then raise the limit at **Authentication → Rate Limits → Rate limit for sending emails**.

**Check it:** send a code from `/signin` and look at the email's sender. It should show your own address.

## 3. Run the Grill me migration

**Until this is done:** the Grill me queue reads empty. Tangent queues no questions, so nothing appears on Today, under a confirmed preview, or in Settings. The server logs a warning. Everything else works.

1. In your editor, open `supabase/migrations/20261103000000_grill_questions.sql` and copy the whole file.
2. Go to **Supabase dashboard → SQL Editor → New query**.
3. Paste it and click **Run**. You should see "Success. No rows returned". It's safe to run twice.

Dev, Preview and Production share one Supabase project, so you only run this once.

This migration needs the `plans` table. If it fails because `plans` doesn't exist, older files in `supabase/migrations/` haven't been run yet. Run those first, oldest first. I can't see from here which ones have been applied.

**Check it:** go to **Table Editor** and look for `grill_questions`. Then add a project in the app. **Settings → Onboarding → Grill me** should list questions about it.

## 4. Environment variables

**v3 adds no new variables.** There's nothing to add to `.env.local` or Vercel.

The one to know for testing is `TANGENT_PIPELINE_V2`. It's off unless set to `true` or `1`, and the server reads it once at startup.

To test with it off on your computer:

1. In `.env.local`, set `TANGENT_PIPELINE_V2=false`.
2. Stop and restart `npm run dev`.
3. When you're done, set it back to `true` and restart again.

On Vercel, the value is at **Project → Settings → Environment Variables**. A change only applies after you redeploy.

**Check it:** with it off, a typed "add math homework tomorrow" still saves the task, and the AI activity section disappears from Settings.

## 5. Tests that need a real phone

**Why by hand:** these need a real microphone, a real finger and a real signed-in account, and the build could only test in a browser without them.

The microphone only works on an `https` address, so your computer's `http://` address won't work on a phone. This branch hasn't been pushed, so it has no Vercel Preview link yet. Push it first, then open the Preview link on your phone and sign in with an invited account.

1. **Mic permission.** On iPhone Safari, open the home screen and tap the mic. Allow the microphone when asked. Listening should start, or start on the next tap. If you tap Don't Allow, you should get a message rather than a dead button.
2. **Live words.** Tap the mic and talk for 15 seconds. Your words should appear as you speak and the task should be saved when you stop.
3. **Long-press.** On Today, hold the floating mic. Capture should open already listening, and a tap should stop it. Text selection or the iOS callout menu shouldn't appear. Repeat on an Android phone if you have one.
4. **Question cards.** Say something vague, like "get better at chess". Cards should show "1 of N", with Skip and Answer later, and stop after 3 in a row.
5. **Mini week.** Confirm a plan with several steps. The preview's week view should fit the screen with no sideways scrolling, and Edit should switch to the list.
6. **Phone width.** Go through Today, Calendar, Projects, School (only if Canvas is connected), one project, the AI page and Settings. Nothing should scroll sideways, and every button should be easy to tap.

## Today daily loop: test signed in, on a phone

No new migration or variable. The dev preview has no session, so these have not run against a real account yet.

1. Today shows 1-3 steps. Done completes one, and Undo brings it back.
2. Not today on your own step moves it to a later day. Undo puts it back.
3. Not today on a Canvas or repeating step removes it from Today until tomorrow, and its date does not change. Confirm the card disappears right away.
4. Too big shows 2-3 smaller steps. Keep as is changes nothing. Use these replaces the step, and Undo restores it.
5. Leave 1-5 steps unfinished on an earlier day, then open Today: they move once, with Undo. Undo, reload, and they should not move again that day.
6. Leave more than 5 unfinished: nothing moves, and Today offers Fresh start.
7. Fresh start says how many steps it will move, moves them only after you confirm, and Undo restores them. Canvas dates stay put.

## Round 2: migrations and signed-in checks

Dev, Preview and Production share one Supabase project. Back up the database before applying these migrations. Apply them in this order through the Supabase SQL Editor; do not run them from the app:

1. `supabase/migrations/20261105000000_task_commitment_type.sql` adds the task commitment and overdue dismissal fields, then classifies unfinished tasks. Until applied, Today uses the same classification rules in code; dismissal lasts only for the current visit and a Type change cannot be saved.
2. `supabase/migrations/20261105010000_project_color.sql` maps existing project colors to the new palette keys. The app can read old hex colors before this runs.
3. `supabase/migrations/20261105020000_profile_week_start.sql` adds the calendar week start preference. The plan preview uses Sunday until the migration is applied or when there is no preference.
4. `supabase/migrations/20261105030000_context_slots.sql` adds `context_slots`: what Tangent knows per project and about the student (with RLS). Until applied, AddFlow keeps the older "A few quick questions" card and placement ignores preferred work times.
5. `supabase/migrations/20261105040000_chat_scope.sql` adds `scope`, `task_id` and `summary` to `chat_sessions`, one thread per task and per project, and clears `plan_id` on chats whose project no longer exists. Until applied, a chat's scope is inferred from its linked project or task and the running summary is not saved.
6. `supabase/migrations/20261105050000_profile_notification_prefs.sql` adds `notification_prefs` to `profiles` for quiet hours. Until applied, Settings → Notifications shows quiet hours as off, and saving them says the database update hasn't been applied; the daily check-in ignores quiet hours.
7. `supabase/migrations/20261105060000_task_completed_at.sql` adds `completed_at` to `tasks`, set on every Done from then on. Until applied, and for tasks finished before it, project stats count "Done in the last 7 days" by task date and label it "About".

On a test account, check the new `/` Today sections and `/capture` mic, including Undo for Done, Not today, Too big, overdue Dismiss, task Type, and project color. Check `/today` redirects to `/`. After migration 4, add "help me get ready for the SAT in a month" from Add: it should ask one question at a time (hours a week, then when you like to work), show "Tangent knows enough", then draft; Skip and Stop planning should still draft, with the assumptions in the plan. Repeat in light and dark themes on a phone, including the on-screen keyboard and bottom safe area. After migration 5, ask from Home's "Ask Tangent anything" bar, from a task's "Ask about this" and from a project's Ask button; reopen each and check the same thread comes back. Check `/ai` lists them under All, Projects, Tasks and General, search finds them, and Delete asks once before removing. Old `/ai?project=`, `/ai?task=` and `/ai?ask=1` links should land on the project, the task chat and Home. These checks need a real signed-in account and have not been verified against the shared Supabase project.

Settings (signed in, phone and laptop, both themes): `/settings` shows the section list on a phone and opens Account on a laptop. Old `/settings#ai-activity`, `#onboarding` and `#connections` links should land on the matching page. Change your name, help focus, school hours, week start and quiet hours (after migration 6), then reload and check they stuck. Download my data should save one JSON file with no Canvas token or pen device key. Forget everything (type FORGET) should empty What Tangent knows. Do not try Delete all my data on an account you want to keep.

Pilot analytics need no migration: events go to the existing `events` table. After a few signed-in actions (add a task, finish one, Not today, confirm a plan), run the queries in `docs/tangent/pilot-metrics.sql` in the SQL Editor and check rows appear with names, ids and counts only, never task titles or answers.

## Round 4

### Phase 1: sign-up, waitlist, codes (no migrations)

Sign-up is now open: anyone can create an account, and only `ALLOWED_EMAILS` get in. Before sharing the link widely:

1. **Email rate limits.** Supabase dashboard → Authentication → Rate Limits. Keep "emails sent per hour" low (the built-in email service allows only a few per hour; custom SMTP from section 2 raises it). Every Create account sends one email.
2. **CAPTCHA.** Authentication → Attack Protection → enable CAPTCHA (hCaptcha or Turnstile). This needs a small code change to pass the token, so tell me when it's on and I'll wire it in.
3. **Code length.** Authentication → Providers → Email → "Email OTP Length". Any value from 6 to 10 works; the form accepts all of them.
4. **Email template copy.** The templates in section 1 say "Type this code on the sign-in page". That still fits; nothing to change unless the length changes the layout.

**Check it** (signed in, phone and laptop):
- `/signin` → **Create account** with a new address on `ALLOWED_EMAILS`: code → password (green hints, no Skip) → the age question → onboarding.
- **Create account** with an address that already has a password: "You already have an account. Sign in instead." and the Sign in tab opens.
- A new address **not** on the list: after the password, `/waitlist` shows "You're on the list" and the email. Try `/`, `/calendar` and `/api/tasks`: the pages come back to `/waitlist`, the API is 403. **Sign out** works.
- On a throwaway account, choose an age under 13: `/not-yet` shows "Tangent is for students 13 and up". Undo it in the SQL Editor:
  `update auth.users set raw_app_meta_data = raw_app_meta_data - 'under_13' where email = 'THE_TEST_EMAIL';`
- Paste an 8-digit code with spaces: it fills in and waits for **Sign in**.

### Phase 2: context engine (3 migrations)

Run these in the Supabase SQL Editor, in order. Each one is safe to run twice. The app works before they're applied: it just plans without the new fact details, the observation log and the "Used: …" line, and logs one server warning for each.

1. **`supabase/migrations/20261110000000_student_facts.sql`** adds student-model columns to `context_entries`. Check it (expect 8 rows):
   ```sql
   select column_name from information_schema.columns
   where table_schema = 'public' and table_name = 'context_entries'
     and column_name in ('fact_category','fact_source','confidence','last_confirmed_at','project_id','used_count','display_text','slot_key');
   ```
2. **`supabase/migrations/20261110010000_step_events.sql`** creates the `step_events` table with own-row RLS. Check it (expect `true`, then 3 policies):
   ```sql
   select relrowsecurity from pg_class where oid = 'public.step_events'::regclass;
   select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'step_events';
   ```
3. **`supabase/migrations/20261110020000_facts_used.sql`** adds `facts_used` to `change_sets` and `ai_decisions`. Check it (expect 2 rows):
   ```sql
   select table_name from information_schema.columns
   where table_schema = 'public' and column_name = 'facts_used' and table_name in ('change_sets','ai_decisions');
   ```

**Check it in the app** (signed in, after the migrations):
- Tell Tangent something about yourself, then open Settings → What Tangent knows. The fact reads as "You …". If you typed something about health or family, it isn't saved.
- Ask for "help me grow my Instagram". It asks 1–3 questions at a time (followers, niche, hours a week), at most 5 in total, and Skip and Stop always work. Ask for a second creator goal afterwards: it doesn't ask followers or niche again.
- Open a plan preview: under the steps it shows "Used: …" with your own facts.
- Finish a step, press "Not today" on another, then run `select kind, code, hour from step_events order by created_at desc limit 5;`. The rows have no titles.

### Phase 2b: behaviour in the observation log (1 migration)

4. **`supabase/migrations/20261111000000_step_events_behaviour.sql`** lets `step_events` also record how you plan and ask (chat question types, plan accepted/edited/discarded, planning questions answered/skipped/stopped). Still codes only. Run it after the Phase 2 step_events migration. Check it (the result lists `chat_ask` and `question_skip`):
   ```sql
   select pg_get_constraintdef(oid) from pg_constraint where conname = 'step_events_kind_check';
   ```
   Before it runs, the new kinds are rejected by the old check: the app logs one server warning and carries on.

**Evals** (paid, about $0.08; asks before spending): `npm run eval:pipeline -- --context` runs the swap test, which plans the same goal for two different students and checks the plans differ. The free check is `npm run eval:pipeline -- --context --check`. The full pipeline eval is still `npm run eval:pipeline`.

### Phase 6: onboarding and commitments (no migrations)

Nothing to run. Commitments are stored as recurring busy tasks, so the planned `commitments` table wasn't needed. Onboarding answers use the Phase 2 fact columns; before those migrations run, they save as plain facts.

**Check it in the app** (signed in, phone and laptop):
- Settings → Onboarding → **Setup answers**: the eight screens come back prefilled. Change one answer and finish; What Tangent knows shows the new answer, not both.
- Add a commitment with two blocks (for example practice Mon/Wed 3:30–5:30 plus Sat 9–11). It shows on the calendar every week, and Settings → Schedule reads it back the same way. Ask Tangent to plan something: nothing lands inside those blocks.
- On Home after onboarding, one question appears at most once a day. Type an answer: it shows in What Tangent knows. "Not now" closes it until tomorrow.

## Round 5A

No new env vars. The waitlist owner page uses the existing `OWNER_EMAIL`.

### Migrations (3, run in this order)

Run each in the Supabase SQL Editor. Each is safe to run twice, and the app works before they run (a missing table or column is skipped with one server warning).

**Run status (checked 2026-11-24 against the test account on a production build, merge of origin/main):** nobody has recorded which of these ran, so this is what the app shows. Confirm each with its check query.

| # | Migration | Status |
|---|---|---|
| 1 | `20261113000000_waitlist.sql` | **Not known.** The app shows no sign either way; run its check. |
| 2 | `20261114000000_plan_kind.sql` | **Looks run.** The School and Work area projects exist, and the app only creates them when `plans.kind` exists. |
| 3 | `20261114010000_task_span.sql` | **Not known.** Run its check. |
| 4 | `20261114020000_last_opened.sql` (below) | **Not run.** Opening a project answered `POST /api/opened` → `{"ok":false}`, the no-op it gives before this migration. |

1. **`supabase/migrations/20261113000000_waitlist.sql`** creates the `waitlist` table: RLS on, no policies, browser roles revoked. Check it (expect `true`, then 0 policies, then no rows):
   ```sql
   select relrowsecurity from pg_class where oid = 'public.waitlist'::regclass;
   select count(*) from pg_policies where schemaname = 'public' and tablename = 'waitlist';
   select grantee, privilege_type from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'waitlist' and grantee in ('anon', 'authenticated');
   ```
2. **`supabase/migrations/20261114000000_plan_kind.sql`** adds `plans.kind` (school | work), one of each per student. Check it (expect 1 row, then 1 row):
   ```sql
   select column_name, data_type from information_schema.columns where table_name = 'plans' and column_name = 'kind';
   select indexname from pg_indexes where indexname = 'plans_user_kind_unique';
   ```
3. **`supabase/migrations/20261114010000_task_span.sql`** adds `tasks.duration_min` and `tasks.end_date` (multi-day tasks). Check it (expect 2 rows, then 1 row):
   ```sql
   select column_name, data_type from information_schema.columns where table_name = 'tasks' and column_name in ('duration_min', 'end_date');
   select conname from pg_constraint where conname = 'tasks_end_date_after_date';
   ```

### Waitlist email (Supabase SMTP, no new secret)

Approving someone on `/settings/waitlist` (owner only; everyone else gets a 404) marks them approved and sends the normal Supabase sign-in email (`signInWithOtp`, `shouldCreateUser: false`) through your configured SMTP. For that one email, `user_metadata.waitlist_approved` is true.

1. Supabase dashboard → Authentication → Email Templates → **Magic Link**. Add this line near the top of the body:
   ```
   {{ if .Data.waitlist_approved }}You're in! Tangent is ready for you.{{ end }}
   ```
2. The auth email rate limits still apply (see Round 4 Phase 1). Approve a few people at a time.

### Signed-in checks

- **Waitlist:** sign in with an address that isn't on `ALLOWED_EMAILS`. `/waitlist` says "We'll email you at …", and a row appears once (`select email, status from waitlist;`). As the owner, approve it on `/settings/waitlist`: the email arrives with the "You're in" line, and that account now reaches Home.
- **Delete my account:** on a throwaway account, Settings → Your data → Delete my account → type `DELETE`. You land on `/goodbye`, signing in again finds no account, and `select count(*) from tasks where user_id = 'THE_ID';` is 0.
- **Home talk:** "help me get better at competitive programming" gets a real answer (markdown) with no plan. "Plan this into my calendar" shows the stages, then the Brief | Calendar split. Confirm, then Undo.
- **Bulk actions:** "delete all my chats" and "move all today's tasks to tomorrow" show a confirm card with exact counts and never start a plan.
- **Calendar rail and draft pill:** plan from the rail. The steps show on the main calendar. Leave without confirming: the draft pill shows on `/capture` and Home; open it, confirm it.
- **Round review:** finish a project's round (or press "I've finished this round"). Answer the questions, try Push 1 week on the last one, confirm, then Undo: the round number goes back.
- **Notifications:** the bell opens the popover with a tail toward the bell. Several overdue tasks show as one item, and Clear all empties it ("You're all caught up").
- **School/Work:** after the migration, add a work commitment in Settings → Schedule. A Work project appears under "School & Work" on Projects.

## Sidebar recents: last opened (1 migration, run after Round 5A's three)

4. **`supabase/migrations/20261114020000_last_opened.sql`** (renamed from main's `20261114000000_last_opened.sql`, which shared a version with `plan_kind`) adds `last_opened_at` to `plans` and `paths`, so the sidebar's Projects list shows the projects and Tangents a student actually opens, not just the newest. It also re-creates `paths_set_updated_at` so opening a Tangent doesn't count as changing it. Check it (both rows come back):
```sql
select table_name from information_schema.columns
where column_name = 'last_opened_at' and table_name in ('plans', 'paths');
```
Before it runs, opening a project is a quiet no-op (`POST /api/opened` answers `{ ok: false }`) and the sidebar sorts by newest-created.

**Check it in the app** (signed in, after the migration): open an older project, reload the page on another device; it's at the top of the sidebar's Projects list. Then run `select title, last_opened_at from plans order by last_opened_at desc nulls last limit 3;`.

## Bug bash (beta-1): migrations

Run in the Supabase SQL Editor, in this order, after everything above. Each is safe to run twice, and the app works the same before it runs (it falls back as described).

5. **`supabase/migrations/20261128000000_task_external_unique.sql`** (K3): removes extra copies of the same Canvas event on the same day (keeps the done copy, else the oldest), then adds the unique index `tasks_user_external_date_uidx` on `tasks (user_id, external_id, date)`. Until it runs, the app runs one sync per student at a time and removes copies at the start of each sync. Preview what step 1 will delete (expect a small number, or 0 if a sync already cleaned up):
   ```sql
   select count(*) - count(distinct (user_id, external_id, date)) as extra_copies
   from tasks where external_id is not null;
   ```
   Check it (expect 1 row, then 0):
   ```sql
   select indexname from pg_indexes where indexname = 'tasks_user_external_date_uidx';
   select count(*) - count(distinct (user_id, external_id, date)) from tasks where external_id is not null;
   ```

6. **`supabase/migrations/20261128010000_task_all_day.sql`** (K10): adds `tasks.all_day` (boolean, default false) and marks the all-day events imported before it existed (an "All day" note on the 09:00 placeholder time). Until it runs, the app reads the "All day" note instead. Check it (expect 1 row, then 0):
   ```sql
   select column_name from information_schema.columns where table_name = 'tasks' and column_name = 'all_day';
   select count(*) from tasks where notes ~ '^All day( |$)' and time = '09:00' and not all_day;
   ```
