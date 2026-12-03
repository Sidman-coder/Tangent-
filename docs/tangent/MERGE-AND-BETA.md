# Merge and beta: the 10-minute checklist

**Read `ROUND7B-REPORT.md` first.** Its verdict is DON'T SHIP by the spec's rule: the judge score is under the minimum. Use this list if you decide to merge anyway.

Do these in order. Nothing here has been done yet.

## 1. Push (1 min)

In the project folder:

```
git push -u origin ai/conversation-v2
```

## 2. Merge on GitHub (2 min)

1. Open the repo on GitHub and click **Compare & pull request** (base: `main`).
2. Wait for **"no conflicts"** and the green **Vercel ✓**.
3. Click **Merge**. Vercel then builds the live site.

This branch is ahead of GitHub's `main` and not behind it. A trial merge had no conflicts.
Your local `main` is old. Ignore it. Use GitHub's.

## 3. Migrations (2 min)

Round 7 and 7b added **none**. Two from the bug bash are new since the last merge. Run them if you haven't: Supabase → SQL editor, in this order. Both are safe to run twice, and the app works before and after.

**First: `supabase/migrations/20261128000000_task_external_unique.sql`**

Before (a small number or 0 is fine; these extra copies get removed):

```sql
select count(*) - count(distinct (user_id, external_id, date)) as extra_copies
from tasks where external_id is not null;
```

After (expect 1 row, then 0):

```sql
select indexname from pg_indexes where indexname = 'tasks_user_external_date_uidx';
select count(*) - count(distinct (user_id, external_id, date)) from tasks where external_id is not null;
```

**Second: `supabase/migrations/20261128010000_task_all_day.sql`**

After (expect 1 row, then 0):

```sql
select column_name from information_schema.columns where table_name = 'tasks' and column_name = 'all_day';
select count(*) from tasks where notes ~ '^All day( |$)' and time = '09:00' and not all_day;
```

## 4. Vercel settings (1 min)

Vercel → the project → Settings → Environment Variables → **Production**. This branch adds no new ones.

Must be there:

- `TANGENT_PIPELINE_V2` (must be `true` or `1`)
- `ANTHROPIC_API_KEY`
- `DEEPGRAM_API_KEY`
- `ALLOWED_EMAILS`
- `OWNER_EMAIL` (decides who can open the waitlist page)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`
- `CRON_SECRET`, `CANVAS_FEED_KEY`, `CANVAS_ALLOWED_HOSTS`

Optional: `AI_DAILY_BUDGET_USD` (default 0.50 per student per day), `AI_MODEL_FAST`, `AI_MODEL_SMART`, `AI_PLAN_DETAIL_TIER`.

`NEXT_PUBLIC_BASE_URL`: the code no longer reads it. Leaving it is fine.

Must **not** be there: `TANGENT_FAKE_NOW`, `TANGENT_PERF` (testing only).

## 5. Anthropic spending limit (1 min)

Anthropic Console → Settings → Limits. Check there is room this month.

What one student costs (measured):

| What | Cost |
|---|---|
| One full talk + plan, on the real Home screen | $0.04 to $0.07 |
| The same in the scoring runs | $0.03 to $0.05 on average |
| One small talk message | under $0.001 |
| The most one student can use in a day | about $0.50, then heavy AI stops until midnight UTC |

**Estimate per active student per day: about $0.05 to $0.15** (one or two plans). That is a guess about how much they'll use, times the measured costs.

| Testers | Likely per month | Worst case per month |
|---|---|---|
| 10 | $15 to $45 | $150 |
| 25 | $38 to $113 | $375 |

Set the monthly limit above the likely number. I can't see your limit, so check how much room is left.

## 6. Smoke test on the live site (5 min)

1. Sign in with Google.
2. Type **I have a Calculus BC test**. Tangent should talk back, with a **Plan this into my calendar** button. Press it: Tangent should ask questions. There should be **no** new to-do for today.
3. Type **dentist Fri 3pm**. It should be saved at once. Delete it after.
4. Open Calendar. It should load.
5. Turn on dark mode. Text should be easy to read.

## 7. Letting testers in

**Way A: the waitlist (no redeploy).**

1. Ask the tester to sign in with Google once. They land on the waitlist.
2. Sign in with the `OWNER_EMAIL` account and go to `/settings/waitlist`. There is no link to it; type the address.
3. Under **Waiting**, click **Approve** next to their email. They get a sign-in email.

Anyone else who opens that page sees "not found".

**Way B: Vercel.** Add their email to `ALLOWED_EMAILS` (Production), then **redeploy**. It does nothing until you redeploy.

**Reporting a problem:** Settings → Help and privacy → **Report a problem**. It opens an email that is already filled in.

## 8. If something breaks

Vercel → Deployments → the previous **Production** build → **⋯** → **Instant Rollback**. The two migrations can stay.
