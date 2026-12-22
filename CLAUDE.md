@AGENTS.md

# Claude Code

- Build what the round's spec or the request asks. List anything beyond it under **EXTRA** in the report.
- Settle reversible choices yourself and record them in the round's decisions file. Ask when the answer would change scope, touch student data, or be hard to undo.
- Back every "verified" with a test name, screenshot path or command output. Label signed-out `/dev/app/*` checks as signed-out.
- Leave `.env*` files and secrets alone. Commit when the user or the round's spec says to; pushing is always the user's call.
- Follow `docs/design/TANGENT-STYLE.md` for every UI change.
- On a multi-session round, keep its progress file current so a fresh session can continue. The latest round is the highest-numbered `docs/tangent/ROUND*-PROGRESS.md`.
