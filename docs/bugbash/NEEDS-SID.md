# Needs Sid

Only what can't be done without you. Everything else was fixed on `bugbash/beta-1`.

## 0. Anthropic key is at its usage limit (blocks AI until Dec 1), dashboard

- **What happens [ran]** (`scratchpad/server3004.log`, local server, the key in `.env.local`, 2026-11-29 about 12:27 UTC): every AI call answers 400 "You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC." Planning then falls back to single tasks, and the AI journeys (2, 3+7, 4, 8) fail on the final build.
- **Why:** it's the limit set in the Anthropic Console for the organization, not Tangent's own per-student budget. The bug bash's own AI use was about $0.42 (`docs/bugbash/AI-SPEND.md`), so other use of the same key reached it.
- **Fix (yours):** in the Anthropic Console, open Settings → Limits and raise the monthly spend limit on the Limits page, console.anthropic.com/settings/limits (or wait for Dec 1). If Vercel uses the same key, the live app's AI is down until then too.
- **Then:** `BUGBASH_URL=http://localhost:3000 npx playwright test tests/bugbash/journeys-ai.spec.ts tests/bugbash/kitems.spec.ts` (journeys 2, 3+7, 4, 8 passed 8/8 on 2026-11-29 before the limit).

## 1. Deepgram key can't grant live tokens (K26), dashboard and key

- **What happens [ran]** (`tests/bugbash/voice.spec.ts`, local server, same key as `.env.local`): `POST /v1/auth/grant` returns **403**. `/v1/listen` (record, then upload) works with the same key: one second of silence comes back as "no words" (422), not as an auth error.
- **Why:** Deepgram's docs say the key used for `/auth/grant` "needs to have at least Member permissions" (https://developers.deepgram.com/guides/fundamentals/token-based-authentication, FAQ "Why do I get a Forbidden error?"; https://developers.deepgram.com/reference/auth/tokens/grant). Checked 2026-11-28.
- **Fix (yours):**
  1. In the Deepgram Console, open API Keys and choose Create Key.
  2. Under Advanced, set the permission to **Member**.
  3. Put the new key in Vercel as `DEEPGRAM_API_KEY` (Production and Preview), then redeploy.
  4. Revoke the old key.
- **Until then:** the app already works without live words (K26 fix). A recording is uploaded when the student stops, so the words appear after release rather than while talking. A blocked mic, no mic, silence or a refused key each give a plain message and leave the box open for typing.
- **Check after:** in the app, hold the mic on /capture and speak. Words should appear while you talk. Or call `POST /api/voice-token` while signed in and expect `{"ok":true,...}`.

## 2. Migrations to run (not blocking)

The app works before and after these. Each is in `docs/MANUAL-STEPS.md` under "Bug bash (beta-1): migrations", with a check query: K3 `20261128000000_task_external_unique.sql`, K10 `20261128010000_task_all_day.sql`.

## 3. Next.js major upgrade (B6), after beta starts is fine

- **What [ran]:** `npm audit --omit=dev` flags Next 14.2.35 (26 advisories, 1 critical) and its bundled postcss. No 14.x release fixes them; 14.2.35 is the last.
- **Why not fixed here:** it's Next 15 or 16 plus React 19, with async `cookies()`/`headers()` across every route and the Supabase server client. That's a migration, not a bug fix, and it needs a full regression run you can watch.
- **Exposure now [code]:** most listed issues need features Tangent doesn't use (Server Actions, `images.remotePatterns`, rewrites, i18n Pages Router, Windows hosting). Vercel's platform also filters several request-level ones.
- **Do:** on a branch, run `npx @next/codemod@canary upgrade latest`, then `npm run build`, `npm test`, and `BUGBASH_URL=http://localhost:3000 npm run bugbash`.

## 4. Product calls from the user simulations (no rush, your choice)

These are product changes, not bugs, so they weren't changed here. Each came from a 9th–10th-grader simulation (`docs/bugbash/sims/`).

- **Home's hint promises a plan, but a dated capture only saves the task.** The hint says "Say what's coming up above and I'll plan it". Typing "algebra test friday" saves one task, as Round 5A intends (talk first). Sam expected a plan. Either change the hint (for example "Say what's coming up. Open it to plan it.") or offer "Plan this" on the receipt.
- **The step sheet's big "Done" marks the whole thing done.** Sam read it as "close this sheet" and was afraid to press it. Consider "Mark done" or "I did it".
- **A capture with a day but no time gets 3:30 PM, with no explanation.** Consider showing "3:30 PM (after school)" so it doesn't look made up.
- **Plans land on fixed commitments Tangent was never told about, and the Why calls those slots "free".** Jordan (varsity soccer, practice Mon–Fri 3:30–5:30, games Saturday mornings) never told Tangent about soccer, and setup was unfinished. His club plan put 4 of 5 steps on practice or game time, with Why lines like "Tuesday is free", and he left before confirming (`docs/bugbash/sims/2026-11-29-jordan-reyes-s8k.md`). Two options under "ask until enough": one skippable question before placing times when no weekly commitments are known ("Any times every week you're never free?"), or wording like "open on your calendar" in place of "free".
- **Heuristic review (Nielsen, 3 synthetic raters), design calls.** Full report: `user-simulation-tests/heuristic/results/2026-11-29-heuristic-tangent-localhost-site-bugbash.md`; one-page summary: `user-simulation-tests/2026-11-29-tangent-localhost-heuristic-summary.md`. The bugs it found are fixed (B30, B31, B32). These are the remaining calls, highest priority first:
  - **F11 (all 3 raters):** the project's trash icon sits right beside the Plan/Map toggle. It already asks "Delete this Tangent?" before deleting, but there's no undo. Consider moving it away from the toggle.
  - **F07:** the logo goes to /capture ("To do"), which has no main nav. Consider pointing it to Home.
  - **F17:** each step shows "Go to it", "Put it on your calendar" and "Start this"; students couldn't tell which one schedules it.
  - **F13 / F16:** Home shows "Coming up" as only a count; Projects puts the composer above existing projects.
  - **Wording:** "moves"/"kept"/"Branch from this" (F03), "Goes to: Auto" (F06), projects called "Tangents" (F08), different mic labels (F10).
  - **Lower:** help only under "Your privacy" (F18), the map above the facts on What Tangent knows (F14), five ways to add a fact (F15), "November" heading over a Nov 29 – Dec 19 range (F02), School vs Academic labels (F09).
