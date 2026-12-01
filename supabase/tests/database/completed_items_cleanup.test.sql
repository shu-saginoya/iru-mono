begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

insert into auth.users (id)
values ('00000000-0000-0000-0000-000000000001');
insert into public.users (id)
values ('00000000-0000-0000-0000-000000000001');
insert into public.lists (id, name, created_by)
values (
  '00000000-0000-0000-0000-000000000002',
  'cleanup test',
  '00000000-0000-0000-0000-000000000001'
);
insert into public.items (id, list_id, title, is_completed, completed_at)
values
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000002', 'old', true, now() - interval '31 days'),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000002', 'boundary', true, now() - interval '30 days'),
  ('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000002', 'recent', true, now() - interval '30 days' + interval '1 second'),
  ('00000000-0000-0000-0000-000000000014', '00000000-0000-0000-0000-000000000002', 'pending', false, null);

select is(
  (select schedule from cron.job where jobname = 'delete-expired-completed-items'),
  '0 2 * * *',
  'cleanup is scheduled daily'
);

select lives_ok(
  (select command from cron.job where jobname = 'delete-expired-completed-items'),
  'scheduled cleanup command runs'
);

select is((select count(*) from public.items where id = '00000000-0000-0000-0000-000000000011'), 0::bigint, 'old completed item is deleted');
select is((select count(*) from public.items where id = '00000000-0000-0000-0000-000000000012'), 0::bigint, 'item completed exactly 30 days ago is deleted');
select is((select count(*) from public.items where id = '00000000-0000-0000-0000-000000000013'), 1::bigint, 'recent completed item is retained');
select is((select count(*) from public.items where id = '00000000-0000-0000-0000-000000000014'), 1::bigint, 'pending item is retained');

select * from finish();
rollback;
