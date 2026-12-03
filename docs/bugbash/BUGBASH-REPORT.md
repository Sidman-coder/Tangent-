# Bug bash report: beta-1

Branch `bugbash/beta-1` (from origin/main 90b303c), not pushed. Run 2026-11-28 to 2026-11-29 against a local production build (`next start`, UTC server). Evidence logs are in `docs/bugbash/raw/logs/` (gitignored, local only).

## 1. Verdict: BETA-READY

All 11 journeys now pass on the final build (B1–B35) with live AI.

- **What changed:** the earlier NOT YET was only because the Anthropic key hit the organization's monthly usage limit (2026-11-29, about 12:27 UTC). Sid raised the limit. A real chat call as B then answered 200 with a real reply, and the server logged no Anthropic errors [ran].
- **AI re-run [ran]** (2026-11-29, local `next start` on :3004, TZ=UTC, log `docs/bugbash/raw/logs/final-ai-run1.log`): `npx playwright test tests/bugbash/journeys-ai.spec.ts tests/bugbash/journey6.spec.ts tests/bugbash/kitems.spec.ts` gave **15 passed, 0 failed**. The 25 skips are by design: these specs run at phone-light and laptop-light only, and the K-items at laptop-light only, to save AI spend.
  - Journeys 2, 3+7, 4 and 8 passed at phone-light and laptop-light, with live AI (plans confirmed, round 2 started).
  - Journey 6 passed, including the rail ask, which got a real AI answer, at phone-light and laptop-light.
  - K1, K7, K8, K14 and K16 passed with live AI. Screenshots are in `docs/bugbash/raw/kitems/`. K8 offers "Add soccer as busy time?" and makes no plan. K16 answers in chat and saves nothing.
- **No fixes were needed**, so no app code changed after the B35 build.

Every other done criterion passed on the final build [ran]:

- **K-items:** all fixed and proven, or recorded.
- **Sweep:** 0 hard issues.
- **Security:** isolation, the gate and the client-secrets check pass.
- **Limits:** rate and length limits are in place.
- **Accessibility:** 0 serious or critical a11y issues.
- **Checks:** re-run last, after the AI re-run [ran]. `npm test` passed 1196/1196 and tsc exited 0. Lint had 0 errors and 4 warnings (the baseline). The build exited 0 (`docs/bugbash/raw/logs/final-ai-*.log`).

## 2. Counts

| | Found | Fixed | NEEDS-SID |
|---|---|---|---|
| Known bugs (K1–K27) | 27 | 24 fixed in this run; K2 and K23 were already fixed (853bf4a, cbb4996); K25 couldn't be reproduced (`hydration.spec.ts` 90/90 [ran]) | K26's key, K3 and K10 migrations |
| New bugs (B1–B35) | 35 | 34 | B6 |
| **Total** | **62** | **58 + 2 already fixed + 1 not reproduced** | **4 actions** |

## 3. NEEDS-SID

Details are in `docs/bugbash/NEEDS-SID.md`. None of these blocks beta. The Anthropic usage limit (old item 0) is resolved: Sid raised it, and the AI re-run passed (section 1).

1. **Deepgram key needs Member permission (live words while talking).**
   1. Create a key with **Member** permission.
   2. Set it as `DEEPGRAM_API_KEY` in Vercel (Production and Preview) and redeploy.
   3. Revoke the old key.

   Voice works now, but the words appear only after the student stops.
2. **Migrations (not blocking; the app works before and after).** Run these in this order. Each has a check query in `docs/MANUAL-STEPS.md` under "Bug bash (beta-1): migrations".
   1. `supabase/migrations/20261128000000_task_external_unique.sql` (K3)
   2. `supabase/migrations/20261128010000_task_all_day.sql` (K10)
3. **Next.js major upgrade (B6).** On a branch, run `npx @next/codemod@canary upgrade latest`, then the build, `npm test` and `npm run bugbash`. No 14.x release fixes the advisories.
4. **Product calls (your choice, not bugs).** These came from the user simulations and the heuristic review (NEEDS-SID item 4). The top one: the project trash icon sits beside the Plan/Map toggle, with no undo (F11, flagged by all 3 raters).

## 4. Fix commits

| ID | Commit | What |
|---|---|---|
| K1 | 2a4c77c | tidy keeps the DUE day a capture was saved with |
| K15 | 4bda22a | background tidy only fixes casing and spacing in titles |
| K3 | 2d035b6 | one Canvas sync at a time plus unique index backstop |
| K4 | fb8322e | busy times reach every AI prompt and the calendar rail |
| K5 | e37ec86 | Not today keeps later project steps where they are when it can |
| K6 | 373e115 | Too big as the Not today reason starts the pieces tomorrow |
| K7 | 0993075 | study for X on DAY is due DAY and always lands before it |
| K8 | a7ee17c | a repeating busy time only gets the busy-time offer on every surface |
| K9 | 8ae6e5a | Canvas work is a Goal step with a deadline and School blocks are fixed |
| K10 | fc8dbc9 | all-day events read All day everywhere, with an all_day column |
| K11 | c006a48 | a fact with a calendar date expires after that date |
| K12 | bebe419 | old step lines read Saturday at 7:00 PM: inventory |
| K13 | 6c3a31f | course codes leave every notification, old ones too |
| K14 | 1740254 | no questions after appointments, commitments or errands |
| K16 | c745299 | chat sentences go to talk, not capture |
| K17 | 81641b7 | School is made on load and shows as an area, no empty ring |
| K18 | 750bc01 | no School blocks on holidays, winter break or a stated day off |
| K19 | bae19e7 | move it to Thursday moves the step; reasons can't claim a move |
| K20 | e6557bd | project matching: one stemmer, acronyms, insta, learned aliases |
| K21 | 9082ff9 | a dated task on a full day takes the first free slot, not 4 PM |
| K22 | eb15a3c | long step titles cut a clause, never articles; full text kept in notes |
| K24 | e69b0a6 | past due in AI text, notifications and the bulk confirm |
| K27 | 7ce113f | export also includes events, ai_usage and pending confirmations |
| K26 | 9c6528a | voice failures say what to do; no 502 per press; no silent mic |
| B1 | 706d91d | retry a query refused as JWT issued at future |
| B2, B3 | 2b3c5a5 | plain error answers, never raw SQL or store text |
| B4 | 5998de3 | renaming a chat that isn't there says not found |
| B5 | faf64b1 | patch zod and source-map-js advisories |
| B7 | 16aa3ff | per-student and per-IP rate limits, friendly 429 |
| B8 | e0f8ffe | server-side length limits on every text field |
| B9 | be3c3f1 | Report a problem row in Help and privacy |
| B10 | f0f8d7b | redirect before rendering, no React #310 |
| B11 | 3e6e62f | Escape closes the New Tangent dialog |
| B12 | 07fe7cf | first screen says age is required when asked |
| B13 | 9ecf055 | 44px hit areas on phones |
| B14 | b95a204 | accessible names and map contrast |
| B15 | 3304565 | add-on-date link opens under the day panel |
| B16 | e60136c | page loads use the AI rate allowance |
| B17 | e7a3d1e | pages load forever when Tangent is unreachable |
| B18 | 7f48354 | a long name makes Home wider than a phone |
| B19 | 030d7af | a long next title fills Home's greeting |
| B20 | f39c45f | Escape doesn't close How did it go |
| B21 | 27e75ee | short task title is a narrow tap target |
| B22 | 4470f87 | phone Month shows no bar on a day with one or two steps |
| B23 | 6b44088 | next tap after a Month drag does nothing |
| B24 | f2d7a1e | Plan this on a class goal asks instead of planning |
| B25 | 8d79d0f | Start this on a Tangent asks to plan again |
| B26 | 90a708b | the daily question drops the answer it offered |
| B27 | abd6a48 | plan this in a step chat talks instead of drafting |
| B28 | 52584a0 | What did you mean in a step chat has no taps |
| B29 | b6af794 | step notes show machine dates |
| B30 | 03088b4 | noticed habits read out of order and 10 in 10 |
| B31 | c6b6b8b | activity note contradicts its suggested steps |
| B32 | b1a5823 | done toggle named Not done while pressed |
| B33 | 37f2419 | a failed round plan offers a fake round |
| B34 | d249246 | Calendar background labels logged a 502 when the AI was down |
| B35 | f047ca4 | /tangents hydration mismatch when the list loads first |

Harness and decision commits (no app change) are in `git log main..HEAD`. DECISIONS.md holds D1–D52.

## 5. Security results

| Check | Result |
|---|---|
| Isolation: B can't read, change or delete A's tasks, plans, Tangents, chats, facts or export | pass [ran] `isolation.spec.ts` in `final-run.log`; B1–B4 fixed |
| Gate: signed-out and uninvited users can't reach the app or the API | pass [ran] `gate.spec.ts` in `final-run.log` |
| Error answers | plain words, never raw SQL or store text (B2, B3) [unit tests] |
| RLS | all 26 tables have RLS [code]; `waitlist` has no policies (service role only) |
| Client secrets | the `.next/static` of the final build has 3 JWTs, all role `anon`; no `sk-ant-`, `service_role` or server key names [ran]; tracked files have none [ran] |
| Rate limits (B7) | per-student and per-IP, friendly 429 with Retry-After [ran] `limits.spec.ts` in `rerun1.log` |
| Length limits (B8) | a 5,000-character title is refused server-side [ran] `limits.spec.ts` |
| Prompt injection | a planted instruction was named and ignored, and 0 tasks moved [ran] earlier on 2026-11-29. The AI's write tools are add/move/create only, with no delete [code]. Not re-run on the final build: its final-build run hit the AI limit, and the AI re-run covered the journeys and K-items only |
| `npm audit --omit=dev` | only Next 14.2.35 and its postcss are left (B6, NEEDS-SID 3); B5 fixed |
| Delete account, Delete all my data, Forget everything | never confirmed live; covered by unit and route tests |

## 6. Real-phone checks (up to 5)

1. **Google sign-in:** sign in with Google on the phone (the sweep can't follow accounts.google.com, D29).
2. **Live voice:** after the new Deepgram key, hold the mic on Capture and speak. Words should appear while you talk.
3. **AI capture and planning:** on the deployed app (it may use a different key from local), type "english essay due friday" on Home. Check that it's saved for Friday, then plan it and confirm.
4. **Month view:** on Calendar, check that days with one or two steps show bars. Drag a step to another day, then tap a different step (B22, B23).
5. **Dark theme:** switch to dark and check Home, Calendar and a project are readable (the map contrast fix is B14).

## 7. How to re-run

```
npm run build && npx next start            # or use the Vercel preview
BUGBASH_URL=<vercel preview URL> npm run bugbash
```

- **Sessions:** `.auth/student-a.json` and `.auth/student-b.json` are signed-in sessions for the host they were made on. Against a Vercel preview, make fresh ones for that host, or the signed-in tests skip themselves.
- **Projects:** the tests use phone-light, phone-dark, laptop-light and laptop-dark, one worker. A full run takes about 2 hours.
- **AI spend:** the AI tests spend real money (about $0.10 a full run).

## 8. AI spend

**$0.67** of the $6 cap. The AI re-run after the limit was raised cost $0.16, including the one check call. Details are in `docs/bugbash/AI-SPEND.md`.

## Notes for Sid

- **Servers:** none are left running. Ports 3000–3004 were free after the final run [ran].
- **Branch:** `bugbash/beta-1` has all commits, not pushed. The untracked `docs/design/screens/review-2026-11-24/` was left alone.
