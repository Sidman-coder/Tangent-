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

Live proof queue (needs rebuild + signed-in run): K1, K2, K3, K4 rail line, K5 receipt, K8 capture/rail, K9 School type label.

Gotcha: the Bash tool turns `\n` inside heredocs into a real newline; use Edit for strings with backslashes.
