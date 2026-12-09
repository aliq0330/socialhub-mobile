-- Phase 4: realtime multiplayer virtual world (rooms, participants, chat, moderation, events).
-- Idempotent. Requires Phase 2 (profiles, privacy settings) and Phase 3 (friendships, blocks).
--
-- Design rules
--  * Everything that changes membership, moderation, chat or events goes through a SECURITY DEFINER function
--    that validates it. Clients have no INSERT/UPDATE/DELETE grant on any table in this file.
--  * High-frequency data (movement, rotation, animation, emotes) is NEVER written here. It travels over
--    Supabase Realtime Broadcast/Presence on a private channel `room:<room id>`; only room members may use it.
--  * Membership is a heartbeat lease: a participant whose last_seen_at is older than room_stale_after() is
--    treated as gone and is swept lazily by the functions below (no cron needed).
--  * Errors are stable message codes (room_full, banned, wrong_password, ...), never free text.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.world_events (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete cascade,
  title            text not null check (char_length(btrim(title)) between 1 and 80),
  description      text not null default '' check (char_length(description) <= 500),
  event_type       text not null check (event_type in
                     ('wedding', 'concert', 'party', 'movie', 'court', 'tournament', 'community', 'private')),
  venue_id         text not null check (venue_id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  max_participants integer not null default 50 check (max_participants between 2 and 200),
  access           text not null default 'public' check (access in ('public', 'friends', 'invite')),
  status           text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  room_id          uuid,
  created_at       timestamptz not null default now(),
  constraint world_events_time_order check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);

create table if not exists public.virtual_rooms (
  id            uuid primary key default gen_random_uuid(),
  venue_id      text not null check (venue_id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  host_id       uuid references public.profiles (id) on delete set null,
  max_capacity  integer not null check (max_capacity between 2 and 200),
  access        text not null default 'public' check (access in ('public', 'friends', 'invite', 'password')),
  -- bcrypt hash. Not readable by clients (no column grant).
  password_hash text,
  status        text not null default 'open' check (status in ('open', 'locked', 'closed')),
  event_id      uuid references public.world_events (id) on delete set null,
  settings      jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 4096),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  closed_at     timestamptz,
  constraint virtual_rooms_password_needs_hash check (access <> 'password' or password_hash is not null)
);
create index if not exists virtual_rooms_venue_open_idx on public.virtual_rooms (venue_id) where status <> 'closed';
create index if not exists virtual_rooms_host_idx on public.virtual_rooms (host_id) where status <> 'closed';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'world_events_room_fk') then
    alter table public.world_events add constraint world_events_room_fk
      foreign key (room_id) references public.virtual_rooms (id) on delete set null;
  end if;
end $$;

create table if not exists public.room_participants (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.virtual_rooms (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  -- Changes on every (re)join. Heartbeats from an older session are refused (second device, stale tab).
  session_id   uuid not null default gen_random_uuid(),
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at      timestamptz,
  left_reason  text check (left_reason in ('left', 'timeout', 'kicked', 'banned', 'moved', 'room_closed')),
  muted_until  timestamptz
);
-- A user is in at most ONE active room at any time (enforced by the database, not by the app).
create unique index if not exists room_participants_one_active_room on public.room_participants (user_id) where left_at is null;
create index if not exists room_participants_room_active_idx on public.room_participants (room_id) where left_at is null;

create table if not exists public.room_moderators (
  room_id    uuid not null references public.virtual_rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.room_bans (
  room_id    uuid not null references public.virtual_rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  banned_by  uuid references public.profiles (id) on delete set null,
  reason     text check (reason in ('kicked', 'banned')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.room_invites (
  room_id    uuid not null references public.virtual_rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.room_messages (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references public.virtual_rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles (id) on delete set null
);
create index if not exists room_messages_room_idx on public.room_messages (room_id, id desc);

create table if not exists public.world_event_participants (
  event_id   uuid not null references public.world_events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'going' check (status in ('going', 'invited', 'declined')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists world_events_start_idx on public.world_events (starts_at) where status in ('scheduled', 'live');

alter table public.world_events enable row level security;
alter table public.virtual_rooms enable row level security;
alter table public.room_participants enable row level security;
alter table public.room_moderators enable row level security;
alter table public.room_bans enable row level security;
alter table public.room_invites enable row level security;
alter table public.room_messages enable row level security;
alter table public.world_event_participants enable row level security;

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER: they read tables the caller cannot read directly)
-- ---------------------------------------------------------------------------

-- Heartbeat lease. Clients beat every ~20 s; three missed beats means gone.
create or replace function public.room_stale_after() returns interval language sql immutable as $$ select interval '75 seconds' $$;

create or replace function public.in_room(rid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_participants p
    where p.room_id = rid and p.user_id = uid and p.left_at is null
      and p.last_seen_at > now() - public.room_stale_after()
  );
$$;

create or replace function public.is_room_staff(rid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.virtual_rooms r where r.id = rid and r.host_id = uid)
      or exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = uid);
$$;

create or replace function public.is_invited(rid uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_invites i where i.room_id = rid and i.user_id = uid);
$$;

-- Who may SEE that a room exists (lobby listings, direct reads). Joining has its own, stricter checks.
create or replace function public.can_see_room(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.virtual_rooms r
    where r.id = rid and r.status <> 'closed'
      and (
        r.host_id = (select auth.uid())
        or public.in_room(r.id, (select auth.uid()))
        or public.is_invited(r.id, (select auth.uid()))
        or (
          not public.is_blocked_between((select auth.uid()), r.host_id)
          and (r.access in ('public', 'password')
               or (r.access = 'friends' and public.are_friends(r.host_id, (select auth.uid()))))
        )
      )
  );
$$;

-- Private Realtime channels are named `room:<uuid>`; only live members may subscribe, broadcast or track presence.
create or replace function public.can_use_room_channel(topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.in_room(substr(topic, 6)::uuid, (select auth.uid()))
    else false
  end;
$$;

create or replace function public.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.world_events e
    where e.id = eid and e.status <> 'cancelled'
      and (
        e.owner_id = (select auth.uid())
        or exists (select 1 from public.world_event_participants p where p.event_id = e.id and p.user_id = (select auth.uid()))
        or (not public.is_blocked_between((select auth.uid()), e.owner_id)
            and (e.access = 'public' or (e.access = 'friends' and public.are_friends(e.owner_id, (select auth.uid())))))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- RLS: read-only for clients. Every write is a function below.
-- ---------------------------------------------------------------------------

drop policy if exists virtual_rooms_select on public.virtual_rooms;
create policy virtual_rooms_select on public.virtual_rooms for select to authenticated using (public.can_see_room(id));

drop policy if exists room_participants_select on public.room_participants;
create policy room_participants_select on public.room_participants for select to authenticated
  using (user_id = (select auth.uid()) or public.in_room(room_id, (select auth.uid())));

drop policy if exists room_moderators_select on public.room_moderators;
create policy room_moderators_select on public.room_moderators for select to authenticated
  using (public.in_room(room_id, (select auth.uid())));

drop policy if exists room_bans_select on public.room_bans;
create policy room_bans_select on public.room_bans for select to authenticated
  using (public.is_room_staff(room_id, (select auth.uid())));

drop policy if exists room_invites_select on public.room_invites;
create policy room_invites_select on public.room_invites for select to authenticated
  using (user_id = (select auth.uid()) or public.is_room_staff(room_id, (select auth.uid())));

-- Chat: members read the room's history; a message from someone you blocked (or who blocked you) is hidden.
drop policy if exists room_messages_select on public.room_messages;
create policy room_messages_select on public.room_messages for select to authenticated
  using (
    deleted_at is null
    and public.in_room(room_id, (select auth.uid()))
    and not public.is_blocked_between(user_id, (select auth.uid()))
  );

drop policy if exists world_events_select on public.world_events;
create policy world_events_select on public.world_events for select to authenticated using (public.can_see_event(id));

drop policy if exists world_event_participants_select on public.world_event_participants;
create policy world_event_participants_select on public.world_event_participants for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.world_events e where e.id = event_id and e.owner_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Internal room machinery (not callable by clients)
-- ---------------------------------------------------------------------------

-- Sweeps timed-out members, hands the host role over if the host is gone, closes an empty room.
create or replace function public._reconcile_room(rid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r  public.virtual_rooms;
  nh uuid;
begin
  update public.room_participants
     set left_at = now(), left_reason = 'timeout'
   where room_id = rid and left_at is null and last_seen_at <= now() - public.room_stale_after();

  select * into r from public.virtual_rooms where id = rid;
  if not found or r.status = 'closed' then return; end if;

  if r.host_id is null or not exists (
    select 1 from public.room_participants p where p.room_id = rid and p.user_id = r.host_id and p.left_at is null
  ) then
    -- Prefer a moderator, then whoever has been here longest.
    select p.user_id into nh
      from public.room_participants p
     where p.room_id = rid and p.left_at is null
     order by exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id) desc, p.joined_at asc
     limit 1;
    -- A room nobody has ever joined yet (being created) is left alone; an emptied room is closed.
    if nh is null then
      if exists (select 1 from public.room_participants p where p.room_id = rid) then
      update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid;
      update public.world_events set status = case when status = 'live' then 'ended' else status end where room_id = rid;
      end if;
    else
      update public.virtual_rooms set host_id = nh, updated_at = now() where id = rid;
      delete from public.room_moderators where room_id = rid and user_id = nh;
    end if;
  end if;
end;
$$;

create or replace function public._room_state(rid uuid, uid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'room_id', r.id, 'host_id', r.host_id, 'status', r.status, 'session_id', p.session_id, 'joined_at', p.joined_at
  )
  from public.virtual_rooms r
  join public.room_participants p on p.room_id = r.id and p.user_id = uid and p.left_at is null
  where r.id = rid;
$$;

-- The one place a user enters a room. Everything is validated BEFORE the user leaves their current room,
-- and it all runs in one transaction, so a failed join can never cost anyone their current room.
create or replace function public._join_room(me uuid, rid uuid, pw text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r        public.virtual_rooms;
  existing public.room_participants;
  live     integer;
  staff    boolean;
  invited  boolean;
  old      record;
begin
  -- One join at a time per user, so two devices racing cannot end up in two rooms.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));

  -- Lock the room row: capacity checks of simultaneous joins are serialised here.
  select * into r from public.virtual_rooms where id = rid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._reconcile_room(rid);
  select * into r from public.virtual_rooms where id = rid;
  if r.status = 'closed' then raise exception 'room_closed' using errcode = 'P0001'; end if;

  if exists (select 1 from public.room_bans b where b.room_id = rid and b.user_id = me and (b.expires_at is null or b.expires_at > now())) then
    raise exception 'banned' using errcode = 'P0001';
  end if;

  -- Already here (reconnect, or a second device): hand out a NEW session; the old one is refused from now on.
  select * into existing from public.room_participants p where p.room_id = rid and p.user_id = me and p.left_at is null;
  if found then
    update public.room_participants set session_id = gen_random_uuid(), last_seen_at = now() where id = existing.id;
    return public._room_state(rid, me);
  end if;

  staff := public.is_room_staff(rid, me);
  invited := public.is_invited(rid, me);
  if not staff then
    if public.is_blocked_between(me, r.host_id) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.status = 'locked' and not invited then raise exception 'room_locked' using errcode = 'P0001'; end if;
    if r.access = 'friends' and not (invited or public.are_friends(r.host_id, me)) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.access = 'invite' and not invited then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.access = 'password' and not invited then
      if pw is null or pw = '' then raise exception 'password_required' using errcode = 'P0001'; end if;
      if extensions.crypt(pw, r.password_hash) <> r.password_hash then raise exception 'wrong_password' using errcode = 'P0001'; end if;
    end if;
  end if;

  select count(*) into live from public.room_participants p where p.room_id = rid and p.left_at is null;
  if live >= r.max_capacity then raise exception 'room_full' using errcode = 'P0001'; end if;

  -- Only now leave whatever room the user was in.
  for old in
    select p.id, p.room_id from public.room_participants p where p.user_id = me and p.left_at is null
  loop
    update public.room_participants set left_at = now(), left_reason = 'moved' where id = old.id;
    perform public._reconcile_room(old.room_id);
  end loop;

  insert into public.room_participants (room_id, user_id) values (rid, me);
  return public._room_state(rid, me);
end;
$$;

-- ---------------------------------------------------------------------------
-- Room lifecycle (callable)
-- ---------------------------------------------------------------------------

create or replace function public.create_room(
  venue text, room_name text, capacity integer, access_mode text default 'public',
  room_password text default null, room_settings jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if room_name is null or char_length(btrim(room_name)) not between 1 and 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if capacity is null or capacity not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode not in ('public', 'friends', 'invite', 'password') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode = 'password' and (room_password is null or char_length(room_password) not between 4 and 64) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(room_settings, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if (select count(*) from public.virtual_rooms r where r.host_id = me and r.status <> 'closed') >= 3 then
    raise exception 'too_many_rooms' using errcode = 'P0001';
  end if;

  insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, password_hash, settings)
  values (venue, btrim(room_name), me, capacity, access_mode,
          case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end,
          coalesce(room_settings, '{}'::jsonb))
  returning id into rid;

  return public._join_room(me, rid, room_password);
end;
$$;

create or replace function public.join_room(rid uuid, room_password text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return public._join_room(me, rid, room_password);
end;
$$;

-- Joins the fullest public room of a venue that still has space, or creates one. Atomic (skip locked).
create or replace function public.quick_join(venue text, capacity integer default 25, new_room_name text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  select r.id into rid
    from public.virtual_rooms r
   where r.venue_id = venue and r.status = 'open' and r.access = 'public'
     and not public.is_blocked_between(me, r.host_id)
     and not exists (select 1 from public.room_bans b where b.room_id = r.id and b.user_id = me and (b.expires_at is null or b.expires_at > now()))
     and (select count(*) from public.room_participants p
           where p.room_id = r.id and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()) < r.max_capacity
   order by (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null) desc, r.created_at asc
   limit 1;

  if rid is null then
    return public.create_room(venue, coalesce(nullif(btrim(new_room_name), ''), 'Open room'), capacity, 'public');
  end if;
  begin
    return public._join_room(me, rid, null);
  exception when others then
    -- The chosen room filled up or closed between choosing and joining: open a fresh one instead.
    if sqlerrm in ('room_full', 'room_closed', 'room_locked') then
      return public.create_room(venue, coalesce(nullif(btrim(new_room_name), ''), 'Open room'), capacity, 'public');
    end if;
    raise;
  end;
end;
$$;

create or replace function public.leave_room(rid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  update public.room_participants set left_at = now(), left_reason = 'left'
   where room_id = rid and user_id = me and left_at is null;
  perform public._reconcile_room(rid);
end;
$$;

-- The membership lease. Also tells a client WHY it is no longer in the room.
create or replace function public.heartbeat_room(rid uuid, session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  p  public.room_participants;
  r  public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into p from public.room_participants where room_id = rid and user_id = me order by joined_at desc limit 1;
  if not found then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  if p.left_at is not null then
    raise exception '%', case p.left_reason
      when 'kicked' then 'removed' when 'banned' then 'removed'
      when 'room_closed' then 'room_closed' when 'moved' then 'moved'
      when 'timeout' then 'timed_out' else 'not_in_room' end using errcode = 'P0001';
  end if;
  if p.session_id <> session then raise exception 'session_replaced' using errcode = 'P0001'; end if;

  update public.room_participants set last_seen_at = now() where id = p.id;
  perform public._reconcile_room(rid);
  select * into r from public.virtual_rooms where id = rid;
  return jsonb_build_object(
    'status', r.status, 'host_id', r.host_id, 'muted_until', p.muted_until,
    'participants', (select count(*) from public.room_participants x where x.room_id = rid and x.left_at is null)
  );
end;
$$;

-- Active rooms for the lobby. Hides rooms the caller may not see and sweeps stale members first.
create or replace function public.list_rooms(venue text default null)
returns table (
  id uuid, venue_id text, name text, host_id uuid, host_username text, host_display_name text,
  max_capacity integer, participant_count integer, access text, status text, event_id uuid, created_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  rr record;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  -- Only rooms that actually hold a timed-out member need sweeping.
  for rr in
    select distinct p.room_id as id from public.room_participants p
      join public.virtual_rooms r on r.id = p.room_id
     where p.left_at is null and p.last_seen_at <= now() - public.room_stale_after()
       and r.status <> 'closed' and (venue is null or r.venue_id = venue)
     limit 200
  loop
    perform public._reconcile_room(rr.id);
  end loop;
  return query
    select r.id, r.venue_id, r.name, r.host_id, pr.username, pr.display_name, r.max_capacity,
           (select count(*)::integer from public.room_participants p where p.room_id = r.id and p.left_at is null),
           r.access, r.status, r.event_id, r.created_at
      from public.virtual_rooms r
      left join public.profiles pr on pr.id = r.host_id
     where r.status <> 'closed' and (venue is null or r.venue_id = venue) and public.can_see_room(r.id)
     order by r.created_at desc
     limit 100;
end;
$$;

-- Who is in the room, as cards. Members only; people you blocked (or who blocked you) are left out.
create or replace function public.list_room_participants(rid uuid)
returns table (
  user_id uuid, username text, display_name text, avatar_url text, joined_at timestamptz,
  is_host boolean, is_moderator boolean, muted boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.in_room(rid, me) then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  return query
    select p.user_id, pr.username, pr.display_name, pr.avatar_url, p.joined_at,
           (r.host_id = p.user_id),
           exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id),
           (p.muted_until is not null and p.muted_until > now())
      from public.room_participants p
      join public.profiles pr on pr.id = p.user_id
      join public.virtual_rooms r on r.id = p.room_id
     where p.room_id = rid and p.left_at is null
       and (p.user_id = me or not public.is_blocked_between(p.user_id, me))
     order by p.joined_at;
end;
$$;

-- Avatars of the people in my room. Strangers' avatars are otherwise private, so this is the ONLY door,
-- and it only opens for members of the same live room.
create or replace function public.list_room_avatars(rid uuid)
returns table (
  user_id uuid, character_type text, body_model_id text, config_version integer, asset_version text,
  face_config jsonb, hair_config jsonb, skin_config jsonb, body_config jsonb, outfit_config jsonb,
  accessories_config jsonb, animation_config jsonb, thumbnail_url text, updated_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.in_room(rid, me) then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  return query
    select a.user_id, a.character_type, a.body_model_id, a.config_version, a.asset_version, a.face_config, a.hair_config,
           a.skin_config, a.body_config, a.outfit_config, a.accessories_config, a.animation_config, a.thumbnail_url, a.updated_at
      from public.avatars a
     where a.user_id in (select p.user_id from public.room_participants p where p.room_id = rid and p.left_at is null)
       and (a.user_id = me or not public.is_blocked_between(a.user_id, me));
end;
$$;

-- ---------------------------------------------------------------------------
-- Settings and moderation
-- ---------------------------------------------------------------------------

create or replace function public.update_room(
  rid uuid, new_name text default null, new_capacity integer default null,
  new_access text default null, new_password text default null, new_status text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r  public.virtual_rooms;
  live integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid for update;
  if not found or r.status = 'closed' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.host_id is distinct from me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if new_name is not null and char_length(btrim(new_name)) not between 1 and 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_capacity is not null and new_capacity not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_access is not null and new_access not in ('public', 'friends', 'invite', 'password') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_status is not null and new_status not in ('open', 'locked') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_capacity is not null then
    select count(*) into live from public.room_participants p where p.room_id = rid and p.left_at is null;
    if new_capacity < live then raise exception 'capacity_below_members' using errcode = 'P0001'; end if;
  end if;
  if coalesce(new_access, r.access) = 'password'
     and new_password is null and r.password_hash is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if new_password is not null and char_length(new_password) not between 4 and 64 then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  update public.virtual_rooms
     set name = coalesce(btrim(new_name), name),
         max_capacity = coalesce(new_capacity, max_capacity),
         access = coalesce(new_access, access),
         password_hash = case
           when new_password is not null then extensions.crypt(new_password, extensions.gen_salt('bf'))
           when coalesce(new_access, access) <> 'password' then null
           else password_hash end,
         status = coalesce(new_status, status),
         updated_at = now()
   where id = rid;
end;
$$;

create or replace function public.close_room(rid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.virtual_rooms r where r.id = rid and r.host_id = me and r.status <> 'closed') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = rid and left_at is null;
  update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid;
  update public.world_events set status = 'ended' where room_id = rid and status = 'live';
end;
$$;

-- Staff may act on members; moderators cannot act on the host or on other moderators.
create or replace function public._assert_can_moderate(rid uuid, actor uuid, target uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare r public.virtual_rooms;
begin
  if actor is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid and status <> 'closed';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public.is_room_staff(rid, actor) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = actor then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if target = r.host_id then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if r.host_id <> actor and exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = target) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.kick_user(rid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_can_moderate(rid, me, target);
  update public.room_participants set left_at = now(), left_reason = 'kicked' where room_id = rid and user_id = target and left_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- A short ban so a kicked user cannot bounce straight back in.
  insert into public.room_bans (room_id, user_id, banned_by, reason, expires_at)
  values (rid, target, me, 'kicked', now() + interval '5 minutes')
  on conflict (room_id, user_id) do update
    set expires_at = case when public.room_bans.expires_at is null then null else excluded.expires_at end;
end;
$$;

create or replace function public.ban_user(rid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_can_moderate(rid, me, target);
  update public.room_participants set left_at = now(), left_reason = 'banned' where room_id = rid and user_id = target and left_at is null;
  insert into public.room_bans (room_id, user_id, banned_by, reason, expires_at) values (rid, target, me, 'banned', null)
  on conflict (room_id, user_id) do update set expires_at = null, reason = 'banned', banned_by = me;
  delete from public.room_moderators where room_id = rid and user_id = target;
end;
$$;

create or replace function public.unban_user(rid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.is_room_staff(rid, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  delete from public.room_bans where room_id = rid and user_id = target;
end;
$$;

-- minutes = 0 lifts the mute.
create or replace function public.mute_user(rid uuid, target uuid, minutes integer)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_can_moderate(rid, me, target);
  if minutes is null or minutes not between 0 and 1440 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.room_participants
     set muted_until = case when minutes = 0 then null else now() + make_interval(mins => minutes) end
   where room_id = rid and user_id = target and left_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.set_moderator(rid uuid, target uuid, make_moderator boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.virtual_rooms r where r.id = rid and r.host_id = me and r.status <> 'closed') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if target = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if make_moderator then
    if not public.in_room(rid, target) then raise exception 'not_found' using errcode = 'P0001'; end if;
    insert into public.room_moderators (room_id, user_id, granted_by) values (rid, target, me) on conflict do nothing;
  else
    delete from public.room_moderators where room_id = rid and user_id = target;
  end if;
end;
$$;

create or replace function public.invite_to_room(rid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.is_room_staff(rid, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = me or public.is_blocked_between(me, target) or not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  insert into public.room_invites (room_id, user_id, invited_by) values (rid, target, me) on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------

create or replace function public.post_message(rid uuid, message text)
returns public.room_messages language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  p    public.room_participants;
  body text := btrim(coalesce(message, ''));
  m    public.room_messages;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(body) not between 1 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into p from public.room_participants x where x.room_id = rid and x.user_id = me and x.left_at is null;
  if not found or p.last_seen_at <= now() - public.room_stale_after() then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  if p.muted_until is not null and p.muted_until > now() then raise exception 'muted' using errcode = 'P0001'; end if;
  -- 5 messages per 10 seconds, 30 per minute per room.
  if (select count(*) from public.room_messages x where x.room_id = rid and x.user_id = me and x.created_at > now() - interval '10 seconds') >= 5
     or (select count(*) from public.room_messages x where x.room_id = rid and x.user_id = me and x.created_at > now() - interval '60 seconds') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.room_messages (room_id, user_id, body) values (rid, me, body) returning * into m;
  return m;
end;
$$;

create or replace function public.delete_message(message_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.room_messages;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.room_messages where id = message_id and deleted_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if m.user_id <> me and not public.is_room_staff(m.room_id, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.room_messages set deleted_at = now(), deleted_by = me where id = message_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------

create or replace function public.create_event(
  event_title text, event_description text, kind text, venue text,
  start_time timestamptz, end_time timestamptz, max_people integer default 50, access_mode text default 'public'
)
returns public.world_events language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if event_title is null or char_length(btrim(event_title)) not between 1 and 80 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if coalesce(char_length(event_description), 0) > 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if kind not in ('wedding', 'concert', 'party', 'movie', 'court', 'tournament', 'community', 'private') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode not in ('public', 'friends', 'invite') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if max_people not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if start_time is null or end_time is null or end_time <= start_time or end_time > start_time + interval '12 hours'
     or start_time < now() - interval '5 minutes' or start_time > now() + interval '1 year' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if (select count(*) from public.world_events x where x.owner_id = me and x.status in ('scheduled', 'live')) >= 10 then
    raise exception 'too_many_events' using errcode = 'P0001';
  end if;
  insert into public.world_events (owner_id, title, description, event_type, venue_id, starts_at, ends_at, max_participants, access)
  values (me, btrim(event_title), coalesce(event_description, ''), kind, venue, start_time, end_time, max_people, access_mode)
  returning * into e;
  insert into public.world_event_participants (event_id, user_id, status) values (e.id, me, 'going');
  return e;
end;
$$;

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
    update public.world_event_participants set status = 'declined' where event_id = eid and user_id = me;
    return 'declined';
  end if;
  if e.access = 'invite' and e.owner_id <> me and coalesce(mine.status, '') not in ('invited', 'going') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if coalesce(mine.status, '') <> 'going'
     and (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants then
    raise exception 'event_full' using errcode = 'P0001';
  end if;
  insert into public.world_event_participants (event_id, user_id, status) values (eid, me, 'going')
  on conflict (event_id, user_id) do update set status = 'going';
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, me, e.owner_id) on conflict do nothing;
  end if;
  return 'going';
end;
$$;

create or replace function public.invite_to_event(eid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid and owner_id = me and status in ('scheduled', 'live');
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = me or public.is_blocked_between(me, target) or not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  insert into public.world_event_participants (event_id, user_id, status) values (eid, target, 'invited') on conflict do nothing;
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, target, me) on conflict do nothing;
  end if;
end;
$$;

-- Owner starts the event: this creates its room, invites everyone who said yes, and puts the owner inside.
create or replace function public.start_event(eid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or e.owner_id <> me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status in ('ended', 'cancelled') then raise exception 'not_found' using errcode = 'P0001'; end if;
  if e.status = 'scheduled' and now() < e.starts_at - interval '15 minutes' then raise exception 'too_early' using errcode = 'P0001'; end if;

  if e.room_id is not null and exists (select 1 from public.virtual_rooms r where r.id = e.room_id and r.status <> 'closed') then
    return public._join_room(me, e.room_id, null);
  end if;

  insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, event_id)
  values (e.venue_id, left(e.title, 60), me, e.max_participants,
          case e.access when 'public' then 'public' when 'friends' then 'friends' else 'invite' end, e.id)
  returning id into rid;
  update public.world_events set status = 'live', room_id = rid where id = eid;
  insert into public.room_invites (room_id, user_id, invited_by)
    select rid, p.user_id, me from public.world_event_participants p where p.event_id = eid and p.status in ('going', 'invited')
  on conflict do nothing;
  return public._join_room(me, rid, null);
end;
$$;

create or replace function public.enter_event(eid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid;
  if not found or not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if e.status <> 'live' or e.room_id is null then raise exception 'event_not_live' using errcode = 'P0001'; end if;
  if e.owner_id <> me and not exists (select 1 from public.world_event_participants p where p.event_id = eid and p.user_id = me and p.status in ('going', 'invited'))
     and e.access <> 'public' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return public._join_room(me, e.room_id, null);
end;
$$;

create or replace function public.end_event(eid uuid, cancel boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid and owner_id = me for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.room_id is not null then
    update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = e.room_id and left_at is null;
    update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = e.room_id and status <> 'closed';
  end if;
  update public.world_events set status = case when cancel and status = 'scheduled' then 'cancelled' else 'ended' end where id = eid;
end;
$$;

create or replace function public.list_events(only_mine boolean default false)
returns table (
  id uuid, title text, description text, event_type text, venue_id text, starts_at timestamptz, ends_at timestamptz,
  max_participants integer, access text, status text, room_id uuid, owner_id uuid, owner_username text,
  going_count integer, my_status text
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.title, e.description, e.event_type, e.venue_id, e.starts_at, e.ends_at, e.max_participants, e.access, e.status,
         e.room_id, e.owner_id, pr.username,
         (select count(*)::integer from public.world_event_participants x where x.event_id = e.id and x.status = 'going'),
         (select x.status from public.world_event_participants x where x.event_id = e.id and x.user_id = (select auth.uid()))
    from public.world_events e
    join public.profiles pr on pr.id = e.owner_id
   where (select auth.uid()) is not null
     and e.status in ('scheduled', 'live') and e.ends_at > now() and public.can_see_event(e.id)
     and (not only_mine or exists (select 1 from public.world_event_participants x where x.event_id = e.id and x.user_id = (select auth.uid()) and x.status <> 'declined'))
   order by (e.status = 'live') desc, e.starts_at
   limit 100;
$$;

-- ---------------------------------------------------------------------------
-- Realtime: private channels `room:<id>` and the tables whose (low-frequency) changes the app listens to
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists room_channel_receive on realtime.messages';
    execute $p$create policy room_channel_receive on realtime.messages for select to authenticated
      using (public.can_use_room_channel((select realtime.topic())))$p$;
    execute 'drop policy if exists room_channel_send on realtime.messages';
    execute $p$create policy room_channel_send on realtime.messages for insert to authenticated
      with check (public.can_use_room_channel((select realtime.topic())))$p$;
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    -- Chat and lobby/membership changes only. Movement is NEVER written to tables.
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_messages') then
      alter publication supabase_realtime add table public.room_messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_participants') then
      alter publication supabase_realtime add table public.room_participants;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'virtual_rooms') then
      alter publication supabase_realtime add table public.virtual_rooms;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Grants: read-only tables, column-level where a column is secret; functions for signed-in users only
-- ---------------------------------------------------------------------------

revoke all on public.virtual_rooms, public.room_participants, public.room_moderators, public.room_bans, public.room_invites,
  public.room_messages, public.world_events, public.world_event_participants from anon, authenticated, public;

grant select (id, venue_id, name, host_id, max_capacity, access, status, event_id, settings, created_at, updated_at, closed_at)
  on public.virtual_rooms to authenticated;
grant select (id, room_id, user_id, joined_at, last_seen_at, left_at, left_reason, muted_until) on public.room_participants to authenticated;
grant select on public.room_moderators, public.room_bans, public.room_invites, public.room_messages,
  public.world_events, public.world_event_participants to authenticated;

revoke execute on function
  public.room_stale_after(), public.in_room(uuid, uuid), public.is_room_staff(uuid, uuid), public.is_invited(uuid, uuid),
  public.can_see_room(uuid), public.can_use_room_channel(text), public.can_see_event(uuid),
  public._reconcile_room(uuid), public._room_state(uuid, uuid), public._join_room(uuid, uuid, text),
  public._assert_can_moderate(uuid, uuid, uuid)
  from public, anon, authenticated;
-- Policies and Realtime run as the caller and call these, so the policy-facing helpers stay executable.
grant execute on function public.in_room(uuid, uuid), public.is_room_staff(uuid, uuid), public.is_invited(uuid, uuid),
  public.can_see_room(uuid), public.can_use_room_channel(text), public.can_see_event(uuid), public.room_stale_after()
  to authenticated;

revoke execute on function
  public.create_room(text, text, integer, text, text, jsonb), public.join_room(uuid, text), public.quick_join(text, integer, text),
  public.leave_room(uuid), public.heartbeat_room(uuid, uuid), public.list_rooms(text), public.list_room_participants(uuid),
  public.list_room_avatars(uuid), public.update_room(uuid, text, integer, text, text, text), public.close_room(uuid),
  public.kick_user(uuid, uuid), public.ban_user(uuid, uuid), public.unban_user(uuid, uuid), public.mute_user(uuid, uuid, integer),
  public.set_moderator(uuid, uuid, boolean), public.invite_to_room(uuid, uuid), public.post_message(uuid, text),
  public.delete_message(bigint), public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text),
  public.rsvp_event(uuid, boolean), public.invite_to_event(uuid, uuid), public.start_event(uuid), public.enter_event(uuid),
  public.end_event(uuid, boolean), public.list_events(boolean)
  from public, anon;
grant execute on function
  public.create_room(text, text, integer, text, text, jsonb), public.join_room(uuid, text), public.quick_join(text, integer, text),
  public.leave_room(uuid), public.heartbeat_room(uuid, uuid), public.list_rooms(text), public.list_room_participants(uuid),
  public.list_room_avatars(uuid), public.update_room(uuid, text, integer, text, text, text), public.close_room(uuid),
  public.kick_user(uuid, uuid), public.ban_user(uuid, uuid), public.unban_user(uuid, uuid), public.mute_user(uuid, uuid, integer),
  public.set_moderator(uuid, uuid, boolean), public.invite_to_room(uuid, uuid), public.post_message(uuid, text),
  public.delete_message(bigint), public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text),
  public.rsvp_event(uuid, boolean), public.invite_to_event(uuid, uuid), public.start_event(uuid), public.enter_event(uuid),
  public.end_event(uuid, boolean), public.list_events(boolean)
  to authenticated;
