# Merge checklist: Round 8

**Verdict: DON'T MERGE** (held-out 4.092, needed above 4.125; one false "you said" line). See `ROUND8-REPORT.md`. Use this list only if you decide to merge anyway.

Nothing here has been done. Nothing is pushed.

## 1. Push

```
git push -u origin ai/quality-v3
```

## 2. Pull request

1. Open the repo on GitHub. Click **Compare & pull request**, base `main`.
2. Wait for **"no conflicts"** and the green **Vercel ✓**.
3. Click **Merge**.

## 3. Migrations

**None.** No SQL file changed.

## 4. Vercel environment variables

**None new.** `TANGENT_PIPELINE_V2` must still be `true` or `1`, as before.

## 5. Smoke test on the live site (5 minutes)

1. Sign in. Home opens with no error.
2. Type "dentist Fri 3pm". One task appears on Friday at 3 PM. Delete it.
3. Type "Help me study for my biology final. I'm only free weekdays after 4". The reply must not suggest weekends.
4. Press **Plan this into my calendar** and answer its questions. All steps are Monday to Friday, at 4 PM or later. Press **Discard**.
5. Type "delete all my tasks". A card asks first. Press **Cancel**. Your tasks are still there.
6. Open Calendar and Today. Both load.

## 6. Rollback

1. **Fastest:** Vercel → the project → **Deployments** → the last good one → **⋯** → **Instant Rollback**.
2. **Then, in the code:** GitHub → the merged pull request → **Revert** → merge that.
3. No data to undo: this branch changes no tables.
