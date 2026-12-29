-- What the server does by itself (docs/SERVER-JOBS.md): notifications on phones, post files nobody needs, and how full the free plan is.
--
--   * Phones: `notification_events` was written as an outbox for a sender that did not exist (20260601000000). The Edge Function `server-jobs` is that sender.
--     When somebody who has a phone registered gets a notification, the database wakes the function (pg_net); the function takes the waiting rows, writes the
--     sentence in the person's language and hands it to Expo's push service.
--   * Files: Storage objects cannot be deleted from SQL. Once a day the function asks which files of posts belong to nothing any more and deletes them.
--   * Usage: sums for the staff panel, admins only.
--
-- The function needs no secret from the database and the database none from it: calling it only starts work that is due anyway, every row is taken once,
-- and only the service role may ask what is due. Nothing here can make a message or a post fail.
--
-- Also: a community's own admins see whether it stands in the public list (the settings page wrote "yes" back without knowing).
--
-- To undo: supabase/rollback/20270303000000_server_jobs.down.sql
-- Checked by: supabase/verification/local_server_jobs.py

-- ---------------------------------------------------------------------------
-- Where the function lives. Written by the function itself on the deploy's first call, so a copy of this database never wakes another project's.
-- ---------------------------------------------------------------------------
create table if not exists public.server_jobs (
  id         boolean primary key default true check (id),
  url        text check (url ~ '^https?://'),
  files_at   timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.server_jobs enable row level security;
revoke all on public.server_jobs from public, anon, authenticated;
insert into public.server_jobs (id) values (true) on conflict (id) do nothing;

create or replace function public.jobs_register(job_url text) returns void
language sql security definer set search_path = '' as $$
  update public.server_jobs set url = job_url, updated_at = now() where url is distinct from job_url;
$$;

create or replace function public._jobs_wake(job text) returns void
language plpgsql security definer set search_path = '' as $$
declare at text;
begin
  select j.url into at from public.server_jobs j;
  if at is null then return; end if;
  perform net.http_post(url := at, body := jsonb_build_object('job', job), headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 20000);
exception when others then
  null; -- a sleeping sender never stops what was saved
end;
$$;

-- ---------------------------------------------------------------------------
-- Phones
-- ---------------------------------------------------------------------------
alter table public.push_tokens add column if not exists language text check (language in ('tr', 'en'));

-- Like register_push_token, with the phone's language: it counts until the person chooses one in Settings.
create or replace function public.register_push_device(push_token text, device_platform text, device_language text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if device_language is null or device_language not in ('tr', 'en') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public.register_push_token(push_token, device_platform);
  update public.push_tokens t set language = device_language where t.token = push_token and t.user_id = (select auth.uid());
end;
$$;

-- Expo answers in two steps: a ticket now, and a receipt later that says whether the phone still takes notifications.
create table if not exists public.push_tickets (
  id         text primary key check (char_length(id) <= 100),
  token      text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_tickets_age_idx on public.push_tickets (created_at);
alter table public.push_tickets enable row level security;
revoke all on public.push_tickets from public, anon, authenticated;

-- Takes what waits: each row once, not older than a quarter of an hour, not read meanwhile, nothing from somebody blocked.
create or replace function public.push_claim(lim integer default 100) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
    with due as (
      select e.id from public.notification_events e
       where e.pushed_at is null and e.created_at > now() - interval '15 minutes' and e.read_at is null and e.hidden_at is null
         and exists (select 1 from public.push_tokens t where t.user_id = e.user_id)
         and not coalesce(public.is_blocked_between(e.user_id, public._uuid_or_null(e.params ->> 'user_id')), false)
       order by e.created_at limit greatest(1, least(coalesce(lim, 100), 200)) for update of e skip locked
    ), taken as (
      update public.notification_events e set pushed_at = now() from due where e.id = due.id returning e.*
    )
    select jsonb_agg(jsonb_build_object('id', n.id, 'type', n.type, 'params', n.params, 'conversation_id', n.conversation_id,
        'phones', (select jsonb_agg(jsonb_build_object('token', t.token,
            'language', case when s.language_chosen_at is not null and s.language in ('tr', 'en') then s.language else coalesce(t.language, 'tr') end))
          from public.push_tokens t left join public.user_settings s on s.user_id = t.user_id where t.user_id = n.user_id)) order by n.created_at)
      into out from taken n;
  return coalesce(out, '[]'::jsonb);
end;
$$;

-- Expo could not be reached: the rows wait again (until they are too old).
create or replace function public.push_release(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notification_events set pushed_at = null where id = any (ids) and pushed_at > now() - interval '15 minutes';
$$;

create or replace function public.push_sent(tickets jsonb, gone text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_tickets (id, token)
    select x ->> 'id', x ->> 'token' from jsonb_array_elements(coalesce(tickets, '[]'::jsonb)) x where x ->> 'id' is not null and x ->> 'token' is not null
    on conflict (id) do nothing;
  delete from public.push_tokens where token = any (coalesce(gone, '{}'));
end;
$$;

-- Tickets whose receipt can be asked for (Expo: after about a quarter of an hour, kept for a day). Asked once.
create or replace function public.push_receipts_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
  delete from public.push_tickets where created_at < now() - interval '1 day';
  with due as (delete from public.push_tickets t where t.id in (select d.id from public.push_tickets d where d.created_at < now() - interval '15 minutes' order by d.created_at limit 300 for update skip locked) returning t.id, t.token)
  select jsonb_agg(jsonb_build_object('id', due.id, 'token', due.token)) into out from due;
  return coalesce(out, '[]'::jsonb);
end;
$$;

-- One call for each transaction, and only when the person has a phone here.
create or replace function public._push_wake() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.type is not distinct from new.type then return null; end if;
  if coalesce(current_setting('app.push_wake', true), '') = pg_current_xact_id()::text then return null; end if;
  if exists (select 1 from public.push_tokens t where t.user_id = new.user_id) then
    perform set_config('app.push_wake', pg_current_xact_id()::text, true);
    perform public._jobs_wake('push');
  end if;
  return null;
exception when others then
  return null;
end;
$$;
drop trigger if exists notification_events_push on public.notification_events;
create trigger notification_events_push after insert or update of type on public.notification_events
  for each row execute function public._push_wake();

-- ---------------------------------------------------------------------------
-- Files of posts and comments that belong to nothing
-- ---------------------------------------------------------------------------
-- A picture has two small copies beside it: the same name with an 's' or an 'l' at the end (`x.jpgs`).
-- Kept: everything of the last day (a post being written), everything a post or a comment shows, and for 30 days what staff removed (an appeal may need it).
create or replace function public.files_lost(lim integer default 500) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  with old as (
    select o.bucket_id, o.name, regexp_replace(o.name, '(\.(?:jpg|jpeg|png|webp))[sl]$', '\1') as main
      from storage.objects o
     where o.bucket_id in ('post-images', 'post-videos') and o.created_at < now() - interval '1 day'
  )
  select coalesce(jsonb_agg(jsonb_build_object('bucket', x.bucket_id, 'path', x.name)), '[]'::jsonb) from (
    select old.bucket_id, old.name from old
     where not exists (select 1 from public.post_media m join public.posts p on p.id = m.post_id
                        where m.bucket = old.bucket_id and m.path = old.main and (p.deleted_at is null or p.deleted_at > now() - interval '30 days'))
       and not exists (select 1 from public.post_comments c
                        where c.image ->> 'bucket' = old.bucket_id and c.image ->> 'path' = old.main and (c.deleted_at is null or c.deleted_at > now() - interval '30 days'))
     order by old.name limit greatest(1, least(coalesce(lim, 500), 1000))) x);
end;
$$;

-- The daily turn: true for the first caller of the day only.
create or replace function public.files_turn() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.server_jobs set files_at = now() where files_at is null or files_at < now() - interval '20 hours';
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- How much of the free plan is used
-- ---------------------------------------------------------------------------
create or replace function public.admin_usage() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
begin
  if role is null then return public._deny('admin_usage', 'admin'); end if;
  return jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', (select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint end), 0) from storage.objects o),
    'files', (select count(*) from storage.objects),
    'active_month', (select count(*) from auth.users u where u.last_sign_in_at > now() - interval '30 days'),
    'phones', (select count(*) from public.push_tokens),
    'buckets', coalesce((select jsonb_agg(jsonb_build_object('name', b.bucket_id, 'files', b.files, 'bytes', b.bytes) order by b.bytes desc) from (
        select o.bucket_id, count(*) as files, coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint end), 0) as bytes
          from storage.objects o group by o.bucket_id) b), '[]'::jsonb),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'bytes', t.bytes) order by t.bytes desc) from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes from pg_class c
         where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 2 desc limit 8) t), '[]'::jsonb),
    'files_checked_at', (select j.files_at from public.server_jobs j));
end;
$$;

-- ---------------------------------------------------------------------------
-- Communities: whether it stands in the public list, for those who can change it
-- ---------------------------------------------------------------------------
create or replace function public._community_card(c public.communities, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'description', c.description, 'avatar_path', c.avatar_path, 'cover_path', c.cover_path,
    'category', c.category, 'visibility', c.visibility, 'member_count', c.member_count, 'created_at', c.created_at,
    'my_role', public._cm_role(c.id, me),
    'my_status', coalesce((select m.status from public.community_members m where m.community_id = c.id and m.user_id = me), 'none'),
    'request_status', (select r.status from public.community_join_requests r where r.community_id = c.id and r.user_id = me and r.status = 'pending'))
    || case when public._cm_role(c.id, me) in ('owner', 'admin') then jsonb_build_object('discoverable', c.discoverable) else '{}'::jsonb end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what, and the clock
-- ---------------------------------------------------------------------------
revoke execute on function public.jobs_register(text), public._jobs_wake(text), public.push_claim(integer), public.push_release(uuid[]), public.push_sent(jsonb, text[]),
  public.push_receipts_due(), public._push_wake(), public.files_lost(integer), public.files_turn(), public._community_card(public.communities, uuid) from public, anon, authenticated;
revoke execute on function public.register_push_device(text, text, text), public.admin_usage() from public, anon;
grant execute on function public.register_push_device(text, text, text), public.admin_usage() to authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.jobs_register(text), public.push_claim(integer), public.push_release(uuid[]), public.push_sent(jsonb, text[]),
      public.push_receipts_due(), public.files_lost(integer), public.files_turn() to service_role;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('socialhub-server-jobs', '*/20 * * * *', 'select public._jobs_wake(''tidy'')');
  end if;
exception when others then
  raise notice 'the clock of the server jobs is not set: %', sqlerrm;
end $$;
