-- Phase 7 continuation: game tables inside a virtual venue room, and game rooms shared into a chat.
--
-- Additive only. Builds on 20260901000000_games_phase7.sql (game engine), 20260401000000_phase4_realtime_world.sql
-- (virtual rooms) and 20260601000000_chat_core.sql (messages). No existing table is recreated; the only existing function
-- whose body changes is _game_room_json (it now also returns venue_room_id, to joined participants only).
--
--  * Venue: game_rooms.venue_room_id links a game room to the virtual room it was opened in. Only someone who is in that
--    virtual room right now (public.in_room: heartbeat lease) can open a table there, list its tables or join one. The game
--    itself runs in the same engine and tables as every other room: venue state and game state stay separate.
--  * Chat: a new message type 'game_invite' (content = room name, metadata = {room_id, game_id}). Only a joined participant
--    of a waiting room can share it, only into a direct or group conversation they may post in. Joining from a chat card
--    goes through game_join_from_chat(message id): the server checks that the caller can read that conversation, that
--    the message is a live game invite, and the same room rules as an invitation (friendship with the sharer, or a public
--    room, or a friends room of a friend), then the existing _game_join. The room id or name in a message grants nothing.
--
-- Rollback: supabase/rollback/20261001000000_games_venue_chat.down.sql. Verification: supabase/verification/local_games_integration.py
-- (throwaway Postgres) and live_games_integration.py (real project, independent users).

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------

alter table public.game_rooms add column if not exists venue_room_id uuid references public.virtual_rooms (id) on delete set null;
create index if not exists game_rooms_venue_idx on public.game_rooms (venue_room_id, status) where venue_room_id is not null;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('game_venue_tables', 6,    0, 'open game rooms (waiting or playing) linked to one venue room at once'),
  ('game_chat_share',  20, 3600, 'game rooms shared into chats per user per hour')
on conflict (action) do nothing;

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check
  check (type in ('text', 'image', 'video', 'audio', 'file', 'system', 'game_invite'));
alter table public.messages drop constraint if exists messages_game_invite_has_room;
alter table public.messages add constraint messages_game_invite_has_room
  check (type <> 'game_invite' or deleted_at is not null or (metadata ? 'room_id' and metadata ? 'game_id'));  -- delete_chat_message wipes metadata
create index if not exists messages_game_invite_room_idx on public.messages ((metadata ->> 'room_id')) where type = 'game_invite';

-- ---------------------------------------------------------------------------
-- Room JSON: venue_room_id for joined participants (like the join code), so the room screen can lead back to the venue.
-- ---------------------------------------------------------------------------

create or replace function public._game_room_json(r public.game_rooms, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'game_id', r.game_id, 'name', r.name, 'visibility', r.visibility, 'status', r.status,
    'host', public._game_profile(r.host_id), 'host_id', r.host_id,
    'min_players', r.min_players, 'max_players', r.max_players, 'allow_spectators', r.allow_spectators,
    'settings', r.settings, 'source', r.source, 'created_at', r.created_at,
    'players', (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player'),
    -- The code is a join secret: only for people already in the room.
    'code', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.code end,
    'venue_room_id', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.venue_room_id end
  );
$$;

-- ---------------------------------------------------------------------------
-- Venue tables
-- ---------------------------------------------------------------------------

-- Raises unless the virtual room is open and the user is in it right now (heartbeat lease, see public.in_room).
create or replace function public._game_venue_check(vrid uuid, uid uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if vrid is null or not exists (select 1 from public.virtual_rooms v where v.id = vrid and v.status <> 'closed') then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if not public.in_room(vrid, uid) then raise exception 'not_in_venue' using errcode = 'P0001'; end if;
end;
$$;

-- Open a game table in the venue room I am in. The room is created by the unchanged game_create_room (same validation,
-- rate limit and active-room limit), then linked. Default visibility 'private': it is found through the venue, not the lobby.
create or replace function public.game_create_venue_room(venue_room uuid, game text, room_name text, room_visibility text default 'private',
                                                         max_people integer default null, room_settings jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  rid uuid;
begin
  perform public._game_venue_check(venue_room, me);
  -- One table at a time per venue room, so the cap below holds when two people open tables at the same moment.
  perform pg_advisory_xact_lock(hashtextextended('game_venue:' || venue_room::text, 0));
  if (select count(*) from public.game_rooms r where r.venue_room_id = venue_room and r.status in ('waiting', 'in_progress'))
     >= public._limit('game_venue_tables') then
    raise exception 'venue_tables_full' using errcode = 'P0001';
  end if;
  rid := public.game_create_room(game, room_name, coalesce(room_visibility, 'private'), max_people, null, coalesce(room_settings, '{}'::jsonb), false);
  update public.game_rooms set venue_room_id = venue_room where id = rid;
  return rid;
end;
$$;

-- The open tables of the venue room I am in (waiting or playing). The code is only in it for tables I joined.
create or replace function public.game_venue_rooms(venue_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  perform public._game_venue_check(venue_room, me);
  update public.game_rooms set status = 'expired', updated_at = now()
   where venue_room_id = venue_room and status = 'waiting' and last_activity_at < now() - interval '2 hours';
  return (select coalesce(jsonb_agg(public._game_room_json(r, me) order by r.created_at desc), '[]'::jsonb)
          from public.game_rooms r
          where r.venue_room_id = venue_room and r.status in ('waiting', 'in_progress')
            and not public.is_blocked_between(r.host_id, me));
end;
$$;

-- Join a table of the venue room I am in. Same rules as any join (_game_join: blocks, kicked, full, started, active-room limit).
create or replace function public.game_join_venue_room(room uuid, as_spectator boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  v  uuid;
begin
  perform public._check_rate('game_join');
  select r.venue_room_id into v from public.game_rooms r where r.id = room;
  if v is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._game_venue_check(v, me);
  return public._game_join(room, me, coalesce(as_spectator, false), true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Chat sharing
-- ---------------------------------------------------------------------------

-- Share a waiting room I am in into a direct or group conversation I may post in. Same posting checks and message limits
-- as send_message; client_id makes a retry return the stored message.
create or replace function public.game_share_to_chat(room uuid, cid uuid, client_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  ctype text;
  r     public.game_rooms;
  m     public.messages;
begin
  select c.type into ctype from public.conversations c where c.id = cid;
  if ctype is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if ctype not in ('direct', 'group') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not public._can_post(cid, me) then
    if exists (select 1 from public.conversations c where c.id = cid and c.closed_at is not null) then raise exception 'closed' using errcode = 'P0001'; end if;
    if ctype = 'direct' and public.is_blocked_between(me, public._other_member(cid, me)) then raise exception 'blocked' using errcode = 'P0001'; end if;
    if exists (select 1 from public.conversation_members x where x.conversation_id = cid and x.user_id = me and x.muted_until > now()) then raise exception 'muted' using errcode = 'P0001'; end if;
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  if client_id is not null then
    select * into m from public.messages x where x.id = client_id;
    if found then
      if m.sender_id = me and m.conversation_id = cid and m.type = 'game_invite' then return public._message_json(m); end if;
      raise exception 'conflict' using errcode = 'P0001';
    end if;
  end if;

  select * into r from public.game_rooms x where x.id = room;
  if not found or not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if r.status = 'in_progress' then raise exception 'game_in_progress' using errcode = 'P0001'; end if;
  if r.status <> 'waiting' then raise exception 'room_closed' using errcode = 'P0001'; end if;

  if (select count(*) from public.messages x where x.sender_id = me and x.created_at > now() - interval '10 seconds') >= public._limit('message_burst')
     or (select count(*) from public.messages x where x.sender_id = me and x.created_at > now() - interval '60 seconds') >= public._limit('message_minute') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  perform public._check_rate('game_chat_share');

  insert into public.messages (id, conversation_id, sender_id, type, content, metadata)
  values (coalesce(client_id, gen_random_uuid()), cid, me, 'game_invite', r.name, jsonb_build_object('room_id', r.id, 'game_id', r.game_id))
  returning * into m;
  update public.game_rooms set last_activity_at = now() where id = r.id;
  return public._message_json(m);
end;
$$;

-- What a reader of a game-invite message may know about the room, and whether they may join it now.
-- state: open | joined | full | in_progress | closed | expired | not_allowed | unavailable. Raises not_found when the caller
-- cannot read the message or it is not a live game invite. Never returns the join code, settings or the participant list.
create or replace function public._game_chat_invite(mid uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m       public.messages;
  r       public.game_rooms;
  players integer;
  st      text;
  mine    public.game_room_participants;
begin
  select * into m from public.messages x where x.id = mid;
  if not found or m.type <> 'game_invite' or m.deleted_at is not null or me is null or not public._can_read(m.conversation_id, me) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select * into r from public.game_rooms x where x.id = public.try_uuid(m.metadata ->> 'room_id');
  if not found or m.sender_id is null or public.is_blocked_between(r.host_id, me) or public.is_blocked_between(m.sender_id, me) then
    return jsonb_build_object('message_id', m.id, 'state', 'unavailable', 'game_id', m.metadata ->> 'game_id');
  end if;
  select count(*) into players from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player';
  select * into mine from public.game_room_participants p where p.room_id = r.id and p.user_id = me;
  st := case
    when mine.status = 'joined' then 'joined'
    when r.status = 'in_progress' then 'in_progress'
    when r.status <> 'waiting' then 'closed'
    when mine.status = 'kicked' then 'not_allowed'
    when not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = m.sender_id and p.status = 'joined') then 'expired'
    when not (r.visibility = 'public' or (r.visibility = 'friends' and public.are_friends(r.host_id, me)) or public.are_friends(m.sender_id, me)) then 'not_allowed'
    when players >= r.max_players then 'full'
    else 'open'
  end;
  return jsonb_build_object(
    'message_id', m.id, 'state', st, 'room_id', r.id, 'game_id', r.game_id, 'room_name', r.name, 'status', r.status,
    'players', players, 'max_players', r.max_players, 'sender', public._game_profile(m.sender_id));
end;
$$;

create or replace function public.game_chat_invite(message uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return public._game_chat_invite(message, public._game_me());
end;
$$;

-- Join from a chat card. The checks of _game_chat_invite, then the unchanged _game_join under the room lock.
create or replace function public.game_join_from_chat(message uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  j  jsonb;
  st text;
begin
  perform public._check_rate('game_join');
  j := public._game_chat_invite(message, me);
  st := j ->> 'state';
  if st = 'joined' then return (j ->> 'room_id')::uuid; end if;
  if st = 'full' then raise exception 'room_full' using errcode = 'P0001'; end if;
  if st = 'in_progress' then raise exception 'game_in_progress' using errcode = 'P0001'; end if;
  if st = 'closed' then raise exception 'room_closed' using errcode = 'P0001'; end if;
  if st = 'expired' then raise exception 'invitation_expired' using errcode = 'P0001'; end if;
  if st = 'not_allowed' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if st <> 'open' then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._game_join((j ->> 'room_id')::uuid, me, false, true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: internal helpers for nobody, entry points for signed-in users only.
-- ---------------------------------------------------------------------------

revoke execute on function
  public._game_venue_check(uuid, uuid), public._game_chat_invite(uuid, uuid)
from public, anon, authenticated;

revoke execute on function
  public.game_create_venue_room(uuid, text, text, text, integer, jsonb), public.game_venue_rooms(uuid), public.game_join_venue_room(uuid, boolean),
  public.game_share_to_chat(uuid, uuid, uuid), public.game_chat_invite(uuid), public.game_join_from_chat(uuid)
from public, anon;

grant execute on function
  public.game_create_venue_room(uuid, text, text, text, integer, jsonb), public.game_venue_rooms(uuid), public.game_join_venue_room(uuid, boolean),
  public.game_share_to_chat(uuid, uuid, uuid), public.game_chat_invite(uuid), public.game_join_from_chat(uuid)
to authenticated;
