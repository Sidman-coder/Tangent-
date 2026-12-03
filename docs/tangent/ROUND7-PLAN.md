# Round 7 plan: the AI conversation

Spec: `D:\TANGENT showcase\Round 7\tangent-round7-ai-conversation.md`. Branch `ai/conversation-v2` (made from `bugbash/beta-1`).
Decisions: [ROUND7-DECISIONS.md](ROUND7-DECISIONS.md). Status: [ROUND7-PROGRESS.md](ROUND7-PROGRESS.md).

The scope is AI behaviour only: prompts, routing, the context pack, question logic, research, plan generation and evals. The UI stays as it is; only component text may change.

## 1. How it works today (call sites)

A message typed on Home goes `components/add/AddFlow.tsx` `send()` → `POST /api/chat` (`app/api/chat/route.ts`). The body always has `home:true, slotFlow:true`. It can also carry `planThis / planGoal / planAnswer`, `slotTurn` or `answers`.

| Step | Where | What it does now |
|---|---|---|
| Distress | `route.ts` (`looksDistressed`) | A kind reply (988). Nothing is saved. **Kept first.** |
| Busy time | `route.ts` (`busyOnlyReply`) | A repeating busy time only gets an offer. **Kept.** |
| Router | `lib/pipeline/talk-route.ts` `routeMessage` (pure regex over `home-route.ts`) | Returns one of action / add / answer(+schedulable) / extend / grill / plan / report. **Unchanged.** Fixtures: `talk-first.json` and `requests.json`. |
| Talk | `route.ts` answer branch → `lib/chat-reply.ts` `talkReply` (`TALK_SYSTEM`, FAST) | Gives a markdown answer. When `schedulable` is set, the client shows the "Plan this into my calendar" row. |
| Plan | `route.ts` plan branch → `planRequestText` → `calendarReply(..., {preview:true, project:{forcePlan}})` → `lib/voice-handler.ts` → `lib/ai/plan-brief-call.ts` `buildPlanBrief` (SMART), then `guardSteps` (`lib/ai/plan-guard.ts`), then a single `fixSteps` | Goes straight from "Plan this" to a draft. The brief may ask one question, which comes back as `planQuestion`. |
| Grill cards | `route.ts` slotFlow branch → `lib/context/grill.ts` `grillTurn` / `goal-slots.ts` | Asks with SlotQuestionCards. Only used for non-talk routes; the talk path doesn't reach it. |
| Facts | `lib/store.ts` `addContextEntry` → `lib/student/facts.ts` `prepareFact` (`isSensitive`, vague → follow-up) | The only way a fact is saved. |
| Context pack | `lib/student/context-pack.ts` `buildStudentContext({purpose, query})` | Top 15 facts, scored as 0.5 relevance + 0.3 confidence + 0.2 recency. |
| "Since you said" | `lib/because.ts` `becauseLine` / `factFitsStep` (the K11 relevance gate) | Writes "you said …" only when the fact fits the step. |
| Models and budget | `lib/ai/models.ts` (AI_TASKS) and `lib/ai/call.ts` `callClaude` | Daily cap is $0.50. Heavy features stop when over the cap; everything else drops to FAST. |

How the client talks to the server (fixed; text only may change):

- `chat_reply` + `schedulable` + `planGoal` shows the **Plan this row**.
- `chat_reply` + `planQuestion` + `planGoal` shows "Answer in the box, or skip and plan it anyway". The next typed message comes back as `planThis + planGoal + planAnswer{question: <that reply's text>, answer}`. The skip link sends `planAnswer.answer = "No preference, use your best guess"`.
- `clarify` + `questions` + `slotFlow` shows SlotQuestionCards. The follow-up re-sends the *same words* as a new user bubble, so the bubble appears twice. That's why discovery uses chat text and not cards (D7).
- `preview` + `brief` + `grillNote` shows the PlanBrief, with grillNote above it.

## 2. The new flow (state machine, server-side and stateless)

The state comes from the request each turn: route kind, `planThis`, `planAnswer`, the transcript the client sends (the last 12 lines) and saved facts. Nothing new is stored in the database (D5).

```
TALK ──(Plan this / "plan it" / "yes" to the offer)──▶ DISCOVERY ──(enough or budget hit)──▶ READY ──(go / Plan this / just plan it)──▶ PLAN
  ▲                                                        │  skip link / "just plan it"                                     ▲
  └ a goal gets a warm answer and a gentle offer            └──────────────────────────────────────────────────────────────────┘
```

- **Talk** (default, `routed.kind === "answer"`): a warm answer in the new voice. For a goal it ends with a gentle offer to plan it, and the Plan this row shows (as today).
- **Discovery** (`planThis` or an explicit plan for a new goal, while there isn't enough yet):
  - The first turn opens warmly ("I'll ask you a few things so I can plan this around you") and asks 1–2 questions. Later turns react to the answer, then ask 1–2 more.
  - Sent as `chat_reply` + `planQuestion` + `planGoal`, so the answer comes back as `planAnswer`.
  - Order: what and logistics, then constraints, then personal fit, then why and success. It skips anything already known (facts, earlier answers or the goal text).
- **Ready**: "I think I have what I need. Here's what I'll build for you: [2–3 lines]. Anything else I should know?" Sent as `chat_reply` + `schedulable` + `planGoal`, so the Plan this row shows.
  - A typed go ("go", "yes", "plan it", "sounds good", "nope that's it") plans.
  - Typing new information saves it and gives a fresh Ready.
- **Plan**: on go, "Plan this", "just plan it" or the skip link. Also when the student asked outright (or pressed Plan this) and Tangent already had enough: the request itself is the go (D9). Unanswered must-haves become assumptions.
- **Skip**: typing "skip", "idk" or "not sure" skips that question; its slot becomes an assumption. The skip link means "just plan it" (that's what its text says).

Question budget by goal size (config `config/discovery.json`): small 0–2, medium 3–6, big 6–12. Never more than 2 per message. Sufficiency needs **all** of these:

1. Every must-have slot for the domain is filled, skipped or assumable.
2. The model's confidence is at least 0.7.
3. The size's minimum count has been asked, or there's nothing left worth asking.

It always stops at the size's maximum.

## 3. New modules

| Module | What it does | Phase |
|---|---|---|
| `lib/conversation/voice.ts` | The voice guide: rules plus 6 good and 6 bad examples. Used in the talk, discovery and plan brief prompts. | 1 |
| `lib/conversation/state.ts` | Pure functions. `discoveryFromTranscript` (Q&A after the opener, question count), `goalFromTranscript`, `isGoWord`, `isSkipWord`, `isJustPlanIt`, `isPlanOffer`/`isReadyMessage`, `nextState(...)`. Unit tested. | 1 |
| `config/discovery.json` + `lib/conversation/discovery-config.ts` | Size budgets, plus the domains (exam, creator, event, club, build, fitness, general). Each domain has match words, must-have slots and choice hints. | 1 |
| `lib/conversation/discovery.ts` | `discoveryTurn(input)`: one FAST JSON call that returns size, slots, the facts learned from the last answer, confidence, message and questions. Code then gates it: budget, ≤2 per message, no re-asks, must-haves and the opener phrase. Saves facts with `addContextEntry`. | 1 |
| `lib/conversation/domain-brief.ts` | `domainBrief(goal)`: about 300 tokens, model knowledge first. When unsure or time-sensitive it runs one web-search call (`max_uses: 2`, no personal data, topic only). Cached in process memory per topic and carried into the plan request text. Falls back to "based on the usual …". | 2 |
| `lib/ai/plan-guard.ts` (extended) | Step gate. Rejects: a false "Since you said", a clash with stated comfort or constraints, a missing skill with no learning step, no why, filler or generic steps. | 3 |
| `lib/ai/plan-brief-call.ts` (prompt + schema) | Approach (2–4 sentences plus a caveat) and the goal line. Each step gets a short action, a why, a true "Since you said", an if-then and "You'll have". Regenerates up to 2× before dropping a step with a note. Round 1 has 3–6 steps sized to capacity. | 3 |
| `lib/because.ts` `factFitsStep` (widened K11) | A fact about how they work, their comfort or their personality also fits steps of that kind (camera, practice style, social). | 1 |
| `scripts/eval-round7.ts` + `lib/pipeline/fixtures/round7/*.json` | Multi-turn runner, a Haiku simulated student and a Sonnet judge. Transcripts go to `docs/tangent/round7/transcripts/`. | 4 |

Call-site edits: in `app/api/chat/route.ts`, the plan branch and the answer branch go through `lib/conversation/turn.ts` `conversationTurn()`. Talk uses `TALK_SYSTEM` with the voice guide. `planRequestText` keeps its format.

## 4. Risks

| Risk | Mitigation |
|---|---|
| Bugbash `play()` (`tests/bugbash/journeys-ai.spec.ts`) only knows cards, preview, confirm and Plan this. A discovery question in the chat would leave it waiting. | The driver learns one new state, "a talk question", and handles it with the skip link ("plan it anyway"). The journey assertions stay the same (D8). |
| Router fixtures and talk-first. | `routeMessage` is unchanged. The state machine runs after it. |
| Quick-capture fast path and busy/deadline rules. | They run before the new code. The plan pipeline (`calendarReply`) is reused as is, so the hard rules and if-then lines stay. |
| The transcript window is 12 lines. A big goal (6–12 questions) can push the opener out of it. | `planGoal` comes back on every discovery turn. Answers are saved as facts and the "known" list is built from facts plus the transcript, so a question can't be asked again even after it falls out of the window. The count of questions asked is a floor; the budget max still applies. |
| Teen privacy. | Every discovery fact goes through `addContextEntry` → `prepareFact` → `isSensitive`. Distress is caught before routing. Searches send the topic only, never facts. |
| Cost and the $0.50/day free tier. | Discovery uses FAST (Haiku 5.5, $0.10/$0.50 per M tokens), about $0.001 per turn. The domain brief is one FAST call, plus at most 2 searches ($0.02) only when unsure; it's cached per topic. The plan brief stays SMART. Target for the big-goal flow is under 10¢. |
| Haiku 5.5 may not accept `web_search_20250305`. | On a 400, retry once on SMART with `web_search_20260209`, still capped at 2 uses. If that fails too, use the no-search fallback (D4). |
| The plan brief may ask its own question after discovery. | The discovery answers go in as "My answers to your questions:", and the brief prompt is told that discovery already happened. |

## 5. Eval plan (Phase 4)

- **Runner:** `scripts/eval-round7.ts` calls `conversationTurn()` in-process against the eval user (`TANGENT_EVAL_USER_ID`), the same way `eval-pipeline.ts` does. It stops before spending and asks "Type y", and it enforces a hard $8 cap from the `[perf] claude` cost lines.
- **Simulated student (Haiku):** gets a persona and hidden facts per case. It answers in a teen voice. A case's `skipRate` sometimes makes it skip, and `justPlanAfter: n` makes it say "just plan it" after n questions.
- **Judge (Sonnet):** scores 1–5 on 10 dimensions (warmth, relevance, choice vs open, interview feel (inverted), sufficiency timing, specificity, comfort fit, purpose, honesty, personalization).
- **Code checks:** the number of questions, banned generic steps, false "Since you said" lines (checked against facts and answers) and the swap test (the two Instagram plans must differ in their steps).
- **Fixtures:** 10 cases in `lib/pipeline/fixtures/round7/cases.json`. Case 10 seeds facts first and cleans them up after.
- **Baseline ("before"):** the same cases run through the old flow (`--baseline`: the talk reply, then Plan this, then `calendarReply` with nothing asked), judged the same way.
- **Pass bar:** an average of at least 4.2, with no dimension below 3.5 in any case. Plus the swap test, 0 banned steps, 0 false "Since you said" lines, small goals ≤2 questions and the wedding ≥6. Plus `npm run eval:pipeline`, the router fixtures and the bugbash AI specs. Up to 4 fix loops.
