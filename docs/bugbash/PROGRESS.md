# Bug bash progress

Read this first after a restart. Branch `bugbash/beta-1` (from origin/main 90b303c). Never push.

## Phase 0: setup (done)
- Branch created from origin/main 90b303c. Juann's playtest work is already in main (DECISIONS D2).
- Baseline [ran]: `npm test` 1126 pass / 0 fail; `npx tsc --noEmit` clean; `npx next lint` 0 errors, 4 warnings; `next build` (4 GB heap) passes.
- Installed: @playwright/test 1.65.1, @axe-core/playwright, gremlins.js. Skill: plugin copy (D3).
- `npm run bugbash` + `playwright.config.ts` (phone 390x844 touch / laptop 1440x900, light/dark, BUGBASH_URL).
- Sessions [ran] `tests/bugbash/session.spec.ts`: A and B both signed in and allowed.
- Server for testing: `npx next start -p 3000` after a 4 GB-heap build.

## Phase 1: known bugs (in progress)
Per fix: failing test first, then fix, then `npm test` + `tsc` via scratchpad fixcommit.sh, then commit. Live signed-in proofs are batched after a rebuild (see "Live proof queue").

| ID | Commit | Test | Notes |
|---|---|---|---|
| K1 | 2a4c77c | lib/tidy-guard.test.ts | tidy keeps the DUE line |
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
