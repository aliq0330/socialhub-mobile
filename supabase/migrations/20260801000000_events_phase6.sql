-- Phase 6.1: events, extended IN PLACE (docs/PHASE-6-AUDIT.md). The Phase 4 tables world_events / world_event_participants stay the single
-- event store; this adds categories, time zone, community link, rules, tags, cover, join mode, the full lifecycle, roles, join requests,
-- a waitlist, invitations with answers, removal/blocking, a discovery function and reminder rows for the notification outbox.
--
--  * Every change goes through a SECURITY DEFINER function with a row lock on the event (capacity, waitlist promotion, lifecycle), as in
--    Phases 4 and 5. Clients only read (RLS) and call functions.
--  * Idempotent (re-runnable). The app keeps working if it is deployed before this migration: old functions keep their signatures.
--  * No voice/video here: those need a provider that does not exist yet (docs/PHASE-6-AUDIT.md).

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.world_events
  add column if not exists category      text,
  add column if not exists timezone      text not null default 'UTC',
  add column if not exists community_id  uuid references public.communities (id) on delete set null,
  add column if not exists rules         text not null default '',
  add column if not exists tags          text[] not null default '{}',
  add column if not exists cover_image   text,
  add column if not exists join_mode     text not null default 'open',
  add column if not exists going_count   integer not null default 0,
  add column if not exists updated_at    timestamptz not null default now();

alter table public.world_event_participants
  add column if not exists role       text not null default 'audience',
  add column if not exists invited_by uuid references public.profiles (id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  alter table public.world_events drop constraint if exists world_events_status_check;
  alter table public.world_events add constraint world_events_status_check
    check (status in ('draft', 'scheduled', 'preparing', 'live', 'paused', 'ending', 'ended', 'cancelled'));
  alter table public.world_events drop constraint if exists world_events_access_check;
  alter table public.world_events add constraint world_events_access_check check (access in ('public', 'friends', 'invite', 'community'));
  alter table public.world_event_participants drop constraint if exists world_event_participants_status_check;
  alter table public.world_event_participants add constraint world_event_participants_status_check
    check (status in ('going', 'invited', 'declined', 'requested', 'waitlisted', 'removed', 'blocked', 'left'));

  if not exists (select 1 from pg_constraint where conname = 'world_events_category_check') then
    alter table public.world_events add constraint world_events_category_check check (category is null or category in
      ('concert', 'dj_party', 'music', 'gaming', 'social', 'community_meeting', 'voice_chat', 'movie_night', 'education', 'sports', 'special'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_events_timezone_check') then
    alter table public.world_events add constraint world_events_timezone_check
      check (char_length(timezone) between 1 and 64 and timezone ~ '^[A-Za-z0-9_+./-]+$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_events_rules_check') then
    alter table public.world_events add constraint world_events_rules_check check (char_length(rules) <= 1000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_events_tags_check') then
    alter table public.world_events add constraint world_events_tags_check check (cardinality(tags) <= 8);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_events_cover_check') then
    alter table public.world_events add constraint world_events_cover_check
      check (cover_image is null or (char_length(cover_image) <= 500 and cover_image ~ '^https://'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_events_join_mode_check') then
    alter table public.world_events add constraint world_events_join_mode_check check (join_mode in ('open', 'request'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_events_community_access_check') then
    alter table public.world_events add constraint world_events_community_access_check check (access <> 'community' or community_id is not null);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'world_event_participants_role_check') then
    alter table public.world_event_participants add constraint world_event_participants_role_check
      check (role in ('audience', 'speaker', 'dj', 'moderator', 'co_host'));
  end if;
end $$;

create index if not exists world_events_category_idx on public.world_events (category, starts_at) where status in ('scheduled', 'preparing', 'live', 'paused');
create index if not exists world_events_community_idx on public.world_events (community_id) where community_id is not null;
create index if not exists world_event_participants_user_idx on public.world_event_participants (user_id, status);
create index if not exists world_event_participants_wait_idx on public.world_event_participants (event_id, updated_at) where status = 'waitlisted';

-- going_count lives on the event row so a change of "how many are going" reaches everyone who may see the event through the
-- ordinary Realtime feed of world_events (RLS decides who receives it); participant rows themselves are not broadcast.
create or replace function public._event_sync_going()
returns trigger language plpgsql security definer set search_path = '' as $$
declare eid uuid := coalesce(new.event_id, old.event_id);
begin
  update public.world_events set going_count = (select count(*)::integer from public.world_event_participants p where p.event_id = eid and p.status = 'going')
   where id = eid;
  return null;
end;
$$;
drop trigger if exists world_event_participants_sync_going on public.world_event_participants;
create trigger world_event_participants_sync_going after insert or update of status or delete on public.world_event_participants
  for each row execute function public._event_sync_going();
update public.world_events e set going_count = (select count(*)::integer from public.world_event_participants p where p.event_id = e.id and p.status = 'going');

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------------

-- The caller's staff level in an event: 'host' (owner), 'co_host', 'moderator' or null.
create or replace function public._event_staff(eid uuid, uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.world_events e where e.id = eid and e.owner_id = uid) then 'host'
    else (select p.role from public.world_event_participants p
           where p.event_id = eid and p.user_id = uid and p.status = 'going' and p.role in ('co_host', 'moderator'))
  end;
$$;

-- The lifecycle: one table, checked on the server. 'live' from scheduled/preparing is only reachable through start_event (it creates the room).
create or replace function public._event_transition_ok(from_status text, to_status text)
returns boolean language sql immutable set search_path = '' as $$
  select (from_status, to_status) in (
    ('draft', 'scheduled'), ('draft', 'cancelled'),
    ('scheduled', 'preparing'), ('scheduled', 'live'), ('scheduled', 'cancelled'), ('scheduled', 'ended'),
    ('preparing', 'scheduled'), ('preparing', 'live'), ('preparing', 'cancelled'), ('preparing', 'ended'),
    ('live', 'paused'), ('live', 'ending'), ('live', 'ended'),
    ('paused', 'live'), ('paused', 'ending'), ('paused', 'ended'),
    ('ending', 'ended')
  );
$$;

create or replace function public._event_name(uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(p.display_name, p.username) from public.profiles p where p.id = uid;
$$;

-- One row in the notification outbox; the dedupe key makes a repeat a no-op. Nobody is told about their own action or by a blocked user.
create or replace function public._event_notify(uid uuid, kind text, prm jsonb, dedupe text, actor uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if uid is null or uid = actor then return; end if;
  if actor is not null and public.is_blocked_between(uid, actor) then return; end if;
  insert into public.notification_events (user_id, type, params, dedupe_key) values (uid, kind, prm, dedupe)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- Free seats go to the waitlist in the order people queued. Call with the event row locked.
create or replace function public._event_promote(eid uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e public.world_events;
  n integer := 0;
  nxt public.world_event_participants;
begin
  select * into e from public.world_events where id = eid;
  if not found or e.status in ('ended', 'cancelled', 'draft') then return 0; end if;
  loop
    exit when (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants;
    select * into nxt from public.world_event_participants x where x.event_id = eid and x.status = 'waitlisted' order by x.updated_at, x.user_id limit 1 for update;
    exit when not found;
    update public.world_event_participants set status = 'going', updated_at = now() where event_id = eid and user_id = nxt.user_id;
    if e.room_id is not null then
      insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, nxt.user_id, e.owner_id) on conflict do nothing;
    end if;
    perform public._event_notify(nxt.user_id, 'event_waitlist_promoted', jsonb_build_object('event_title', e.title),
      'evpromo:' || eid::text || ':' || extract(epoch from now())::bigint::text);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Visibility (RLS helper, replaced): owner; people with a row (not removed/blocked); public; friends; community members.
-- Drafts are the owner's alone; cancelled events stay visible to the owner and to people who had a row.
-- ---------------------------------------------------------------------------

create or replace function public.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.world_events e
    where e.id = eid
      and not exists (select 1 from public.world_event_participants b
                       where b.event_id = e.id and b.user_id = (select auth.uid()) and b.status in ('removed', 'blocked'))
      and (
        e.owner_id = (select auth.uid())
        or (e.status <> 'draft' and (
          exists (select 1 from public.world_event_participants p where p.event_id = e.id and p.user_id = (select auth.uid()))
          or (e.status <> 'cancelled'
              and not public.is_blocked_between((select auth.uid()), e.owner_id)
              and (e.access = 'public'
                   or (e.access = 'friends' and public.are_friends(e.owner_id, (select auth.uid())))
                   or (e.access = 'community' and e.community_id is not null and public.is_community_member(e.community_id))))
        ))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- create_event (same name; new optional parameters at the end, so Phase 4 callers keep working)
-- ---------------------------------------------------------------------------

drop function if exists public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text);
create or replace function public.create_event(
  event_title text, event_description text, kind text, venue text,
  start_time timestamptz, end_time timestamptz, max_people integer default 50, access_mode text default 'public',
  event_category text default null, tz text default 'UTC', rules_text text default '', tag_list text[] default '{}',
  cover text default null, community uuid default null, mode text default 'open', as_draft boolean default false
)
returns public.world_events language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  tg text[];
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if event_title is null or char_length(btrim(event_title)) not between 1 and 80 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if coalesce(char_length(event_description), 0) > 500 or coalesce(char_length(rules_text), 0) > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if kind not in ('wedding', 'concert', 'party', 'movie', 'court', 'tournament', 'community', 'private') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode not in ('public', 'friends', 'invite', 'community') or mode not in ('open', 'request') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if event_category is not null and event_category not in
     ('concert', 'dj_party', 'music', 'gaming', 'social', 'community_meeting', 'voice_chat', 'movie_night', 'education', 'sports', 'special') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if max_people not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if tz is null or not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = tz) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if cover is not null and (char_length(cover) > 500 or cover !~ '^https://') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select coalesce(array_agg(distinct t), '{}') into tg from (select lower(btrim(x)) as t from unnest(coalesce(tag_list, '{}')) x) s where t <> '';
  if cardinality(tg) > 8 or exists (select 1 from unnest(tg) t where char_length(t) > 24) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode = 'community' and (community is null or not public.is_community_member(community)) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if community is not null and not public.is_community_member(community) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if start_time is null or end_time is null or end_time <= start_time or end_time > start_time + interval '12 hours'
     or start_time < now() - interval '5 minutes' or start_time > now() + interval '1 year' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if (select count(*) from public.world_events x where x.owner_id = me and x.status in ('draft', 'scheduled', 'preparing', 'live', 'paused')) >= 10 then
    raise exception 'too_many_events' using errcode = 'P0001';
  end if;
  insert into public.world_events (owner_id, title, description, event_type, venue_id, starts_at, ends_at, max_participants, access, status,
                                   category, timezone, community_id, rules, tags, cover_image, join_mode)
  values (me, btrim(event_title), coalesce(event_description, ''), kind, venue, start_time, end_time, max_people, access_mode,
          case when as_draft then 'draft' else 'scheduled' end,
          event_category, tz, community, coalesce(rules_text, ''), tg, cover, mode)
  returning * into e;
  insert into public.world_event_participants (event_id, user_id, status) values (e.id, me, 'going');
  select * into e from public.world_events where id = e.id;
  return e;
end;
$$;

-- ---------------------------------------------------------------------------
-- update_event: host or co-host. Which fields may change depends on the lifecycle state.
-- ---------------------------------------------------------------------------

create or replace function public.update_event(eid uuid, patch jsonb)
returns public.world_events language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  k  text;
  tg text[];
  new_start timestamptz;
  new_end timestamptz;
  new_max integer;
  moved boolean := false;
  always_ok text[] := array['description', 'rules', 'tags', 'cover_image', 'category'];
  pre_live  text[] := array['title', 'max_participants', 'access', 'join_mode', 'starts_at', 'ends_at', 'timezone', 'community_id'];
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if patch is null or jsonb_typeof(patch) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or coalesce(public._event_staff(eid, me), '') not in ('host', 'co_host') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status in ('ended', 'cancelled') then raise exception 'event_closed' using errcode = 'P0001'; end if;
  for k in select jsonb_object_keys(patch) loop
    if not (k = any (always_ok) or k = any (pre_live)) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    if k = any (pre_live) and e.status not in ('draft', 'scheduled', 'preparing') then raise exception 'event_started' using errcode = 'P0001'; end if;
  end loop;

  if patch ? 'title' then
    if jsonb_typeof(patch -> 'title') <> 'string' or char_length(btrim(patch ->> 'title')) not between 1 and 80 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    e.title := btrim(patch ->> 'title');
  end if;
  if patch ? 'description' then
    if jsonb_typeof(patch -> 'description') <> 'string' or char_length(patch ->> 'description') > 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    e.description := patch ->> 'description';
  end if;
  if patch ? 'rules' then
    if jsonb_typeof(patch -> 'rules') <> 'string' or char_length(patch ->> 'rules') > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    e.rules := patch ->> 'rules';
  end if;
  if patch ? 'category' then
    if patch -> 'category' = 'null'::jsonb then e.category := null;
    elsif jsonb_typeof(patch -> 'category') <> 'string' or (patch ->> 'category') not in
      ('concert', 'dj_party', 'music', 'gaming', 'social', 'community_meeting', 'voice_chat', 'movie_night', 'education', 'sports', 'special') then
      raise exception 'invalid_input' using errcode = 'P0001';
    else e.category := patch ->> 'category'; end if;
  end if;
  if patch ? 'tags' then
    if jsonb_typeof(patch -> 'tags') <> 'array' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    select coalesce(array_agg(distinct t), '{}') into tg from (select lower(btrim(x)) as t from jsonb_array_elements_text(patch -> 'tags') x) s where t <> '';
    if cardinality(tg) > 8 or exists (select 1 from unnest(tg) t where char_length(t) > 24) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    e.tags := tg;
  end if;
  if patch ? 'cover_image' then
    if patch -> 'cover_image' = 'null'::jsonb then e.cover_image := null;
    elsif jsonb_typeof(patch -> 'cover_image') <> 'string' or char_length(patch ->> 'cover_image') > 500 or (patch ->> 'cover_image') !~ '^https://' then
      raise exception 'invalid_input' using errcode = 'P0001';
    else e.cover_image := patch ->> 'cover_image'; end if;
  end if;
  if patch ? 'timezone' then
    if jsonb_typeof(patch -> 'timezone') <> 'string' or not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = patch ->> 'timezone') then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
    e.timezone := patch ->> 'timezone';
  end if;
  if patch ? 'join_mode' then
    if (patch ->> 'join_mode') not in ('open', 'request') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    e.join_mode := patch ->> 'join_mode';
  end if;
  if patch ? 'access' then
    if (patch ->> 'access') not in ('public', 'friends', 'invite', 'community') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    e.access := patch ->> 'access';
  end if;
  if patch ? 'community_id' then
    if patch -> 'community_id' = 'null'::jsonb then e.community_id := null;
    else
      if jsonb_typeof(patch -> 'community_id') <> 'string' or (patch ->> 'community_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'invalid_input' using errcode = 'P0001';
      end if;
      if not public.is_community_member((patch ->> 'community_id')::uuid) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
      e.community_id := (patch ->> 'community_id')::uuid;
    end if;
  end if;
  if e.access = 'community' and e.community_id is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if patch ? 'max_participants' then
    if jsonb_typeof(patch -> 'max_participants') <> 'number' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    new_max := (patch ->> 'max_participants')::integer;
    if new_max not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    if new_max < (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') then
      raise exception 'capacity_below_going' using errcode = 'P0001';
    end if;
    e.max_participants := new_max;
  end if;
  if patch ? 'starts_at' or patch ? 'ends_at' then
    new_start := case when patch ? 'starts_at' then (patch ->> 'starts_at')::timestamptz else e.starts_at end;
    new_end := case when patch ? 'ends_at' then (patch ->> 'ends_at')::timestamptz else e.ends_at end;
    if new_end <= new_start or new_end > new_start + interval '12 hours' or new_start < now() - interval '5 minutes' or new_start > now() + interval '1 year' then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
    moved := new_start <> e.starts_at;
    e.starts_at := new_start;
    e.ends_at := new_end;
  end if;

  update public.world_events set title = e.title, description = e.description, rules = e.rules, category = e.category, tags = e.tags,
         cover_image = e.cover_image, timezone = e.timezone, join_mode = e.join_mode, access = e.access, community_id = e.community_id,
         max_participants = e.max_participants, starts_at = e.starts_at, ends_at = e.ends_at, updated_at = now()
   where id = eid;
  perform public._event_promote(eid);
  if moved or patch ? 'title' then
    insert into public.notification_events (user_id, type, params, dedupe_key)
      select p.user_id, 'event_updated', jsonb_build_object('event_title', e.title), 'evupd:' || eid::text || ':' || p.user_id::text || ':' || extract(epoch from now())::bigint::text
        from public.world_event_participants p
       where p.event_id = eid and p.status in ('going', 'invited', 'waitlisted') and p.user_id <> me and not public.is_blocked_between(p.user_id, me)
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  select * into e from public.world_events where id = eid;
  return e;
end;
$$;

-- ---------------------------------------------------------------------------
-- Joining, leaving, requests, invitations
-- ---------------------------------------------------------------------------

-- Returns 'going', 'waitlisted' or 'requested'. One row per (event, user) by the primary key; capacity is decided under the event lock.
create or replace function public.join_event(eid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  mine public.world_event_participants;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if e.status not in ('scheduled', 'preparing', 'live', 'paused') then raise exception 'event_closed' using errcode = 'P0001'; end if;
  select * into mine from public.world_event_participants where event_id = eid and user_id = me;
  if found and mine.status in ('going', 'waitlisted', 'requested') then return mine.status; end if;
  if found and mine.status in ('removed', 'blocked') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if e.owner_id <> me and coalesce(mine.status, '') <> 'invited' then
    if e.access = 'invite' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if e.join_mode = 'request' then
      insert into public.world_event_participants (event_id, user_id, status) values (eid, me, 'requested')
      on conflict (event_id, user_id) do update set status = 'requested', updated_at = now();
      perform public._event_notify(e.owner_id, 'event_request_received',
        jsonb_build_object('sender_name', public._event_name(me), 'event_title', e.title), 'evreq:' || eid::text || ':' || me::text, me);
      return 'requested';
    end if;
  end if;
  if (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants then
    insert into public.world_event_participants (event_id, user_id, status) values (eid, me, 'waitlisted')
    on conflict (event_id, user_id) do update set status = 'waitlisted', updated_at = now();
    return 'waitlisted';
  end if;
  insert into public.world_event_participants (event_id, user_id, status) values (eid, me, 'going')
  on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, me, e.owner_id) on conflict do nothing;
  end if;
  return 'going';
end;
$$;

-- Leave, withdraw a request or leave the waitlist. The host cannot leave (end or cancel instead). A freed seat goes to the waitlist.
create or replace function public.leave_event(eid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  mine public.world_event_participants;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if e.owner_id = me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into mine from public.world_event_participants where event_id = eid and user_id = me for update;
  if not found or mine.status not in ('going', 'waitlisted', 'requested', 'invited') then raise exception 'not_found' using errcode = 'P0001'; end if;
  update public.world_event_participants set status = case when mine.status = 'invited' then 'declined' else 'left' end,
         role = 'audience', updated_at = now() where event_id = eid and user_id = me;
  if e.room_id is not null then
    update public.room_participants set left_at = now(), left_reason = 'left' where room_id = e.room_id and user_id = me and left_at is null;
  end if;
  perform public._event_promote(eid);
  return case when mine.status = 'invited' then 'declined' else 'left' end;
end;
$$;

-- The invitee answers. Accepting a full event puts them on the waitlist.
create or replace function public.respond_event_invitation(eid uuid, accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  mine public.world_event_participants;
  res text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or e.status not in ('scheduled', 'preparing', 'live', 'paused') then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.world_event_participants where event_id = eid and user_id = me for update;
  if not found or mine.status <> 'invited' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not accept then
    update public.world_event_participants set status = 'declined', updated_at = now() where event_id = eid and user_id = me;
    return 'declined';
  end if;
  if (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants then
    update public.world_event_participants set status = 'waitlisted', updated_at = now() where event_id = eid and user_id = me;
    res := 'waitlisted';
  else
    update public.world_event_participants set status = 'going', updated_at = now() where event_id = eid and user_id = me;
    if e.room_id is not null then
      insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, me, e.owner_id) on conflict do nothing;
    end if;
    res := 'going';
  end if;
  perform public._event_notify(coalesce(mine.invited_by, e.owner_id), 'event_invite_accepted',
    jsonb_build_object('sender_name', public._event_name(me), 'event_title', e.title), 'evacc:' || eid::text || ':' || me::text, me);
  return res;
end;
$$;

-- Staff (host, co-host, moderator) answer a join request.
create or replace function public.respond_event_request(eid uuid, target uuid, accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  res text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or public._event_staff(eid, me) is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status not in ('scheduled', 'preparing', 'live', 'paused') then raise exception 'event_closed' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.world_event_participants x where x.event_id = eid and x.user_id = target and x.status = 'requested') then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if not accept then
    update public.world_event_participants set status = 'declined', updated_at = now() where event_id = eid and user_id = target;
    return 'declined';
  end if;
  if (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants then
    update public.world_event_participants set status = 'waitlisted', updated_at = now() where event_id = eid and user_id = target;
    res := 'waitlisted';
  else
    update public.world_event_participants set status = 'going', updated_at = now() where event_id = eid and user_id = target;
    if e.room_id is not null then
      insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, target, me) on conflict do nothing;
    end if;
    res := 'going';
  end if;
  perform public._event_notify(target, 'event_request_accepted', jsonb_build_object('event_title', e.title), 'evreqok:' || eid::text || ':' || target::text, me);
  return res;
end;
$$;

-- Host and co-host invite (replaces the Phase 4 owner-only version; same signature).
create or replace function public.invite_to_event(eid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  cur text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or coalesce(public._event_staff(eid, me), '') not in ('host', 'co_host') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status not in ('scheduled', 'preparing', 'live', 'paused') then raise exception 'event_closed' using errcode = 'P0001'; end if;
  if target = me or public.is_blocked_between(me, target) or not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select status into cur from public.world_event_participants where event_id = eid and user_id = target;
  if cur in ('removed', 'blocked') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if cur in ('going', 'waitlisted') then return; end if;
  insert into public.world_event_participants (event_id, user_id, status, invited_by) values (eid, target, 'invited', me)
  on conflict (event_id, user_id) do update set status = 'invited', invited_by = me, updated_at = now();
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, target, me) on conflict do nothing;
  end if;
  perform public._event_notify(target, 'event_invite_received',
    jsonb_build_object('sender_name', public._event_name(me), 'event_title', e.title), 'evinv:' || eid::text || ':' || target::text, me);
end;
$$;

create or replace function public.cancel_event_invitation(eid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if coalesce(public._event_staff(eid, me), '') not in ('host', 'co_host') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  delete from public.world_event_participants where event_id = eid and user_id = target and status = 'invited';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Moderation: remove / block, roles
-- ---------------------------------------------------------------------------

-- Host and co-host may remove anyone but the host; a moderator may remove plain audience only. Blocking also bans from the event room.
create or replace function public.remove_event_participant(eid uuid, target uuid, block boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  lvl text;
  trole text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  lvl := public._event_staff(eid, me);
  if not found or lvl is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = e.owner_id or target = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select role into trole from public.world_event_participants where event_id = eid and user_id = target;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if lvl = 'moderator' and (trole <> 'audience' or block) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if lvl = 'co_host' and trole = 'co_host' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.world_event_participants set status = case when block then 'blocked' else 'removed' end, role = 'audience', updated_at = now()
   where event_id = eid and user_id = target;
  if e.room_id is not null then
    update public.room_participants set left_at = now(), left_reason = 'kicked' where room_id = e.room_id and user_id = target and left_at is null;
    if block then insert into public.room_bans (room_id, user_id, banned_by) values (e.room_id, target, me) on conflict do nothing; end if;
  end if;
  perform public._event_promote(eid);
end;
$$;

-- Roles: only the host makes a co-host; host and co-host set moderator / speaker / dj / audience. The person must be going.
create or replace function public.set_event_role(eid uuid, target uuid, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  lvl text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if new_role not in ('audience', 'speaker', 'dj', 'moderator', 'co_host') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  lvl := public._event_staff(eid, me);
  if not found or coalesce(lvl, '') not in ('host', 'co_host') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if new_role = 'co_host' and lvl <> 'host' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = e.owner_id then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if lvl = 'co_host' and (select role from public.world_event_participants where event_id = eid and user_id = target) = 'co_host' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  update public.world_event_participants set role = new_role, updated_at = now() where event_id = eid and user_id = target and status = 'going';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lifecycle
-- ---------------------------------------------------------------------------

-- Host and co-host move the event along its lifecycle. 'live' from scheduled/preparing is start_event (it makes the room).
create or replace function public.set_event_status(eid uuid, new_status text)
returns public.world_events language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or coalesce(public._event_staff(eid, me), '') not in ('host', 'co_host') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not public._event_transition_ok(e.status, new_status) then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if new_status = 'live' and e.status <> 'paused' then raise exception 'use_start_event' using errcode = 'P0001'; end if;
  if new_status = 'scheduled' and e.status = 'draft' and e.starts_at < now() then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_status = 'cancelled' and me <> e.owner_id then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if new_status in ('ended', 'cancelled') and e.room_id is not null then
    update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = e.room_id and left_at is null;
    update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = e.room_id and status <> 'closed';
  end if;
  update public.world_events set status = new_status, updated_at = now() where id = eid;
  if new_status = 'cancelled' then
    insert into public.notification_events (user_id, type, params, dedupe_key)
      select p.user_id, 'event_cancelled', jsonb_build_object('event_title', e.title), 'evcan:' || eid::text || ':' || p.user_id::text
        from public.world_event_participants p
       where p.event_id = eid and p.status in ('going', 'invited', 'waitlisted', 'requested') and p.user_id <> me
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  select * into e from public.world_events where id = eid;
  return e;
end;
$$;

-- Phase 4 start_event: same signature and result, now also allowed for a co-host, and refusing drafts / closing states.
create or replace function public.start_event(eid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or coalesce(public._event_staff(eid, me), '') not in ('host', 'co_host') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status in ('draft', 'ending', 'ended', 'cancelled') then raise exception 'not_found' using errcode = 'P0001'; end if;
  if e.status in ('scheduled', 'preparing') and now() < e.starts_at - interval '15 minutes' then raise exception 'too_early' using errcode = 'P0001'; end if;

  if e.room_id is not null and exists (select 1 from public.virtual_rooms r where r.id = e.room_id and r.status <> 'closed') then
    if e.status = 'paused' then update public.world_events set status = 'live', updated_at = now() where id = eid; end if;
    return public._join_room(me, e.room_id, null);
  end if;

  insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, event_id)
  values (e.venue_id, left(e.title, 60), e.owner_id, e.max_participants,
          case e.access when 'public' then 'public' when 'friends' then 'friends' else 'invite' end, e.id)
  returning id into rid;
  update public.world_events set status = 'live', room_id = rid, updated_at = now() where id = eid;
  insert into public.room_invites (room_id, user_id, invited_by)
    select rid, p.user_id, me from public.world_event_participants p where p.event_id = eid and p.status in ('going', 'invited')
  on conflict do nothing;
  insert into public.notification_events (user_id, type, params, dedupe_key)
    select p.user_id, 'event_starting_soon', jsonb_build_object('event_title', e.title, 'minutes', 0), 'evlive:' || eid::text || ':' || p.user_id::text
      from public.world_event_participants p where p.event_id = eid and p.status = 'going' and p.user_id <> me
  on conflict (user_id, dedupe_key) do nothing;
  return public._join_room(me, rid, null);
end;
$$;

-- Phase 4 end_event: host only, same signature. A cancel before the start is 'cancelled' (participants are told); anything else 'ended'.
create or replace function public.end_event(eid uuid, cancel boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid and owner_id = me for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status in ('ended', 'cancelled') then return; end if;
  if e.room_id is not null then
    update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = e.room_id and left_at is null;
    update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = e.room_id and status <> 'closed';
  end if;
  update public.world_events set status = case when cancel and status in ('draft', 'scheduled', 'preparing') then 'cancelled' else 'ended' end, updated_at = now()
   where id = eid;
  if cancel and e.status in ('draft', 'scheduled', 'preparing') then
    insert into public.notification_events (user_id, type, params, dedupe_key)
      select p.user_id, 'event_cancelled', jsonb_build_object('event_title', e.title), 'evcan:' || eid::text || ':' || p.user_id::text
        from public.world_event_participants p
       where p.event_id = eid and p.status in ('going', 'invited', 'waitlisted', 'requested') and p.user_id <> me
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

-- Phase 4 rsvp_event: same signature and results for existing callers, now honouring join requests and removed/blocked people.
create or replace function public.rsvp_event(eid uuid, going boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  mine public.world_event_participants;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or e.status not in ('scheduled', 'live') or not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.world_event_participants where event_id = eid and user_id = me;
  if not going then
    if e.owner_id = me then raise exception 'forbidden' using errcode = 'P0001'; end if;
    update public.world_event_participants set status = 'declined', updated_at = now() where event_id = eid and user_id = me;
    return 'declined';
  end if;
  if coalesce(mine.status, '') in ('removed', 'blocked') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if e.owner_id <> me and coalesce(mine.status, '') not in ('invited', 'going') and (e.access = 'invite' or e.join_mode = 'request') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if coalesce(mine.status, '') <> 'going'
     and (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants then
    raise exception 'event_full' using errcode = 'P0001';
  end if;
  insert into public.world_event_participants (event_id, user_id, status) values (eid, me, 'going')
  on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, me, e.owner_id) on conflict do nothing;
  end if;
  return 'going';
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading: discovery, one event, participants
-- ---------------------------------------------------------------------------

-- Tabs: featured, upcoming, live, friends, community, joined, created, invited, past. Only events the caller may see (can_see_event).
-- With event_id set it returns just that event (the detail screen), whatever the tab.
create or replace function public.discover_events(
  tab text default 'upcoming', event_category text default null, search text default null, lim integer default 40, event_id uuid default null
)
returns table (
  id uuid, title text, description text, category text, event_type text, venue_id text, starts_at timestamptz, ends_at timestamptz,
  timezone text, max_participants integer, access text, join_mode text, status text, room_id uuid, owner_id uuid, owner_username text,
  owner_display_name text, cover_image text, tags text[], rules text, community_id uuid, going_count integer, waitlist_count integer,
  my_status text, my_role text, updated_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  pat text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if tab not in ('featured', 'upcoming', 'live', 'friends', 'community', 'joined', 'created', 'invited', 'past') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if event_category is not null and event_category not in
     ('concert', 'dj_party', 'music', 'gaming', 'social', 'community_meeting', 'voice_chat', 'movie_night', 'education', 'sports', 'special') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  pat := case when search is null or btrim(search) = '' then null
              else '%' || replace(replace(replace(left(btrim(search), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  return query
    select e.id, e.title, e.description, e.category, e.event_type, e.venue_id, e.starts_at, e.ends_at, e.timezone, e.max_participants, e.access,
           e.join_mode, e.status, e.room_id, e.owner_id, pr.username, pr.display_name, e.cover_image, e.tags, e.rules, e.community_id,
           e.going_count,
           (select count(*)::integer from public.world_event_participants w where w.event_id = e.id and w.status = 'waitlisted'),
           mp.status, mp.role, e.updated_at
      from public.world_events e
      join public.profiles pr on pr.id = e.owner_id
      left join public.world_event_participants mp on mp.event_id = e.id and mp.user_id = me
     where public.can_see_event(e.id)
       and (discover_events.event_id is null or e.id = discover_events.event_id)
       and (discover_events.event_id is not null or (
             (event_category is null or e.category = event_category)
         and (pat is null or e.title ilike pat escape '\' or exists (select 1 from unnest(e.tags) t where t ilike pat escape '\'))
         and case tab
               when 'upcoming' then e.status in ('scheduled', 'preparing') and e.ends_at > now() and e.access <> 'invite'
               when 'featured' then e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now() and e.access = 'public'
               when 'live' then e.status in ('live', 'paused', 'ending')
               when 'friends' then e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now() and e.owner_id <> me and public.are_friends(e.owner_id, me)
               when 'community' then e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now() and e.community_id is not null and public.is_community_member(e.community_id)
               when 'joined' then mp.status = 'going' and e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now()
               when 'created' then e.owner_id = me and e.status <> 'cancelled'
               when 'invited' then mp.status = 'invited' and e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now()
               else (e.status = 'ended' or (e.status in ('scheduled', 'cancelled') and e.ends_at <= now())) and (e.owner_id = me or mp.status in ('going', 'left'))
             end
       ))
     order by case when tab = 'past' then null else (e.status in ('live', 'paused', 'ending')) end desc nulls last,
              case when tab = 'featured' then e.going_count end desc nulls last,
              case when tab = 'past' then e.starts_at end desc nulls last,
              e.starts_at
     limit greatest(1, least(coalesce(lim, 40), 100));
end;
$$;

-- People of an event. Everyone who can see the event sees who is going; staff also see requests, invitations, the waitlist and the rest.
create or replace function public.list_event_participants(eid uuid, lim integer default 100, off integer default 0)
returns table (user_id uuid, username text, display_name text, avatar_url text, role text, status text, since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  staff boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  staff := public._event_staff(eid, me) is not null;
  return query
    select p.user_id, pr.username, pr.display_name, pr.avatar_url, p.role, p.status, p.updated_at
      from public.world_event_participants p
      join public.profiles pr on pr.id = p.user_id
     where p.event_id = eid
       and (p.user_id = me or not public.is_blocked_between(me, p.user_id))
       and (p.status = 'going' or (staff and p.status in ('requested', 'invited', 'waitlisted', 'removed', 'blocked', 'declined', 'left')))
     order by (p.role = 'co_host') desc, (p.role <> 'audience') desc, p.status, p.updated_at, p.user_id
     limit greatest(1, least(coalesce(lim, 100), 200)) offset greatest(coalesce(off, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reminders (6.6, partial): rows for the notification outbox. NOT scheduled: nothing calls this yet (no scheduler is configured).
-- Meant for a server-side job (pg_cron or an Edge Function with the service role) every minute. Idempotent per event, user and kind.
-- ---------------------------------------------------------------------------

create or replace function public.create_event_reminders()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r integer;
begin
  insert into public.notification_events (user_id, type, params, dedupe_key)
    select p.user_id, 'event_starting_soon',
           jsonb_build_object('event_title', e.title, 'minutes', greatest(1, ceil(extract(epoch from (e.starts_at - now())) / 60)::integer)),
           'evrem60:' || e.id::text || ':' || p.user_id::text
      from public.world_events e join public.world_event_participants p on p.event_id = e.id and p.status = 'going'
     where e.status in ('scheduled', 'preparing') and e.starts_at > now() + interval '15 minutes' and e.starts_at <= now() + interval '60 minutes'
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics r = row_count; n := n + r;
  insert into public.notification_events (user_id, type, params, dedupe_key)
    select p.user_id, 'event_starting_soon',
           jsonb_build_object('event_title', e.title, 'minutes', greatest(1, ceil(extract(epoch from (e.starts_at - now())) / 60)::integer)),
           'evrem15:' || e.id::text || ':' || p.user_id::text
      from public.world_events e join public.world_event_participants p on p.event_id = e.id and p.status = 'going'
     where e.status in ('scheduled', 'preparing') and e.starts_at > now() and e.starts_at <= now() + interval '15 minutes'
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics r = row_count; n := n + r;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Realtime: event rows (status, going_count, room) reach everyone who may see them; RLS on world_events decides.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'world_events') then
    alter publication supabase_realtime add table public.world_events;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public._event_sync_going(), public._event_staff(uuid, uuid), public._event_transition_ok(text, text), public._event_name(uuid),
  public._event_notify(uuid, text, jsonb, text, uuid), public._event_promote(uuid), public.create_event_reminders()
  from public, anon, authenticated;

revoke execute on function
  public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text, text, text, text, text[], text, uuid, text, boolean),
  public.update_event(uuid, jsonb), public.join_event(uuid), public.leave_event(uuid), public.respond_event_invitation(uuid, boolean),
  public.respond_event_request(uuid, uuid, boolean), public.invite_to_event(uuid, uuid), public.cancel_event_invitation(uuid, uuid),
  public.remove_event_participant(uuid, uuid, boolean), public.set_event_role(uuid, uuid, text), public.set_event_status(uuid, text),
  public.start_event(uuid), public.end_event(uuid, boolean), public.rsvp_event(uuid, boolean),
  public.discover_events(text, text, text, integer, uuid), public.list_event_participants(uuid, integer, integer)
  from public, anon;
grant execute on function
  public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text, text, text, text, text[], text, uuid, text, boolean),
  public.update_event(uuid, jsonb), public.join_event(uuid), public.leave_event(uuid), public.respond_event_invitation(uuid, boolean),
  public.respond_event_request(uuid, uuid, boolean), public.invite_to_event(uuid, uuid), public.cancel_event_invitation(uuid, uuid),
  public.remove_event_participant(uuid, uuid, boolean), public.set_event_role(uuid, uuid, text), public.set_event_status(uuid, text),
  public.start_event(uuid), public.end_event(uuid, boolean), public.rsvp_event(uuid, boolean),
  public.discover_events(text, text, text, integer, uuid), public.list_event_participants(uuid, integer, integer)
  to authenticated;
