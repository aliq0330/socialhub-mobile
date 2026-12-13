-- App gate: a remote switchboard the app reads at start-up, so a broken release can be stopped or an old one retired WITHOUT a store update.
--
--   * min_version.<platform>  : the app refuses to run below this version and shows an "update required" screen.
--   * maintenance             : the app shows a "back soon" screen to everyone.
--   * disabled_features       : module ids (e.g. "games") the app turns off (kill switch per feature module).
--   * store_url.<platform>    : where the "update" button goes (null until the apps are in the stores).
--
-- Additive and idempotent: one table + one function. The app FAILS OPEN: if this function does not exist yet (app deployed
-- before its migration), is slow or errors, the app runs normally (RULES.md D.3). Nothing here touches user data.
--
-- How to change it (SQL editor or the documented API path; never from the app):
--   update public.app_config set value = jsonb_set(value, '{maintenance}', 'true'), updated_at = now() where key = 'app_gate';

create table if not exists public.app_config (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  value      jsonb not null check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);

comment on table public.app_config is
  'Remote configuration read by the app through public.app_gate(). No client access to the table itself; edit it with SQL only.';

alter table public.app_config enable row level security;
-- No policy on purpose: the table is private. Supabase hands new tables default privileges to anon/authenticated; remove them.
revoke all on public.app_config from anon, authenticated;

insert into public.app_config (key, value)
values (
  'app_gate',
  '{"version":1,"maintenance":false,"min_version":{"ios":"0.0.0","android":"0.0.0","web":"0.0.0"},"disabled_features":[],"store_url":{"ios":null,"android":null}}'::jsonb
)
on conflict (key) do nothing;

-- Readable before sign-in (the gate must work on the welcome screen), so anon may call it. It returns only the one public row.
create or replace function public.app_gate()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.value from public.app_config c where c.key = 'app_gate'), '{}'::jsonb);
$$;

revoke all on function public.app_gate() from public;
grant execute on function public.app_gate() to anon, authenticated;
