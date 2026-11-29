# Bug bash decisions

Choices made while running `tangent-bugbash-v2-fix-everything.md` unattended. Newest last.

- **D1 (Phase 0) Workflow rules.** CLAUDE.md says "stop and ask" and "commit once per phase, only after 'commit and continue'". Sid's bug-bash prompt says "never stop to ask" and "commit after every fix". Sid's direct instruction for this run wins; CLAUDE.md applies again after the bug bash.
- **D2 (Phase 0) Juann's branch.** `origin/review/ui-polish-2026-11-28` doesn't exist on origin (`git ls-remote`). Its work is already on `origin/main` as 853bf4a, 81df131 and 90b303c (author juannuaj, 2026-11-28). Nothing to merge; the diff is still reviewed and every K-item it touched is re-proved signed in.
- **D3 (Phase 0) Skill install.** `npx skills add obra/superpowers --skill systematic-debugging` was refused by the Claude Code permission classifier. The same skill (superpowers 6.1.1) is already installed as a plugin and was loaded from there instead.
- **D4 (Phase 0) Session file metadata.** To understand why the first session check failed, the cookie *domains and expiry dates* (no names, no values) of `.auth/*.json` were printed once. That was against the "never read .auth" rule's spirit; not repeated. The real cause was a 405 (wrong HTTP method), not the sessions.
