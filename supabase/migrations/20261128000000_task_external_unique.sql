-- Bug bash K3: one task per Canvas event per day.
--
-- Overlapping Canvas syncs (two tabs, a page load and the Sync button, two
-- server instances) could each add the same event; the 2026-11-28 playtest
-- found 21 such groups, one assignment six times. The app now runs one sync per
-- student at a time and removes extra copies at the start of every sync
-- (lib/canvas-repair.ts duplicateCanvasIds). This index is the backstop across
-- server instances: a second insert fails and lib/store.ts addTask hands back
-- the existing row instead.
--
-- Safe to run twice. The app works the same before it runs (the sync's own
-- clean-up catches any copy that slips through).

-- 1. Remove extra copies already saved, keeping one per (user, event, day): a
--    done copy if there is one, otherwise the oldest. Only rows with an
--    external_id (feed imports) are touched; the index can't be built while
--    copies remain.
with ranked as (
  select id,
         row_number() over (
           partition by user_id, external_id, date
           order by completed desc, created_at asc, id asc
         ) as n
  from public.tasks
  where external_id is not null
)
delete from public.tasks t
using ranked r
where t.id = r.id and r.n > 1;

-- 2. The backstop.
create unique index if not exists tasks_user_external_date_uidx
  on public.tasks (user_id, external_id, date)
  where external_id is not null;
