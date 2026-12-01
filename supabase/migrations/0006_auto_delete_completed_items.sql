create extension if not exists pg_cron with schema pg_catalog;

create index items_completed_at_idx on public.items(completed_at)
  where is_completed = true;

select cron.schedule(
  'delete-expired-completed-items',
  '0 2 * * *',
  $$
    delete from public.items
    where is_completed = true
      and completed_at <= now() - interval '30 days'
  $$
);
