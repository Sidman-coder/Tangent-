# Bug bash progress

Read this first after a restart. Branch `bugbash/beta-1` (from origin/main 90b303c). Never push.

## Phase 0: setup (done)
- Branch created from origin/main 90b303c. Juann's playtest work is already in main (DECISIONS D2).
- Baseline [ran]: `npm test` 1126 pass / 0 fail; `npx tsc --noEmit` clean; `npx next lint` 0 errors, 4 warnings; `next build` (4 GB heap) passes.
- Installed: @playwright/test 1.65.1, @axe-core/playwright, gremlins.js. Skill: plugin copy (D3).
- `npm run bugbash` + `playwright.config.ts` (phone 390x844 touch / laptop 1440x900, light/dark, BUGBASH_URL).
- Sessions [ran] `tests/bugbash/session.spec.ts`: A and B both signed in and allowed.
- Server for testing: `TZ=UTC npx next start -p 3003` after a 4 GB-heap build (3000-3002 held by orphaned servers, D13). Run specs with `BUGBASH_URL=http://localhost:3003`.
- Account A was onboarded as "Sam" (D13/D16); the theme is the app's own setting (`tangent-theme` in localStorage), so dark projects must seed it.

## Phase 1: known bugs (done: all 27 fixed or recorded; live proofs K25, K26 [ran]; rest of the queue re-proven in Phase 3)
Per fix: failing test first, then fix, then `npm test` + `tsc` via scratchpad fixcommit.sh, then commit. Live signed-in proofs are batched after a rebuild (see "Live proof queue").

| ID | Commit | Test | Notes |
|---|---|---|---|
| K1 | 2a4c77c | lib/tidy-guard.test.ts | tidy keeps the DUE line |
| K2 | 853bf4a (earlier) | lib/canvas-sync-repair.test.ts 4/4 [ran] | URL read with textValue; stored `[object Object]` links repaired on next sync; was already on this branch before the bash |
| K15 | 4bda22a | lib/tidy-guard.test.ts | tidy title: casing/spacing only |
| K3 | 2d035b6 | lib/single-flight.test.ts, lib/canvas-sync-repair.test.ts | migration 20261128000000 (NEEDS-SID) |
| K4 | fb8322e | lib/student/busy-lines.test.ts, lib/week-lines.test.ts | busy KEEP in pack, brief, voice agent, rail line |
| K5 | e37ec86 | lib/today-steps.test.ts | receipt+Undo already there (Juann); lightest day stays before next step |
| K6 | 373e115 | lib/today-steps.test.ts | Not today -> Too big pieces start tomorrow |
| K7 | 0993075 | lib/router-quick.test.ts, lib/study-before.test.ts | "study for X on DAY" due DAY, placed before it |
| K8 | a7ee17c | lib/busy-offer.test.ts | busy-only reply on every surface and turn (was Home first turn only) |
| K9 | 8ae6e5a | lib/task-kind.test.ts, lib/pipeline/bulk-action.test.ts | Canvas work = Goal step + deadline; School = fixed (read-time correction); D5 |
| K10 | fc8dbc9 | lib/all-day.test.ts | all_day column (migration 20261128010000, MANUAL-STEPS 6) with note fallback; All day on Next up, list rows, task detail, brief |
| K11 | c006a48 | lib/student/context-pack.test.ts | facts with a calendar date expire after it; (said), Because relevance and dedupe were already in code [ran] |
| K12 | bebe419 | lib/if-then.test.ts | steps saved with the old "At 7:00 PM Saturday, then" line now read "Saturday at 7:00 PM: …" |
| K13 | 6c3a31f | lib/course.test.ts, probe k13p [ran] | course tags stripped in bell + desktop; empty briefs, expired offers, overdue merge, badge = visible unread already held [ran probe] |
| K14 | 1740254 | lib/ask-gate.test.ts | no questions for Appointment or Reminder tasks (soccer practice, driving test, errands), whatever their words |
| K16 | c745299 | lib/pipeline/talk-route.test.ts | opinions, feelings and replies are answered, not saved; a command word or clock time still captures (D6) |
| K17 | 81641b7 | lib/school-work.test.ts, lib/sidebar-recents.test.ts | School made on load from School blocks or Canvas items; sidebar shows School/Work with no 0-of-0 ring, School opens /projects/school |
| K18 | 750bc01 | lib/holidays.test.ts, lib/no-school.test.ts, lib/commitments.test.ts | no School blocks on Thanksgiving Thu-Fri, Dec 24-Jan 1, Labor/MLK/Memorial Day (generated or stored); "no school Friday" clears that day (D7) |
| K19 | bae19e7 | lib/pipeline/step-move.test.ts | "move <step|it> to <weekday>" moves that step in the planner and on a saved plan (preview); "Moved to Thursday" on a Wednesday step fails claimCheck (D8) |
| K20 | e6557bd | lib/project-match.test.ts, lib/pipeline/match.test.ts | one stemmer both sides, acronyms, 4+ letter prefix (insta), learned aliases read by Home/clarify (D9) |
| K21 | 9082ff9 | lib/load.test.ts "K21" | fallbackOpenTime: first free slot that fits (late evening, then 30 min), used by placeNewTask and spreadSessions (D10) |
| K22 | eb15a3c | lib/if-then.test.ts "K22" | shortTitle cuts a clause only, no article drop; stepTitle keeps full text as FOCUS (D11) |
| K23 | cbb4996 (earlier) | lib/you-map.test.ts "factCount is the map's number" [ran] | already one count source (D12) |
| K24 | e69b0a6 | lib/past-due.test.ts | sayPastDue on AI text, notifications, brief; bulk confirm wording (D12) |
| K25 | (no code) | tests/bugbash/hydration.spec.ts 90/90 [ran] | no reproduction at phone/laptop, A/B/signed out, UTC server vs ET browser across midnight (D16) |
| K26 | 9c6528a | lib/voice-errors.test.ts; tests/bugbash/voice.spec.ts | token 403 → normal no-live answer; friendly errors; no silent mic; key fix in NEEDS-SID (D15) |
| K27 | 7ce113f | lib/settings/settings.test.ts "K27" | step_events already exported; added events, ai_usage, pending_confirmations (D14) |

Live proof queue (needs rebuild + signed-in run): K1, K2, K3, K4 rail line, K5 receipt, K8 capture/rail, K9 School type label, K10 All day on Next up/detail, K13 bell rows, K17 sidebar School row.

Gotcha: the Bash tool turns `\n` inside heredocs into a real newline; use Edit for strings with backslashes.

## Phase 2: find everything else (in progress)
Order (most uncertain / most severe first):
1. Security: done except prompt injection / sensitive disclosure (AI; do with journeys).
   - isolation [ran] `tests/bugbash/isolation.spec.ts` (B1-B4 fixed); gate [ran] `tests/bugbash/gate.spec.ts`;
   - RLS [code]: all 26 tables have RLS; 17 have the four own-row policies; ai_usage, ai_decisions, events, step_events are select/insert(/delete) by design; waitlist RLS with no policies (service role only).
   - secrets [ran]: none in tracked files; `.next/static` holds only the `anon` JWT.
   - npm audit [ran]: B5 fixed; B6 (Next major) in NEEDS-SID 3.
   - rate limits B7, length limits B8 [ran] `tests/bugbash/limits.spec.ts`; Report a problem B9.
2. Click-everything sweep + layout: `tests/bugbash/sweep.spec.ts` (D19). First full run stopped at 111/172 (old sweep code; phone-light, phone-dark, laptop-light done) and triaged:
   - real: tap targets -> B13 fixed 9ecf055 [ran `tap-targets.spec.ts` 14/14 phone-light].
   - false positives, sweep taught (re-run pending): selected tab/filter clicks (D23); inline-link taps; YouMap overlap under reduced motion (D24); "Continue with Google" leaves the site, skipped (D29); week-grid slots clipped by their own scroller (overlap uses the visible part, D29); focus moves, file pickers, downloads count as a response ("New: add to Tangent" focuses the composer, "Choose .ics file", "Download"); controls inside `[inert]` (folded sidebar recents "All projects") skipped.
   - Journey 1 [ran] `journey1.spec.ts` (B onboarded as Bea, 15, 10th; re-run after the sweep's Redo setup).
   - B10 #310 fixed; B11 Escape on New Tangent fixed 3e6e62f [ran escape.spec 6/6]; B12 about-screen copy fixed 07fe7cf [ran unit + journey1].
   - Full sweep re-run: at the end, on the final build (regression gate for Phase 4).
3-5. Running one at a time on :3004. Done: a11y (108/108 after B14), forms (2/2 twice after B15, B16), failures (12/12 after B17), two-tabs (2/2; second delete answers 404, D35). B18 (long names widen Home) fixed; the harness's sideways check missed phone overflow (D36), so the phone sweep is being re-run. Queue: `time-edges.spec.ts`, `gremlins.spec.ts` (seed 20261128; blocks delete account, delete all, forget everything, Redo setup, sign out, clear AI activity; AI stubbed), `injection.spec.ts` (3 live AI calls as B, API only).
   - Not a bug: /api/plans create cuts titles at 120, but the only UI path (AddTaskModal new project) has `maxLength={120}`.
   - Injection [code]: the AI's write tools are add_task, move_tasks, create_plan only (no delete); Gmail/Google tools are owner-only; V2 home edits are previews the student confirms.
6. Journeys 2-11 (AI, spend-tracked), then user-simulation and heuristic test.
   - Phone-light sweep hung (harness, D37): fixed; it surfaced B20 (Escape on the after-Done card) fixed f39c45f [ran step-follow.spec 2/2]. Phone-light B+signedOut sweep re-run [ran] 25/26 then /settings/data 1/1 after D38 (download wait); soft issues only: Home tap-target under the daily-question scrim, YouMap points (D24/D30); B21 (short title tap width) fixed 27e75ee [ran tap-targets 15/15].
   - time-edges [ran] 5/5 (incl. heavy: 200 tasks + 15 projects, 390px / and /calendar 0px sideways); gremlins [ran] 5/5 (seed 20261128, 0 page/console errors, 0 bad responses; temp project for /projects/:id); injection [ran] 1/1 (planted instruction named and ignored, 0 tasks moved; spend in AI-SPEND.md).
   - Journeys 9, 10 [ran] 2/2 each; 5, 11 [ran] 2/2 after harness fixes (D39); 6 [ran] 2/2 after B22 (phone Month bars, 4470f87) and B23 (tap after drag, 6b44088), rebuilt. forms.spec now cleans up (D40; B had 56 leftover form tasks, deleted). AI journeys 2, 3+7, 4, 8 [ran] `journeys-ai.spec.ts` 8/8 at phone-light and laptop-light after B24 (Plan this on a class goal asked instead of planning, f2d7a1e) and B25 (Start this asked to plan again, 8d79d0f) and harness D41. Journey 2 voice leg: D26 (tone only; real speech is a phone check). AI spend $0.4106 so far. Next: user simulations (two 9th-10th graders) + heuristic test, then the final rebuild + full sweep + security + K-items signed in.
Findings -> docs/bugbash/BUGS.md (B-numbers). Fixes since last rebuild: 4 (B26 90a708b, B27 abd6a48, B28 52584a0, B29 b6af794; fixes B1-B29 total, B6 in NEEDS-SID). Sam's simulation done (abandoned at step 7, report docs/bugbash/sims/2026-11-29-sam-patel-t5d.md; found B27-B29 and 3 product calls, NEEDS-SID section 4). Rebuilt with B26-B29; B27, B28, B29 re-checked live [ran]. Jordan's simulation done (abandoned at step 2: plan placed on soccer time Tangent was never told about; product call, NEEDS-SID section 4; report docs/bugbash/sims/2026-11-29-jordan-reyes-s8k.md). Next: heuristic test, then the full sweep + security + K-items. AI spend $0.4182 (probe, 2026-11-29). The sim driver (sim-driver.tmp.mjs, port 3999) is temporary: quit it and delete the file before the final commit.
After Phase 5 (report written, PROGRESS ends `BUGBASH: COMPLETE`, final commit, no push): Sid asked (2026-11-29) to shut the computer down: stop the :3004 server, then `shutdown /s /t 60` (cancel with `shutdown /a`).
Server: port **3004** now (`TZ=UTC npx next start -p 3004`). Ports 3000-3003 are held by orphaned servers this session can't stop (report them to Sid).

## Phase 2 end / Phase 3 end (2026-11-29)
- Heuristic test done (D43): report `user-simulation-tests/heuristic/results/2026-11-29-heuristic-tangent-localhost-site-bugbash.md`, summary `user-simulation-tests/2026-11-29-tangent-localhost-heuristic-summary.md`, commit 4d1809b. Bugs: B30 03088b4, B31 c6b6b8b, B32 b1a5823. Design calls in NEEDS-SID section 4.
- Sim driver quit and deleted. Rebuilt with B30-B32 (exit 0, lint 4 warnings as baseline); server :3004 restarted.
- Next (Phase 4): `BUGBASH_URL=http://localhost:3004 npm run bugbash` full run, log in scratchpad `final-run.log`; then npm test, tsc, lint; K-items signed in; AI-SPEND; then Phase 5 report.

## Phase 4 (in progress, 2026-11-29)
- Final build (B30-B32) [ran]: build exit 0; `npm test` 1194/1194; tsc clean; lint 0 errors, 4 warnings (baseline).
- Full run on :3004 started (task b8dtd1sby, log `scratchpad/final-run.log`, 760 tests). Forms test harness fix D44 (e04b74a).
- From about 12:27 UTC the Anthropic key is at its org spend limit until 2026-12-01 (NEEDS-SID 0, D46). AI-dependent failures are blocked, not bugs; it surfaced B33 (fake round 2), fixed 37f2419, after the :3004 build.
- Sweep soft issues so far: Home tap target under the daily-question scrim (D37), YouMap points (D24/D30). Same as before.
- After the run: stop :3004, rebuild (B33), restart, re-run npm test/tsc/lint, `tests/bugbash/kitems.spec.ts` (new, D45) and any failures; then AI-SPEND rows, report, `BUGBASH: COMPLETE`, shutdown.
- Triaged during the run: B34 (short-titles 502, d249246), B35 (/tangents hydration #418, f047ca4); harness D47 (voice specs close the daily question), D48 (forms "x" check), D49 (B7 burst waits a full window; caused month-view/redirects 429s), D50 (sweep skips inert recents links), D51 (YouMap held still on laptop /settings). Journey 6 rail ask, injection, AI journeys: D46.
- Leftover test data on B to remove at the end: Tangent "Get into debate phone-light mx1r6pox" (journey 8 phone-light, couldn't clean up while AI was down).
- After the run: rebuild (B33-B35), re-run failed specs + sweep laptop-light + short-titles + kitems.

## Phase 4 results (2026-11-29, final build with B33-B35)
- [ran] `npm test` 1196/1196 (`docs/bugbash/raw/logs/npmtest-final.log`); tsc exit 0; lint 0 errors, 4 warnings baseline (`lint-final.log`); build exit 0 (`build-final2.log`).
- [ran] full run `final-run.log`: 564 passed, 41 failed, 155 skipped. All 41 triaged: harness D44/D48/D49/D50/D51, B34/B35 (fixed, rebuilt), D47, and D46 (Anthropic limit).
- [ran] re-runs on the rebuilt server: `rerun1.log` 72 passed, 40 skipped, 0 failed (forms, two-tabs, voice, voice-mic, failures, short-titles, limits, month-view, redirects, time-edges); `rerun-sweep.log` laptop-light + laptop-dark 86/86, only soft overlap notes (D52).
- [ran] `kitems.spec.ts` laptop-light 5/5 (`kitems.log`, K1 K7 K8 K14 K16). The server still logged "Anthropic error 400" during it, so these passed on the no-AI path.
- [ran] client bundle: `.next/static` holds 3 JWTs, all role `anon`; no `sk-ant-`, `service_role` or server key names.
- Not met: journeys 2, 3+7, 4, 8 and journey 6's rail ask need AI, blocked by the org limit (NEEDS-SID 0). They passed 8/8 earlier on 2026-11-29 on the B30-B32 build.
- Cleanup [ran]: B's leftover Tangent "Get into debate phone-light mx1r6pox" and two "x" tasks deleted through `/api/path` and `/api/tasks` (200 each).

## Phase 5 (done)
- Report: `docs/bugbash/BUGBASH-REPORT.md` (verdict NOT YET: AI journeys can't pass until the Anthropic limit lifts).
- Evidence logs copied to `docs/bugbash/raw/logs/` (gitignored, local).


## After the AI limit was raised (2026-11-29)
- [ran] Rebuilt (`NODE_OPTIONS=--max-old-space-size=4096`, exit 0) and ran `TZ=UTC npx next start -p 3004`. A chat call as B answered 200 with a real reply; the server logged no Anthropic errors.
- [ran] `journeys-ai.spec.ts`, `journey6.spec.ts`, `kitems.spec.ts`: 15 passed, 0 failed, 25 skipped by design (`docs/bugbash/raw/logs/final-ai-run1.log`). No fixes needed.
- [ran] B has no leftover test data. AI spend for this run was $0.1599 (total $0.6668).
- [ran] Server stopped. Then `npm test` 1196/1196, tsc exit 0, lint 0 errors and 4 warnings, build exit 0.
- Verdict: BETA-READY (report section 1).

BUGBASH: COMPLETE
