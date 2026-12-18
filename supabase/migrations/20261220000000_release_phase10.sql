-- Phase 10: performance, analytics and release (docs/PERFORMANCE_REPORT.md, docs/ANALYTICS_SPECIFICATION.md,
-- docs/SECURITY_HARDENING.md, docs/PRODUCTION_DEPLOYMENT.md).
--
--   * account_deletions      - server-side account deletion. The app asks the `account-delete` Edge Function; the function (service
--                              role, on Supabase only) calls account_delete_begin, removes the person's files, deletes the auth user
--                              (every table cascades or anonymises, Phase 9 history included) and calls account_delete_finish.
--   * analytics_schema       - the ONLY events and properties the server accepts (data, editable with SQL).
--   * analytics_events       - privacy-conscious product analytics: a random install id, never the account id, never free text.
--   * client_error_reports   - crash and error reports from the app's error seam, scrubbed on the device and again here.
--   * indexes on foreign keys that account deletion and the Phase 5-9 lookups walk.
-- Clients get no table privileges. Additive and idempotent: safe to run twice. Apply AFTER 20261219000000_trust_safety_phase9.sql.
-- Rollback: supabase/rollback/20261220000000_release_phase10.down.sql.

-- ---------------------------------------------------------------------------
-- Limits (the Phase 5 limiter's table)
-- ---------------------------------------------------------------------------
insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('analytics_batch', 120, 3600, 'analytics batches per user per hour (the app sends at most one every 30 s)'),
  ('client_error',     60, 3600, 'error-report batches per signed-in user per hour')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Foreign-key indexes. Each one is walked by `on delete cascade / set null` when an account (or a message, room, report) is deleted;
-- without it every deletion scans the whole table. Partial where the column is mostly null.
-- ---------------------------------------------------------------------------
create index if not exists channel_members_user_idx            on public.channel_members (user_id);
create index if not exists community_join_requests_user_idx    on public.community_join_requests (user_id);
create index if not exists community_user_invites_user_idx     on public.community_user_invites (user_id);
create index if not exists communities_owner_idx               on public.communities (owner_id) where owner_id is not null;
create index if not exists conversations_created_by_idx        on public.conversations (created_by) where created_by is not null;
create index if not exists game_invitations_sender_idx         on public.game_invitations (sender_id);
create index if not exists message_mentions_user_idx           on public.message_mentions (user_id);
create index if not exists message_reactions_user_idx          on public.message_reactions (user_id);
create index if not exists messages_reply_to_idx               on public.messages (reply_to_id) where reply_to_id is not null;
create index if not exists messages_deleted_by_idx             on public.messages (deleted_by) where deleted_by is not null;
create index if not exists messages_pinned_by_idx              on public.messages (pinned_by) where pinned_by is not null;
create index if not exists notification_events_message_idx     on public.notification_events (message_id) where message_id is not null;
create index if not exists notification_events_conversation_idx on public.notification_events (conversation_id) where conversation_id is not null;
create index if not exists chat_reports_message_idx            on public.chat_reports (message_id);
create index if not exists racing_lobby_cars_user_idx          on public.racing_lobby_cars (user_id);
create index if not exists room_bans_user_idx                  on public.room_bans (user_id);
create index if not exists room_invites_user_idx               on public.room_invites (user_id);
create index if not exists room_messages_user_idx              on public.room_messages (user_id);
create index if not exists room_moderators_user_idx            on public.room_moderators (user_id);
create index if not exists season_results_user_idx             on public.season_results (user_id);
create index if not exists world_events_owner_idx              on public.world_events (owner_id);
create index if not exists game_results_room_idx               on public.game_results (room_id);
create index if not exists moderation_appeals_user_idx         on public.moderation_appeals (user_id);
create index if not exists moderation_actions_actor_idx        on public.moderation_actions (actor_id) where actor_id is not null;
create index if not exists moderation_actions_report_idx       on public.moderation_actions (report_id) where report_id is not null;
create index if not exists user_restrictions_report_idx        on public.user_restrictions (report_id) where report_id is not null;

-- ---------------------------------------------------------------------------
-- Account deletion
-- ---------------------------------------------------------------------------
create table if not exists public.account_deletions (
  id              uuid primary key default gen_random_uuid(),
  -- No foreign key on purpose: this row is the proof that a deletion ran, so it must outlive the account.
  user_id         uuid not null,
  status          text not null default 'processing' check (status in ('processing', 'completed', 'failed')),
  requested_at    timestamptz not null default now(),
  completed_at    timestamptz,
  objects_removed integer not null default 0 check (objects_removed >= 0),
  error           text check (error is null or char_length(error) <= 200)
);
create index if not exists account_deletions_user_idx on public.account_deletions (user_id, requested_at desc);
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from public, anon, authenticated;

-- Step 1 (service role, from the Edge Function after it checked the caller's session): confirm, hand over what others still use,
-- blank the person's messages, and list the files the function must remove from Storage.
create or replace function public.account_delete_begin(p_user uuid, p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uname text;
  req uuid;
  g record;
  heir uuid;
begin
  if p_user is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select p.username into uname from public.profiles p where p.id = p_user;
  -- The person types their username: a tap alone must never delete an account.
  if uname is null or lower(btrim(coalesce(p_confirm, ''))) <> lower(uname) then
    raise exception 'confirm_mismatch' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('account_delete:' || p_user::text, 0));
  if (select count(*) from public.account_deletions d where d.user_id = p_user and d.requested_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.account_deletions (user_id) values (p_user) returning id into req;

  -- Groups the person owns: the longest-standing admin, else moderator, else member becomes owner; a group with nobody else closes.
  for g in select m.conversation_id from public.conversation_members m join public.conversations c on c.id = m.conversation_id
           where m.user_id = p_user and m.role = 'owner' and m.left_at is null and c.type = 'group' loop
    select m.user_id into heir from public.conversation_members m
      where m.conversation_id = g.conversation_id and m.user_id <> p_user and m.left_at is null
      order by case m.role when 'admin' then 0 when 'moderator' then 1 else 2 end, m.joined_at limit 1;
    if heir is null then
      update public.conversations set closed_at = now(), updated_at = now() where id = g.conversation_id and closed_at is null;
    else
      update public.conversation_members set role = 'owner' where conversation_id = g.conversation_id and user_id = heir;
    end if;
  end loop;

  -- Communities the person owns: same order; a community with nobody else is closed.
  for g in select c.id from public.communities c where c.owner_id = p_user loop
    select m.user_id into heir from public.community_members m
      where m.community_id = g.id and m.user_id <> p_user and m.status = 'active'
      order by case m.role when 'admin' then 0 when 'moderator' then 1 else 2 end, m.joined_at limit 1;
    if heir is null then
      update public.communities set closed_at = coalesce(closed_at, now()), updated_at = now() where id = g.id;
    else
      update public.community_members set role = 'owner' where community_id = g.id and user_id = heir;
      update public.communities set owner_id = heir, updated_at = now() where id = g.id;
    end if;
  end loop;

  -- Rooms the person hosts close (their events are deleted with the account).
  update public.room_participants set left_at = now(), left_reason = 'room_closed'
   where left_at is null and room_id in (select r.id from public.virtual_rooms r where r.host_id = p_user and r.status <> 'closed');
  update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where host_id = p_user and status <> 'closed';

  -- The person's messages are removed for everyone (the rows stay so threads and replies keep their order).
  update public.messages set deleted_at = now(), content = null, metadata = '{}'::jsonb, edited_at = null
   where sender_id = p_user and type <> 'system' and deleted_at is null;

  return jsonb_build_object(
    'request_id', req,
    'objects', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name) order by o.bucket_id, o.name)
        from storage.objects o
       where (o.bucket_id in ('avatars', 'profile-covers') and (storage.foldername(o.name))[1] = p_user::text)
          or (o.bucket_id in ('chat-images', 'chat-videos', 'chat-audio', 'chat-files') and (storage.foldername(o.name))[2] = p_user::text)),
      '[]'::jsonb));
end;
$$;

-- Step 3 (service role): record the outcome. "completed" is accepted only when the auth user is really gone.
create or replace function public.account_delete_finish(p_request uuid, p_ok boolean, p_objects integer, p_error text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.account_deletions;
begin
  select * into d from public.account_deletions where id = p_request for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if d.status <> 'processing' then return jsonb_build_object('status', d.status); end if;
  if coalesce(p_ok, false) and exists (select 1 from auth.users u where u.id = d.user_id) then
    p_ok := false;
    p_error := 'auth_user_still_present';
  end if;
  update public.account_deletions
     set status = case when coalesce(p_ok, false) then 'completed' else 'failed' end,
         completed_at = now(),
         objects_removed = greatest(0, coalesce(p_objects, 0)),
         error = case when coalesce(p_ok, false) then null else left(coalesce(p_error, 'unknown'), 200) end
   where id = p_request;
  return jsonb_build_object('status', case when coalesce(p_ok, false) then 'completed' else 'failed' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Analytics
-- ---------------------------------------------------------------------------
create table if not exists public.analytics_schema (
  name  text primary key check (name ~ '^[a-z][a-z0-9_]{2,47}$'),
  props text[] not null default '{}',
  note  text
);
alter table public.analytics_schema enable row level security;
revoke all on public.analytics_schema from public, anon, authenticated;

-- Keep in step with src/core/analytics/schema.ts (a test compares them).
insert into public.analytics_schema (name, props, note) values
  ('app_open',            array['cold'],                        'the app came to the foreground'),
  ('screen_view',         array['screen'],                      'a route was shown (route pattern, never ids)'),
  ('sign_in',             array['method'],                      'signed in'),
  ('sign_up',             array['method'],                      'account created'),
  ('room_join',           array['venue', 'outcome'],            'joined a 3D room'),
  ('room_leave',          array['venue', 'duration_s'],         'left a 3D room'),
  ('message_send',        array['kind', 'media'],               'sent a chat message (kind of conversation, never the text)'),
  ('friend_request',      array['outcome'],                     'sent a friend request'),
  ('event_rsvp',          array['status'],                      'answered an event'),
  ('game_start',          array['game'],                        'a game started'),
  ('game_finish',         array['game', 'outcome', 'duration_s'], 'a game ended'),
  ('store_purchase',      array['scope', 'currency'],           'bought a store item'),
  ('report_submit',       array['target', 'reason'],            'sent a report'),
  ('quality_change',      array['from', 'to', 'auto'],          '3D quality profile changed'),
  ('offline',             array['duration_s'],                  'the app was offline and came back'),
  ('perf_sample',         array['area', 'fps', 'ms'],           'sampled frame rate / timing of a screen'),
  ('account_delete',      array['outcome'],                     'account deletion requested from the app')
on conflict (name) do update set props = excluded.props, note = excluded.note;

create table if not exists public.analytics_events (
  id          bigint generated always as identity primary key,
  -- A random id made by the app at install time. Never the account id; reset when the person opts out.
  install_id  uuid not null,
  name        text not null references public.analytics_schema (name) on delete cascade,
  props       jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 1000),
  platform    text not null check (platform in ('ios', 'android', 'web')),
  app_version text not null check (char_length(app_version) between 1 and 20),
  env         text not null check (env in ('development', 'staging', 'production')),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index if not exists analytics_events_name_time_idx on public.analytics_events (name, occurred_at desc);
create index if not exists analytics_events_received_idx on public.analytics_events (received_at);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public, anon, authenticated;

-- A property value is kept only if it is a number, a boolean, or a short token (an enum value or a route pattern); free text is dropped.
create or replace function public._analytics_value_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case jsonb_typeof(v)
    when 'number' then true
    when 'boolean' then true
    when 'string' then (v #>> '{}') ~ '^[A-Za-z0-9_./:\[\]-]{1,60}$'
    else false end;
$$;

create or replace function public.analytics_ingest(p_install uuid, p_platform text, p_version text, p_env text, p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ev jsonb;
  s public.analytics_schema;
  clean jsonb;
  k text;
  at timestamptz;
  kept integer := 0;
  dropped integer := 0;
begin
  perform public._check_rate('analytics_batch');
  if p_install is null or p_platform not in ('ios', 'android', 'web') or p_env not in ('development', 'staging', 'production')
     or p_version is null or char_length(p_version) not between 1 and 20 or p_version !~ '^[0-9A-Za-z.+-]+$'
     or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  for ev in select * from jsonb_array_elements(p_events) loop
    select * into s from public.analytics_schema where name = ev ->> 'name';
    begin
      at := (ev ->> 'at')::timestamptz;
    exception when others then
      at := null;
    end;
    if not found or s.name is null or at is null or at < now() - interval '7 days' or at > now() + interval '5 minutes' then
      dropped := dropped + 1;
      continue;
    end if;
    clean := '{}'::jsonb;
    if jsonb_typeof(ev -> 'props') = 'object' then
      foreach k in array s.props loop
        if (ev -> 'props') ? k and public._analytics_value_ok(ev -> 'props' -> k) then
          clean := clean || jsonb_build_object(k, ev -> 'props' -> k);
        end if;
      end loop;
    end if;
    insert into public.analytics_events (install_id, name, props, platform, app_version, env, occurred_at)
    values (p_install, s.name, clean, p_platform, p_version, p_env, at);
    kept := kept + 1;
  end loop;
  return jsonb_build_object('kept', kept, 'dropped', dropped);
end;
$$;

-- The app sends a deletion of its install id when the person opts out.
create or replace function public.analytics_forget(p_install uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_install is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  delete from public.analytics_events where install_id = p_install;
  get diagnostics n = row_count;
  return jsonb_build_object('deleted', n);
end;
$$;

-- Staff (admin) summary: counts per event and day. Only aggregates; no install ids leave the database.
create or replace function public.admin_analytics_summary(days integer default 7) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
  d integer := greatest(1, least(coalesce(days, 7), 90));
begin
  if role is null then return public._deny('admin_analytics_summary', 'admin'); end if;
  return jsonb_build_object(
    'days', d,
    'installs', (select count(distinct e.install_id) from public.analytics_events e where e.occurred_at > now() - make_interval(days => d)),
    'events', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'count', x.n, 'installs', x.i) order by x.n desc)
       from (select e.name, count(*) as n, count(distinct e.install_id) as i from public.analytics_events e
              where e.occurred_at > now() - make_interval(days => d) group by e.name) x), '[]'::jsonb),
    'platforms', coalesce((select jsonb_object_agg(x.platform, x.n)
       from (select e.platform, count(distinct e.install_id) as n from public.analytics_events e
              where e.occurred_at > now() - make_interval(days => d) group by e.platform) x), '{}'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Client error reports
-- ---------------------------------------------------------------------------
create table if not exists public.client_error_reports (
  id          bigint generated always as identity primary key,
  install_id  uuid not null,
  name        text not null check (char_length(name) between 1 and 80),
  message     text not null check (char_length(message) <= 500),
  stack       text check (stack is null or char_length(stack) <= 4000),
  fatal       boolean not null default false,
  source      text not null check (char_length(source) between 1 and 40),
  tags        jsonb not null default '{}'::jsonb check (jsonb_typeof(tags) = 'object' and octet_length(tags::text) <= 1000),
  platform    text not null check (platform in ('ios', 'android', 'web')),
  app_version text not null check (char_length(app_version) between 1 and 20),
  env         text not null check (env in ('development', 'staging', 'production')),
  signed_in   boolean not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index if not exists client_error_reports_received_idx on public.client_error_reports (received_at desc);
create index if not exists client_error_reports_install_idx on public.client_error_reports (install_id, received_at desc);
alter table public.client_error_reports enable row level security;
revoke all on public.client_error_reports from public, anon, authenticated;

-- Same patterns as src/core/diagnostics/errorReporter.ts scrubText: applied again here because a client can be modified.
create or replace function public._scrub(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''),
    'eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*', '[token]', 'g'),
    'sb_(publishable|secret)_[A-Za-z0-9_-]+', '[key]', 'g'),
    'Bearer\s+[A-Za-z0-9._~+/-]+=*', 'Bearer [token]', 'gi'),
    '([?&#](access_token|refresh_token|token|apikey|api_key|key|code|password)=)[^&\s]+', '\1[redacted]', 'gi'),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g');
$$;

-- Signed-in callers are limited by the shared limiter. Before sign-in (a crash at start-up is the report we most need) a call is
-- accepted only while that install sent fewer than 20 and all signed-out installs together fewer than 2000 in the last hour.
create or replace function public.report_client_errors(p_install uuid, p_platform text, p_version text, p_env text, p_reports jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r jsonb;
  at timestamptz;
  kept integer := 0;
  tags jsonb;
begin
  if p_install is null or p_platform not in ('ios', 'android', 'web') or p_env not in ('development', 'staging', 'production')
     or p_version is null or char_length(p_version) not between 1 and 20 or p_version !~ '^[0-9A-Za-z.+-]+$'
     or jsonb_typeof(p_reports) <> 'array' or jsonb_array_length(p_reports) > 20 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if me is not null then
    perform public._check_rate('client_error');
  else
    perform pg_advisory_xact_lock(hashtextextended('client_error:anon', 0));
    if (select count(*) from public.client_error_reports e where e.install_id = p_install and not e.signed_in and e.received_at > now() - interval '1 hour') >= 20
       or (select count(*) from public.client_error_reports e where not e.signed_in and e.received_at > now() - interval '1 hour') >= 2000 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  end if;
  for r in select * from jsonb_array_elements(p_reports) loop
    begin
      at := (r ->> 'at')::timestamptz;
    exception when others then
      at := null;
    end;
    if at is null or at < now() - interval '7 days' or at > now() + interval '5 minutes'
       or coalesce(r ->> 'name', '') = '' or coalesce(r ->> 'source', '') = '' then
      continue;
    end if;
    tags := case when jsonb_typeof(r -> 'tags') = 'object' and octet_length((r -> 'tags')::text) <= 1000 then r -> 'tags' else '{}'::jsonb end;
    insert into public.client_error_reports (install_id, name, message, stack, fatal, source, tags, platform, app_version, env, signed_in, occurred_at)
    values (p_install, left(public._scrub(r ->> 'name'), 80), left(public._scrub(coalesce(r ->> 'message', '')), 500),
            nullif(left(public._scrub(r ->> 'stack'), 4000), ''), coalesce((r ->> 'fatal')::boolean, false),
            left(public._scrub(r ->> 'source'), 40), public._scrub(tags::text)::jsonb, p_platform, p_version, p_env, me is not null, at);
    kept := kept + 1;
  end loop;
  return jsonb_build_object('kept', kept);
end;
$$;

-- Staff (admin): grouped errors, newest first. Install ids are not returned.
create or replace function public.admin_client_errors(days integer default 7, lim integer default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
  d integer := greatest(1, least(coalesce(days, 7), 90));
begin
  if role is null then return public._deny('admin_client_errors', 'admin'); end if;
  return coalesce((select jsonb_agg(x order by x.last_seen desc) from (
      select e.source, e.name, e.message, bool_or(e.fatal) as fatal, count(*) as count, count(distinct e.install_id) as installs,
             max(e.received_at) as last_seen, (array_agg(e.app_version order by e.received_at desc))[1] as app_version,
             (array_agg(e.platform order by e.received_at desc))[1] as platform,
             (array_agg(e.stack order by e.received_at desc))[1] as stack
        from public.client_error_reports e where e.received_at > now() - make_interval(days => d)
       group by e.source, e.name, e.message
       order by max(e.received_at) desc
       limit greatest(1, least(coalesce(lim, 50), 200))) x), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Retention (service role; schedule with pg_cron or run from the SQL editor): analytics 180 days, error reports 90 days,
-- finished deletion records 365 days.
-- ---------------------------------------------------------------------------
create or replace function public.release_retention_purge() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a integer; e integer; d integer;
begin
  delete from public.analytics_events where received_at < now() - interval '180 days';
  get diagnostics a = row_count;
  delete from public.client_error_reports where received_at < now() - interval '90 days';
  get diagnostics e = row_count;
  delete from public.account_deletions where status <> 'processing' and requested_at < now() - interval '365 days';
  get diagnostics d = row_count;
  return jsonb_build_object('analytics_events', a, 'client_error_reports', e, 'account_deletions', d);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
do $$
declare
  internal text[] := array['public._analytics_value_ok(jsonb)', 'public._scrub(text)'];
  service text[] := array['public.account_delete_begin(uuid,text)', 'public.account_delete_finish(uuid,boolean,integer,text)',
                          'public.release_retention_purge()'];
  signed_in text[] := array['public.analytics_ingest(uuid,text,text,text,jsonb)', 'public.analytics_forget(uuid)',
                            'public.admin_analytics_summary(integer)', 'public.admin_client_errors(integer,integer)'];
  f text;
begin
  foreach f in array internal || service || signed_in || array['public.report_client_errors(uuid,text,text,text,jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array service loop
    execute format('grant execute on function %s to service_role', f::regprocedure);
  end loop;
  foreach f in array signed_in loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
  execute format('grant execute on function %s to anon, authenticated', 'public.report_client_errors(uuid,text,text,text,jsonb)'::regprocedure);
end $$;
