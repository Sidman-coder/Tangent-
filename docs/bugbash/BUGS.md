# Bug bash: findings (Phase 2 onward)

Each finding: ID, severity (Blocker / Major / Minor / Polish), where, steps, expected vs actual, evidence, root cause, status.
K-items (Phase 1) are in PROGRESS.md and DECISIONS.md.

## B1 · Major · /api/state (and every signed-in read) after a session refresh
- **Steps:** use a session whose access token has expired, so the server refreshes it, then load any signed-in page or `GET /api/state`.
- **Expected:** the page loads.
- **Actual:** sometimes `500` with an empty body; the app gets "Unexpected end of JSON input". Server log: `Error: [store] getAppState: JWT issued at future` `code: 'PGRST303'`.
- **Evidence [ran]:** twice, `tests/bugbash/setup/onboard-a.spec.ts` (first run) and `tests/bugbash/isolation.spec.ts` (first run), at the first request of a stored session; server log `scratchpad/server3003.log`.
- **Root cause:** a freshly issued JWT can carry an `iat` a moment ahead of PostgREST's clock; PostgREST rejects it (401 PGRST303) and `lib/store.ts` `fail()` throws. `app/api/state/route.ts` has no catch, so Next answers an empty 500. Nothing retried. About once an hour per student (token lifetime).
- **Status:** fixing.
