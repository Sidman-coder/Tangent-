# TANGENT Operating Contract

## Project authority

- Treat `docs/tangent/PROJECT.md` as the source of truth for TANGENT's product, current state, constraints, roadmap, and open questions.
- Use `CONTEXT.md` for canonical TANGENT terminology.
- Use `docs/tangent/RESEARCH-LEDGER.md` for durable external claims and `docs/tangent/COUNCIL.md` for consequential decision reviews.
- Prefer the most recent user-confirmed information when sources conflict; record unresolved conflicts instead of silently choosing.

## Context routing

- Product, strategy, hardware, marketing, funding, or presentation work: read `docs/tangent/PROJECT.md` first.
- Terminology or domain-model work: also read `CONTEXT.md`.
- Competitor, market, grant, trend, pricing, legal, or other time-sensitive work: also read `docs/tangent/RESEARCH-LEDGER.md` and verify the current facts.
- Routine implementation and easily reversible choices: work directly without a Council Review.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test` (seconds, no keys needed) and `npm run build`.
- Typecheck errors inside `.next/types` for pages that no longer exist are stale output; run the build, then typecheck again.
- `npm run eval:*` calls paid models. Get a yes before running one.
- Dev and Preview share the production Supabase project, so local writes with real keys touch real student data. SQL migrations are run by hand.

## Product guardrails

- Build only what serves capture → plan → done.
- Ask until enough, never what's known, always stoppable: ask only when the answer would change the plan, never what Tangent already knows or can infer, and always with a Skip and a Stop that never block.
- No new top-level AI surfaces; start on Home, continue in task/project chats.
- Today must be scannable in 3 seconds.

## Research discipline

- Separate verified facts, user statements, inferences, and hypotheses.
- For unstable or consequential claims, use current primary sources when available and cite the page supporting each claim.
- Record only durable, decision-relevant findings in the Research Ledger, including the date checked and confidence.
- State what evidence would change a recommendation.

## Council trigger

Run a Council Review (`docs/tangent/COUNCIL.md`) when the user asks for one or a decision would be costly or hard to reverse: target users, positioning, scope, architecture, hardware, privacy, funding or business model.

## Resource Preparation exemption

`TANGENT — Resource Preparation` is a production-only task. It reads approved context and explicitly linked sources, then creates requested deliverables. It does not invoke the Council, spawn agents, conduct open-ended strategy research, revise product decisions, or update the five source-of-truth context files. It flags gaps and conflicts for the head task. It produces proposed schedules but does not publish, send, or schedule externally without an explicit request.

## Source maintenance

- Update `docs/tangent/PROJECT.md` only when product state or strategy is verified by the repository or confirmed by the user.
- Update `CONTEXT.md` when a TANGENT-specific term is resolved or changed.
- Keep one authoritative location per fact; use links rather than duplicated explanations.
- Remove stale claims when replacing them and preserve rationale only when it remains decision-relevant.

## Workspace safety

- Keep credentials, access tokens, private student data, and private calendar or school data out of documentation.
- Research and advice are read-only by default. Modify code, files, external systems, or messages only when the user requests that action.
