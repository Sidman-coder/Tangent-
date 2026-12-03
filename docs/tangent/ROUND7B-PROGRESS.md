# Round 7b progress

Read this first after any restart. Spec: `D:\TANGENT showcase\Round 7\tangent-round7b-ship.md`.
Branch `ai/conversation-v2`, never push. AI spend cap $5 (stop calls at $4.50).
Start: HEAD 21c8261, $0 spent in 7b (Round 7 ledger `docs/tangent/round7/eval-spend.json` stood at $4.35).

- [x] FIX 1 routing
- [x] FIX 2 big goals (909d2bc + follow-up)
- [x] FIX 3 memory (same-fact + talk-facts tests, npm test 1282 pass)
- [x] FIX 4 whys (npm test 1286 pass, tsc clean)
- [x] FIX 5 judge: 3 loops done, score is BELOW the 3.6 minimum (r7b-3 full run 3.42; r7b-4 five weak cases 3.31). npm test 1301 pass, tsc clean. No more scoring runs.
- [x] PROVE IT: 6 live checks pass; gate + isolation 7, kitems 5, journeys-ai 6 of 8 then 8 of 8 on re-run (B46); npm test 1301 pass; tsc, lint, build pass
- [x] ROUND7B-REPORT.md (verdict DON'T SHIP: judge minimum not met), MERGE-AND-BETA.md
- AI spend about $4.20 of $5. Nothing pushed.

ROUND7B: COMPLETE
