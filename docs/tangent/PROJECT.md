# TANGENT Project

Last reconciled: 2026-11-05 (Today and Settings: 2026-12-21)

## Identity

**One-line pitch:** Tangent is a phone-first student app that turns anything you say into small steps on your calendar, then checks in daily until it's done.

**Pitch line:** Chatbots answer you. Tangent follows up.

**Problem:** Procrastination. Students know what to do but don't start or keep going. Capture and planning are the first two steps of fixing that, not separate products.

**Primary audience:** High school and college students with real goals: test prep, competitions, projects, college apps, and clubs. TANGENT is intentionally not positioned as productivity software for everyone.

## Product boundary

TANGENT is three screens:

1. **Capture:** mic and typed input on Today, with a separate capture mode at `/capture`.
2. **Plan:** talk first: Tangent answers goals in chat and plans only when asked ("Plan this into my calendar"), with at most one question, then small 10–30 minute steps with a short "why", placed around School Blocks, Canvas deadlines, and busy days. Every plan goes through preview, confirm, and undo.
3. **Today:** the home screen at `/`, with Must do, Today's plan, and Coming up. Goal steps support Done, Not today, and Too big; missed work can be re-planned or given a Fresh start.

**AI surfaces after the v3 build:** AddFlow for adding or planning, and one Ask Tangent chat for questions.

**Paused (hidden, not deleted):** Pen hardware, Raspberry Pi, `pi-poller`, and the 3D Tangents/Paths scene.

**Pricing (planned, not built):**

- **Free:** capture, to-do, Canvas import, re-plan, and 3 AI projects.
- **Student:** $4.99/month or $39/year, with annual pre-selected.
- **Pro:** $9.99/month or $79/year.
- **School-Year Pass:** $69, bought by parents, with a weekly recap the teen approves.

**Moat:** Follow-through data (what students finish, when, and what they skip) plus structured school context. Describe this publicly as "learns from what you tell it and connect", never as "collects student data".

The product is not an AI counselor, therapy product, family surveillance system, or autonomous school decision-maker. TANGENT may help a student understand workload and priorities without adopting those categories.

## Team

- **Sid:** software lead; web app, AI pipeline, integrations, and product direction.
- **Juann:** co-builder; app components and design in this repository, and the hardware workstream, which is paused.

## Current software state

**v3 build status (2026-11-05, branch `v3-core-loop`, not pushed):** Phases 0–3 and Round 2 (Phases A–G) are built and committed locally. The current branch passes its node tests and a production build. Steps only a person can do, including seven Round 2 migrations, are in [MANUAL-STEPS](../MANUAL-STEPS.md). Nothing below has been run end to end with a signed-in account, a real microphone or real Canvas data; the UI was checked on the `/dev/app/*` sample pages.

- **Today (`/`).** One capture input, then the day in time order (Morning, Afternoon, Evening, Late night, Anytime), Your week, and Coming up. Two cards appear above the day only when they apply: **what slipped**, with one button that finds new times, and **Big week** (two exams, an exam on top of four due dates, or eight due dates in seven days), which can move what isn't for them past the last one. Goal steps keep Done, Not today and Too big. The automatic re-plan on a small miss still runs once a day. Every move has Undo. Why: [follow-through](decisions/2026-12-follow-through.md).
- **Task commitment.** Each task is fixed, a reminder, or a Goal step (`task.commitment: "flexible"`); only Goal steps move. It is inferred on capture and changeable on the task.
- **Colors.** Project tasks use their project's color; personal tasks and unmatched Canvas tasks have their own consistent colors (`lib/task-colors.ts`), and a project's color is picked from the palette.
- **Plan preview.** A confirmed-before-saving preview defaults to the month view, starting on the student's chosen week start.
- **Talk first (Round 5A, confirmed by Sid 2026-11-13).** Goals get a real answer in chat; a plan starts only on an explicit ask or the "Plan this" button, asks at most one question, and opens a Brief | Calendar split before Confirm. Supersedes the 2–3 question grill for Home goals ([decision](decisions/2026-11-talk-first.md)).
- **Grill me (sufficiency).** Still used outside Home goals: Tangent keeps asking one question at a time until it knows enough to plan (context slots and a sufficiency score), never asks what it already knows, and every question has Skip and Stop. The older template queue in `grill_questions` still feeds Today and Settings.
- **Chats.** Every chat starts on Home; a task or project gets its own chat with its context attached, and the Chats library at `/ai` lists them all with running summaries. The two-chat model and "Ask Tangent" are replaced; see [the chat-model decision](decisions/2026-11-chat-model.md).
- **Settings.** What Tangent knows is featured first in the nav (Your Map, with an Add in each area, Getting to know you and the tour). Then separate pages for Account, Security, Schedule (commitments, Canvas and calendars, capacity, week start), Notifications (with quiet hours), AI activity, Pricing (what's free; no billing), Your data (export and delete) and Help and privacy. `/settings/your-tangent` and `/settings/connectors` (from main's redesign, not adopted in the push-v1 merge) forward to What Tangent knows and Schedule.
- **Projects.** A School card built from Canvas, plus project stats. "Done in the last 7 days" uses each task's completion time once migration `20261105060000` is run, and is marked "About" until then.
- **AI routing.** Classification, titles, summaries and plain chat use the fast model; drafting plans and planning conversations use the smart model (`MODEL_ROUTES` in `lib/ai/models.ts`). Round 2 evals: `npm run eval:pipeline -- --round2` (costs a little; asks first).
- **Pilot analytics.** Server-side events in the `events` table (`lib/analytics.ts`): signup, captures, confirmed plans, tasks done, Not today, Too big, Fresh start, re-plans, Grill answers/skips/stops, chats started and week-two return. Names, ids and counts only. Queries: [pilot-metrics.sql](pilot-metrics.sql).
- **Sign-in:** email codes, optional password, and password reset by code. The codes only work once the email templates in MANUAL-STEPS are pasted in.
- **Calendar:** dragging a task saves its new date and time, with Undo.
- **Not built: anything from the December roadmap.** That covers billing, study buddy and the share card.
- **Sidebar and Tangents:** the sidebar's Projects row opens and closes a list of the 7 most recently opened projects and Tangents (`plans`/`paths.last_opened_at`, migration `20261114020000`; newest-created until it runs). Only All projects goes to the Projects page, which shows School, Projects, Tangents and Finished. `/tangents` still works for old links.

The repository is a Next.js 14 and TypeScript application. Current code and user-provided context establish the following:

- A first-run onboarding flow collects the student's name, whether they are a high school student, and school days and hours. It generates recurring School Blocks.
- The application includes task, calendar, AI-console, settings, daily-brief, notification, planning, rescheduling, and voice-command surfaces.
- Gmail and Google Calendar modules are designed for read-only access. **Google Calendar requires three env vars — `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` (`.env.local`) — and as of this review all three are unset**, so `lib/calendar.ts` throws immediately on any call and the AI chat/voice pipeline cannot read Google Calendar events until a developer completes the OAuth setup and supplies them. This is unrelated to TANGENT's own internal task calendars (`cal_work`/`cal_personal`/`cal_study`/`cal_all`, managed by `lib/store.ts`), which always work regardless of this integration's state — the AI's `get_my_tasks` tool reads from that internal store and needs no external credentials.
- Canvas is a per-student `.ics` calendar-feed connection for assignment and deadline events (see [Persistence and accounts](#persistence-and-accounts)). The legacy token-based Canvas client is removed on `feat/supabase` but still present on `main` until that branch merges.
- **Home route (Round 2 Phase A).** Today lives at `/`, and the earlier capture home lives at `/capture`. `/today` redirects to `/`. The new home has one mic and typed input, a small slider, and Must do, Today's plan, and Coming up sections. The older capture design is recorded in `docs/superpowers/specs/2026-10-26-capture-home-design.md`.
- **Canvas auto-clear.** The `.ics` feed carries no submission status, so a Canvas item more than 2 days past its due date counts as handled (`lib/canvas-clear.ts`). It leaves lists, urgency and the proactive overdue prompt, and stays greyed on the calendar. Syncs import only the last 2 days.
- **Task colors (Round 2 Phase A):** project tasks use their project's palette color; personal tasks and unmatched Canvas tasks use their own consistent colors (`lib/task-colors.ts`). The former four-category rule is superseded.
- On `main`, application data is still stored in process memory and resets when the server process restarts. The Supabase migration below is in progress on the `feat/supabase` branch and not yet merged.
- The application assumes one student per account. A parent or family shared-login model is outside the current scope.
- **A real cron trigger now exists** (`vercel.json`, Vercel Cron). Two routes are wired, each once daily (UTC):
  - `app/api/cron/daily-brief` (`0 12 * * *`) generates the scheduled Daily Brief from the student's saved `BriefConfig` sources (`lib/brief-sources.ts`: RSS feeds, manual URL summaries, stale-task checks). It submits generation through the Anthropic Batch API (`lib/anthropic-batch.ts`) because it's non-interactive work. A Vercel Function can't stay alive for Batch's turnaround, so the design is submit-now, poll-later.
  - `app/api/cron/proactive` (`0 15 * * *`) regenerates proactive and overdue notifications so they don't go stale between page loads. It also finalizes the pending brief batch the same day (`lib/daily-brief.ts`).

  Constraints and setup (verified against Vercel docs on 2026-09-27):
  - **Hobby:** both schedules fit, because Hobby allows once-daily crons and fires them anywhere within the scheduled hour. The three-hour gap keeps the order.
  - **Auth:** both routes fail closed. Without `CRON_SECRET` set, every request gets 401 in every environment, including local dev. With it set, only `Authorization: Bearer $CRON_SECRET` passes, checked in constant time. Vercel sends that header automatically once `CRON_SECRET` is set on the project, so **`CRON_SECRET` must be set in Vercel Production or the crons never run**.
  - **Production only:** Vercel invokes crons only on the production deployment, so Preview doesn't need the secret.
  - **Delivery time:** a fixed hour, not per-user. Per-user delivery time would need dynamic scheduling, which Vercel cron doesn't support.
- The on-demand "Daily Brief" button in the Bell panel was renamed **"Today's Summary"** to remove a naming collision with the actual scheduled, source-aggregating Daily Brief feature above — they are unrelated systems that happened to share a name. The on-demand button still calls the Messages API synchronously (a student clicking it wants an immediate result); only the new cron-triggered path uses Batch. Both paths publish through the same shared `publishDailyBrief()` in `lib/daily-brief.ts`, so there's one notification-creation path, not two.

### AI and voice providers

Verified against `feat/supabase` on 2026-09-27:

- Anthropic Claude is the only language-model provider in the web app: chat, voice commands, plan generation, the agent tool loop, context extraction, proactive notifications and the Daily Brief. The earlier OpenAI and Groq code paths are gone; the Raspberry Pi forwarder posts to `/api/voice`, which uses Claude.
- Deepgram transcribes browser voice capture (`app/api/voice-browser`) and needs `DEEPGRAM_API_KEY`; without it the voice UI says voice isn't set up.

Recheck the code before restating provider claims externally; this section reflects the date above.

### Persistence and accounts

Status: in progress on `feat/supabase` (started 2026-09-26). Decisions below are confirmed by Sid; implementation state is tracked by the branch.

- **Storage:** Supabase Postgres. The schema lives in `supabase/migrations/` and is the authority for tables and columns. Every student-owned table has `user_id` → `auth.users`, Row Level Security, and four own-rows-only policies (select/insert/update/delete). Cross-table references use composite `(id, user_id)` foreign keys so a row can never point at another student's data.
- **Access model:** browser requests use the anon key plus the student's session, so RLS applies. Trusted server processes (cron jobs, AI usage telemetry writes; later the pen upload server) use `SUPABASE_SERVICE_ROLE_KEY`, which bypasses RLS and therefore must always set and filter `user_id` explicitly. The service role key is server-only; importing it into client code is a critical bug. Store functions refuse to run without an explicit user context — they never fall back to the service role or a default user.
- **Auth:** Supabase Auth with Google sign-in, an email code of 6 to 10 digits (or link), and a password (required on Create account, optional after a Sign in code; flagged in `app_metadata.password_set` via the service role). **Open sign-up, gated use (Round 4):** anyone can create an account; only emails in `ALLOWED_EMAILS` reach the app. Everyone else keeps their session but every page redirects to `/waitlist` and every API returns 403. Age is the first onboarding question; under 13 sets `app_metadata.under_13` and leads to `/not-yet` (pages) and 403 (APIs). The rules live in `lib/auth/gate.ts`, used by middleware and `withUser`.
- **Timezone:** each student's IANA timezone is stored on their profile (captured at onboarding, default `America/New_York`); cron jobs loop over students and use each one's timezone.
- **Google (Gmail / Google Calendar) is owner-only for now:** those integrations read from env credentials tied to Sid's personal account, so they only run when the signed-in email matches `OWNER_EMAIL`; everyone else gets a "Google connection coming soon" response. **Future work:** per-student Google OAuth — a "Connect Google Calendar" button that stores each student's encrypted refresh token.
- **Canvas:** the `.ics` Canvas Feed is the only Canvas integration. The legacy token-based Canvas API client (`lib/canvas.ts` and its three agent tools) is removed on `feat/supabase`; the agent answers Canvas/assignment questions with `get_canvas_deadlines`, which reads tasks imported by the feed (`source = 'canvas'`). The feed URL embeds a private token and is never returned to the browser unmasked.
- **Pen → student linking (schema only, not wired):** `pen_devices` (`id`, `user_id`, `name`, `device_key_hash`, `created_at`, `last_seen_at`, `revoked_at`) maps a pen to its student. Intended flow: each pen holds a random device key; the pen upload server (planned for Railway) hashes the key it receives (SHA-256), looks up `device_key_hash` with the service role, and inserts tasks for that row's `user_id`. The raw key is never stored. Pairing UI and pen auth are out of scope for this migration; `/api/voice` requires a signed-in session like every other route, and `pi-poller.mjs` is deprecated.
- **AI usage and budget:** every Claude call goes through `lib/ai/call.ts`, which records one `ai_usage` row (feature, model, token and cache counts, duration, estimated cost; never prompt contents). Students can read their own rows; only the server writes them, with the service role. Each student has a daily AI budget (`AI_DAILY_BUDGET_USD`, UTC day). Past it, plan building answers with a friendly "resets at midnight UTC" message and other features drop to the FAST model. The `OWNER_EMAIL` account is exempt. Cost by feature: `node --env-file=.env.local scripts/ai-cost-report.mjs [days]`.
- **Plan generation (`lib/ai/plan.ts`):** the app fixes the session dates first. Then one SMART outline call (title + up to 4 phases, ≤300 output tokens) runs, followed by one parallel, streamed FAST detail call per phase. A phase that fails or comes back short is retried once on SMART. The AI page asks `/api/chat` for NDJSON (`stream: true`). It shows "Building your plan…" and the title as soon as the outline returns, then lists sessions as they stream in. Nothing is saved until the whole plan is ready; then the plan and all its tasks go in with one bulk insert, so a failure mid-plan leaves nothing half-built. Clear goal phrasings ("help me…", "get better at", "plan for", "N weeks", "start my…") skip the intent classifier. Measured on 2026-09-27 for "help me get better at chess": first task visible at about 5.3 s, done in about 10 s (baseline 46.5 s total).
- **Spacing brain and questions (2026-10-10):** new work is placed by `lib/load.ts` (deterministic, no AI), not by the model. Each task's size is estimated (its `TIME:` notes line, else by kind), each day's load is compared to the student's capacity, and new work goes on the lightest day with room before its deadline; the model only fills in a date/time the student actually said. Plans keep their even spacing but each session slides up to a day off a full day. When a day in the next week is over capacity, `/api/chat` returns one `suggestion` the student can accept (through `/api/reschedule`, with Undo); nothing is moved automatically. On the AI page, plans and vague asks first get up to three questions (`lib/ai/clarify.ts`, SMART), which skip anything `lib/ai/student-context.ts` already knows (memory, school hours, capacity, two-week load, school deadlines, Paths goals); the capture mic and command palette never ask. **Capacity needs migration `20261010000000_profile_daily_capacity.sql`;** until it is applied the default (2.5 hrs school nights / 4 hrs weekends) is used and answers can't be saved.
- **Questions on every prompt, Projects, instant capture (2026-10-10):** big or vague asks on the AI page and every new project are grilled first; everything else (capture mic, Cmd-K, quick asks) acts immediately and then generates 1–3 follow-up questions about the saved task (`/api/questions`). They wait on Today ("N questions from Tangent"), as a dot on the task, and in the bell; answers sharpen the task (`lib/ai/refine.ts`) and feed the student's memory. Stored as `proactive_suggestion` notifications with `actionData.kind = "questions"` (no new table). The mic and Cmd-K send `capture: true`: a plain to-do (`lib/ai/router.ts` `quickCapture`) is saved in ~1 s with no model call and tidied in the background; commands, questions, plans and lists still use the full pipeline. **Plans are now Projects** (`/projects`, `/projects/[id]`): goal = the plan's description, steps = its tasks, an ask box scoped to the project (`/api/chat` `projectId`; steps join it via `store.addTasksToPlan`). `POST /api/context {action:"forget"}` deletes a remembered fact.
- **Plan warm-up is a manual step:** Hobby cron runs each job once a day, so a cron warm-up can't keep a function or the structured-output schema cache warm. Before a demo, build one throwaway plan on the deployed site (then undo it). The first plan after a deploy or a long idle can take a few seconds longer.

### Environment variables

This is the complete list of variables the code reads on `feat/supabase`, checked by grepping every `process.env` read on 2026-09-27. Kinds:

- **Secret:** server-only. Never put it in a `NEXT_PUBLIC_` name or in client code.
- **Public:** inlined into the browser bundle, so it's safe to expose.
- **Config:** not sensitive.

Dev and Preview share the production Supabase project, so Supabase values and `CANVAS_FEED_KEY` must be identical everywhere.

| Name | Kind | Required? | Vercel environments | Purpose |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Yes | Production, Preview | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Yes | Production, Preview | Browser/session client; RLS applies |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Yes | Production, Preview | Admin client for cron jobs (`lib/cron-users.ts`, `runAsUser`) `ai_usage` inserts (`lib/ai/call.ts`), and the password flag (`lib/auth/password-server.ts`); bypasses RLS. Without it, crons fail, AI usage isn't recorded, and password sign-in can't tell "wrong password" from "no password yet" |
| `ALLOWED_EMAILS` | Config | Yes | Production, Preview | Invite list, comma-separated; empty means nobody can sign in (fails closed) |
| `ANTHROPIC_API_KEY` | Secret | Yes | Production, Preview | All Claude calls |
| `AI_DAILY_BUDGET_USD` | Config | No | Production, Preview | Per-student daily AI spend cap in USD (default `0.50`) |
| `AI_MODEL_FAST` / `AI_MODEL_SMART` | Config | No | Production, Preview | Override the model for a tier (defaults `claude-haiku-4-5` / `claude-sonnet-5`, set in `lib/ai/models.ts`) |
| `AI_PLAN_DETAIL_TIER` | Config | No | Production, Preview | `SMART` runs every plan-detail call on the SMART model (default FAST; measured slower: first task 6.9 s vs 5.3 s) |
| `CRON_SECRET` | Secret | Yes | Production | Vercel sends it as `Authorization: Bearer …` to `/api/cron/*`; without it, cron routes reject every request |
| `CANVAS_FEED_KEY` | Secret | Recommended | Production, Preview | 32-byte base64 key that encrypts stored Canvas feed URLs. Without it, feed URLs are stored in plaintext. Once rows are encrypted, losing it makes them unreadable. |
| `CANVAS_ALLOWED_HOSTS` | Config | No | Production, Preview | Extra Canvas hostnames beyond the built-in `*.instructure.com` allow-list |
| `DEEPGRAM_API_KEY` | Secret | No | Production, Preview | Browser voice transcription; voice capture is disabled without it |
| `OWNER_EMAIL` | Config | No | Production, Preview | The one account allowed to use the env-based Google integrations |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REFRESH_TOKEN` | Secret | No | Production, Preview | Owner-only Gmail and Google Calendar access; currently unset |

`TANGENT_PIPELINE_V2` (Config, optional, server only) turns on the other V2 features. Since Round 5A, planning always uses draft ChangeSets (preview → confirm), whatever the flag says. It's off unless set to `true` or `1`, and it's read once at startup.

Set automatically or used only in tests (don't add these to Vercel):

- `NODE_ENV` is set by Next.js and Vercel.
- `TANGENT_FAKE_NOW` is a clock override for local tests only.

Every variable in the table goes in `.env.local` for local development. You can omit `CRON_SECRET` locally unless you are testing crons. Without it, the cron routes return 401.

These variables are obsolete; delete them from `.env.local` and from Vercel:

- `CANVAS_API_TOKEN` and `CANVAS_BASE_URL`: the token-based Canvas client was removed.
- `NEXT_PUBLIC_BASE_URL`: nothing reads it.
- `GROQ_API_KEY` and `OPENAI_API_KEY`, if either is present: no Groq or OpenAI code remains.

## Current hardware state

Paused. The last known state below is kept for when hardware resumes.

- **Prototype direction:** XIAO ESP32-S3 Sense, used to validate voice capture and end-to-end communication.
- **Production-intent direction:** a custom PCB centered on the ESP32-S3-MINI-1U-N8 module.
- **Sequence:** validate the software experience before investing deeply in custom hardware and manufacturing.

The repository contains a Raspberry Pi forwarding path, but the exact current physical prototype, enclosure, battery, microphone, button, storage, and radio configuration have not been verified here.

## Strategic shift

TANGENT narrowed from a general productivity concept to high school students. That focus moved school-specific foundations ahead of broad polish and custom hardware: onboarding-generated School Blocks, Canvas deadline ingestion, and recurring schedules became prerequisites rather than optional integrations.

This shift is a central product lesson: a narrow audience becomes defensible when the roadmap is rebuilt around that audience's non-negotiable constraints.

On 2026-11-03 Sid widened the audience to high school and college students, made the product phone-first around follow-through, and paused hardware. Sid confirmed this direction directly in the v3 build brief, without a Council Review.

## Roadmap order

1. **Nov 2026:** Phase 1 core loop.
2. **Late Nov 2026:** 14-day pilot with 20–30 students.
3. **Dec 2026:** Billing, study buddy, and share card.
4. **Jan 2027:** Relaunch at the new semester.
5. **Aug 2027:** School-Year Pass push at back-to-school.

## Confirmed operating decisions

- Focus on high school and college students rather than general productivity users.
- Keep one student per account for the first version.
- Pause hardware, including the Pen, Raspberry Pi path, and `pi-poller`.
- Reach AI through two surfaces only: AddFlow and Ask Tangent.
- Use read-only school and communication integrations unless the user deliberately approves broader permissions.
- Avoid the AI-counselor category and its expectations.
- Use Council Reviews only for consequential decisions, not routine work.
- Keep Resource Preparation production-only and separate from research and strategy.

## Evidence status

The following remain assumptions or unknowns until supported by research, tests, or user confirmation:

- Number of active users, retention, or demonstrated willingness to pay.
- Which capture situations students experience most often and how frequently.
- Whether a dedicated Pen is meaningfully better than phone, watch, earbuds, or school-device capture.
- School policy, privacy, consent, and recording constraints across target schools.
- Final hardware form factor, battery life, microphone performance, unit cost, and manufacturing partner.
- Whether the planned pricing, buyers, and business model work with real students, and which distribution channel works. See the [Research Ledger](RESEARCH-LEDGER.md).
- Exact deployment readiness of each integration.
- Competition, grant, funding, or fellowship eligibility and deadlines.

## Open questions

- Price sensitivity: $4.99 versus $9.99?
- What is week-2 retention? (Now measured: [pilot-metrics.sql](pilot-metrics.sql).)
- Will parents buy the School-Year Pass?
- Is iPhone web push reliable enough for daily check-ins?
- How does a parent-bought pass with a teen-approved recap fit the "one student per account" and "not a family surveillance system" boundaries?
- What single use case creates the strongest repeated demand: assignment capture, reminders, project ideas, schedule changes, or something else?
- Beyond the Student and parent buyers planned above, does adoption depend on schools, programs, or another sponsor?
- What evidence would justify resuming the Pen?
- Which actions may TANGENT take automatically, and which require confirmation?
- What is the minimum privacy and consent model for classroom voice capture, if the Pen resumes?
- Which product metric best proves value before expanding scope?
- Is "enough context" tuned right? The pilot's Grill stop rate should show whether Tangent asks too much.
- Should old task-chat history in `task_chat_messages` be migrated into the new task chats, or left archived?
- Should the Tangents route be removed now that projects carry their own path?
