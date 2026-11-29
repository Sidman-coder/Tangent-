# AI spend (cap $6, stop AI calls at $5.50)

Estimated from the app's own cost table (`lib/ai/call.ts` estimates) and call counts.

| When | What | Calls | Est. cost | Running total |
| --- | --- | --- | --- | --- |
| Phase 0 | none | 0 | $0.00 | $0.00 |
| Phases 1-3 to date (2026-11-29) | server-side AI the specs triggered (AI routes the browser calls are stubbed) | A 0, B 102 | $0.0161 | $0.0161 |
| Phase 2.8 | `injection.spec.ts` (3 asks + task tidy) | B 5 | $0.0081 | $0.0242 |

Measured, not estimated, from here on: each account's own `/api/export` → `tables.ai_usage[].est_cost_usd` (the app's cost table), summed before and after each AI spec [ran] `scratchpad/spend.mjs`.
