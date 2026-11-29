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
- **Status:** fixing.
