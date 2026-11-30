# AI spend (cap $6, stop AI calls at $5.50)

Estimated from the app's own cost table (`lib/ai/call.ts` estimates) and call counts.

| When | What | Calls | Est. cost | Running total |
| --- | --- | --- | --- | --- |
| Phase 0 | none | 0 | $0.00 | $0.00 |
| Phases 1-3 to date (2026-11-29) | server-side AI the specs triggered (AI routes the browser calls are stubbed) | A 0, B 102 | $0.0161 | $0.0161 |
| Phase 2.8 | `injection.spec.ts` (3 asks + task tidy) | B 5 | $0.0081 | $0.0242 |

Measured, not estimated, from here on: each account's own `/api/export` → `tables.ai_usage[].est_cost_usd` (the app's cost table), summed before and after each AI spec [ran] `scratchpad/spend.mjs`.
| Phase 2.9 | journeys 5, 6 (Today/Calendar side calls) | B | $0.0036 | $0.0278 |
| Phase 2.9 | `journeys-ai.spec.ts` run 1 (journeys 2, 3, 4, 7, 8; phone + laptop) | B | $0.0629 | $0.0907 |
| Phase 3 | `journeys-ai.spec.ts` run 2 (after B24, B25) | B | $0.1555 | $0.2462 |
| Phase 3 | `journeys-ai.spec.ts` run 3 (8/8 pass) | B | $0.1644 | $0.4106 |
| Phase 4 | final full run (all AI specs until the key's org limit, ~12:27 UTC; D46) + re-runs | B | $0.0963 | $0.5069 |
| After the limit was raised | 1 check chat call + `journeys-ai`, `journey6`, `kitems` (15 passed) | B | $0.1599 | $0.6668 |

Final [ran] `scratchpad/spend.mjs` (2026-11-29, after the re-runs): A $0.0000, B $0.5069 (271 rows). **Total $0.51 of the $6 cap at that point** (stop line $5.50 never reached). The Anthropic org limit (NEEDS-SID 0) is separate from this cap: it is the key's own monthly limit, shared with whatever else uses that key.


After the limit was raised [ran] (same script, 2026-11-29): A $0.0000; B $0.6668 (327 rows, up from 271). **Total $0.67 of the $6 cap.**
