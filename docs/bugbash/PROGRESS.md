# Bug bash progress

Read this first after a restart. Branch `bugbash/beta-1` (from origin/main 90b303c). Never push.

## Phase 0: setup (done)
- Branch created from origin/main 90b303c. Juann's playtest work is already in main (DECISIONS D2).
- Baseline [ran]: `npm test` 1126 pass / 0 fail; `npx tsc --noEmit` clean; `npx next lint` 0 errors, 4 warnings; `next build` (4 GB heap) passes.
- Installed: @playwright/test 1.65.1, @axe-core/playwright, gremlins.js. Skill: plugin copy (D3).
- `npm run bugbash` + `playwright.config.ts` (phone 390x844 touch / laptop 1440x900, light/dark, BUGBASH_URL).
- Sessions [ran] `tests/bugbash/session.spec.ts`: A and B both signed in and allowed.
- Server for testing: `npx next start -p 3000` after a 4 GB-heap build.

## Phase 1: known bugs
(in progress)
