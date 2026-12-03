-- Bug bash K10: all-day events. An imported all-day event used to be stored as
-- 09:00 with an "All day" note, and showed as 9:00 AM wherever the note wasn't
-- read. all_day marks it; the time stays the 09:00 placeholder, and a student
-- who gives it a real time sees that time.
-- The app works before this runs (lib/store.ts treats all_day as an optional
-- column and lib/dates.ts isAllDayTask falls back to the note). Safe to run twice.

alter table public.tasks
  add column if not exists all_day boolean not null default false;

-- Rows imported before the column existed: still on the placeholder time.
update public.tasks
  set all_day = true
  where all_day = false
    and time = '09:00'
    and notes ~ '^All day( |$)';

-- Check after running:
--   select column_name, data_type, column_default from information_schema.columns
--     where table_name = 'tasks' and column_name = 'all_day';
--   select count(*) from public.tasks where notes ~ '^All day( |$)' and time = '09:00' and not all_day;  -- expect 0
