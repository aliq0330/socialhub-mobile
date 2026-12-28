-- Rooms that people open and run themselves (docs/PLACES.md §2, docs/VOICE.md §9). The open rooms that belonged to nobody are gone.
--  * Opening is free for three hours; coins are asked for a password and for more time. A room one paid for stays until its time is over, as before.
--  * The owner and at most two helpers keep order. The owner goes: a helper takes over; nobody there: the room closes after three minutes.
--  * Talking happens from two to eight seats at the top of the screen (they are no chairs). Everybody else listens. A home (up to eight people) has no
--    seats: there everybody talks.
--  * Whoever finds no place, or does not want to be seen, watches (`room_participants.watching`): hears, writes, sends emotes; no table, no seat, no body
--    in the room. The others see how many watch, and their names on a tap.
-- Every change of the seats bumps `virtual_rooms.rev` and sends the hint `place` / `seats` on the room's topic. Safe to run twice.
-- Rollback: supabase/rollback/20270224000000_hosted_rooms.down.sql

alter table public.virtual_rooms add column if not exists seats smallint not null default 8 check (seats between 0 and 8);
alter table public.virtual_rooms add column if not exists seat_free boolean not null default true;
alter table public.virtual_rooms add column if not exists seats_locked smallint[] not null default '{}';
alter table public.virtual_rooms add column if not exists hush boolean not null default false;
alter table public.virtual_rooms add column if not exists watch_max smallint not null default 0 check (watch_max between 0 and 60);
alter table public.virtual_rooms add column if not exists watch_on boolean not null default true;
alter table public.virtual_rooms add column if not exists watch_chat boolean not null default true;
-- coins were paid for this room: it waits for its owner until its time is over
alter table public.virtual_rooms add column if not exists paid boolean not null default false;
-- nobody who runs the room is here since then
alter table public.virtual_rooms add column if not exists alone_at timestamptz;
alter table public.virtual_rooms add column if not exists rev integer not null default 0;
create index if not exists virtual_rooms_alone_idx on public.virtual_rooms (alone_at) where alone_at is not null and status <> 'closed';

alter table public.room_participants add column if not exists watching boolean not null default false;
alter table public.room_participants add column if not exists seat smallint check (seat between 1 and 8);
alter table public.room_participants add column if not exists seat_muted boolean not null default false;
-- given by the house, not chosen (the DJ): it goes when the turn is over
alter table public.room_participants add column if not exists seat_auto boolean not null default false;
alter table public.room_participants add column if not exists hand_at timestamptz;
create unique index if not exists room_participants_seat_idx on public.room_participants (room_id, seat) where left_at is null and seat is not null;
alter table public.room_participants drop constraint if exists room_participants_left_reason_check;
alter table public.room_participants add constraint room_participants_left_reason_check check (left_reason in ('left', 'timeout', 'kicked', 'banned', 'moved', 'room_closed', 'watch_off'));

-- How many fit where. seats: what a new room starts with (0 = everybody talks).
alter table public.venue_doors add column if not exists room_max smallint;
alter table public.venue_doors add column if not exists watch_max smallint not null default 0;
alter table public.venue_doors add column if not exists seats smallint not null default 8;
insert into public.venue_doors (venue_id, open, title) values ('my-home', true, 'Ev') on conflict (venue_id) do nothing;
update public.venue_doors d set room_max = v.a, watch_max = v.b, seats = v.c
  from (values ('cafe', 12, 28, 8), ('game-arcade', 16, 34, 8), ('nightclub', 16, 34, 6), ('cinema-hall', 20, 30, 4), ('wedding-registry-office', 20, 30, 8), ('home', 8, 0, 0), ('my-home', 8, 0, 0)) as v(id, a, b, c)
 where d.venue_id = v.id;

-- Somebody who wants to hear when a place gets free.
create table if not exists public.room_waits (
  room_id    uuid not null references public.virtual_rooms(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_waits_user_idx on public.room_waits (user_id);
alter table public.room_waits enable row level security;
revoke all on public.room_waits from anon, authenticated;

insert into public.place_prices (id, price, note) values ('room_password', 100, 'a password for a room') on conflict (id) do nothing;
insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('room_seat', 60, 60, 'seat actions in rooms per user per minute'),
  ('room_wait', 20, 600, 'waiting for a place per user per 10 minutes'),
  ('crew_chat', 20, 60, 'messages in a game group per user per minute')
on conflict (action) do nothing;

-- ------------------------------------------------------------------ a new room gets the numbers of its venue
create or replace function public._room_shape() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.venue_doors;
begin
  select * into d from public.venue_doors x where x.venue_id = new.venue_id;
  if not found or d.room_max is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.kind in ('private', 'wedding') and new.event_id is null then new.max_capacity := least(new.max_capacity, greatest(d.room_max, old.max_capacity)); end if;
    return new;
  end if;
  if new.event_id is not null then return new; end if; -- an event has its own numbers
  new.max_capacity := least(new.max_capacity, d.room_max);
  new.watch_max := d.watch_max;
  if d.seats = 0 or new.kind = 'wedding' then new.seats := d.seats; end if;
  return new;
end;
$$;
drop trigger if exists virtual_rooms_shape on public.virtual_rooms;
create trigger virtual_rooms_shape before insert or update of max_capacity on public.virtual_rooms for each row execute function public._room_shape();

-- ------------------------------------------------------------------ seats
create or replace function public._room_changed(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.virtual_rooms set rev = rev + 1 where id = rid;
  -- The whole row goes with the hint: fifty phones need not come and ask for it.
  perform public._place_emit(rid, 'seats', jsonb_build_object('now', public._room_seats_json(rid, null) - 'me'));
end;
$$;

-- The two who marry and their witnesses: seats 1 to 4 of a wedding are theirs.
create or replace function public._wedding_seat(rid uuid, uid uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select case uid when c.a then 1 when c.b then 2 when w.witness_1 then 3 when w.witness_2 then 4 end::smallint
    from public.weddings w join public.couples c on c.id = w.couple_id where w.room_id = rid order by w.starts_at desc limit 1;
$$;

-- For whom a seat is kept: the first one is the owner's, at a wedding the first four are the party's. Null: for anybody.
create or replace function public._seat_mine(r public.virtual_rooms, uid uuid, n integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when r.kind = 'wedding' then n > 4 or public._wedding_seat(r.id, uid) = n else n > 1 or r.host_id = uid end;
$$;

-- The first free seat for this person, or null.
create or replace function public._seat_free(r public.virtual_rooms, uid uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select n::smallint from generate_series(1, r.seats) n
   where not (n = any (r.seats_locked) and r.host_id is distinct from uid) and public._seat_mine(r, uid, n)
     and not exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.seat = n)
   order by (r.kind = 'wedding' and n > 4), n limit 1;
$$;

-- What belongs to a role comes by itself: the owner's seat, the seats of the wedding party.
create or replace function public._seat_greet(rid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.virtual_rooms; n smallint;
begin
  select * into r from public.virtual_rooms where id = rid;
  if r.seats = 0 then return; end if;
  n := case when r.kind = 'wedding' then public._wedding_seat(rid, uid) when r.host_id = uid then 1 end;
  if n is null or exists (select 1 from public.room_participants p where p.room_id = rid and p.left_at is null and (p.seat = n or (p.user_id = uid and (p.watching or p.seat = n)))) then return; end if;
  update public.room_participants set seat = n, seat_muted = false, seat_auto = false, hand_at = null where room_id = rid and user_id = uid and left_at is null;
  if found then perform public._room_changed(rid); end if;
end;
$$;

-- Who may be heard in a room; null = everybody (a home). The voice server asks (docs/VOICE.md).
create or replace function public._room_talkers(rid uuid) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare r public.virtual_rooms; ceremony boolean := false; res uuid[];
begin
  select * into r from public.virtual_rooms where id = rid;
  if r.seats = 0 then return null; end if;
  if r.hush then return '{}'; end if;
  if r.kind = 'wedding' then
    ceremony := exists (select 1 from public.weddings w where w.room_id = rid and w.step not in ('gather', 'party'));
  end if;
  select coalesce(array_agg(p.user_id order by p.seat), '{}') into res from public.room_participants p
   where p.room_id = rid and p.left_at is null and not p.watching and p.seat is not null and not p.seat_muted
     and p.last_seen_at > now() - public.room_stale_after() and (p.muted_until is null or p.muted_until <= now())
     and (not ceremony or p.seat <= 4);
  return res;
end;
$$;

create or replace function public._room_seats_json(rid uuid, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rev', r.rev, 'seats', r.seats, 'free', r.seat_free, 'locked', to_jsonb(r.seats_locked), 'hush', r.hush, 'cap', r.max_capacity, 'owner', r.owner_id, 'host', r.host_id,
    'watch', jsonb_build_object('on', r.watch_on, 'max', r.watch_max, 'chat', r.watch_chat),
    'inside', (select count(*) from public.room_participants p where p.room_id = rid and p.left_at is null and not p.watching),
    'watchers', (select count(*) from public.room_participants p where p.room_id = rid and p.left_at is null and p.watching),
    'ceremony', r.kind = 'wedding' and exists (select 1 from public.weddings w where w.room_id = rid and w.step not in ('gather', 'party')),
    'helpers', (select coalesce(jsonb_agg(m.user_id order by m.created_at), '[]'::jsonb) from public.room_moderators m where m.room_id = rid),
    'me', (select jsonb_build_object('watching', p.watching, 'seat', p.seat, 'muted', p.seat_muted or (p.muted_until is not null and p.muted_until > now()), 'hand', p.hand_at is not null)
             from public.room_participants p where p.room_id = rid and p.user_id = me and p.left_at is null),
    'seated', (select coalesce(jsonb_agg(public._person_json(p.user_id) || jsonb_build_object('n', p.seat, 'muted', p.seat_muted or (p.muted_until is not null and p.muted_until > now())) order by p.seat), '[]'::jsonb)
                 from public.room_participants p where p.room_id = rid and p.left_at is null and p.seat is not null),
    'hands', (select coalesce(jsonb_agg(public._person_json(p.user_id) order by p.hand_at), '[]'::jsonb) from public.room_participants p where p.room_id = rid and p.left_at is null and p.hand_at is not null))
    from public.virtual_rooms r where r.id = rid;
$$;

create or replace function public.room_seats(rid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._place_me(rid);
begin
  return public._room_seats_json(rid, me);
end;
$$;

-- Everything that is done with the seats. For oneself: take (n or any), leave, ask, unask. For whoever runs the room: give, off, mute, unmute (target), lock, unlock (n).
create or replace function public.room_seat(rid uuid, act text, target uuid default null, n integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._place_me(rid);
  r  public.virtual_rooms;
  p  public.room_participants;
  to_ smallint;
begin
  perform public._check_rate('room_seat');
  select * into r from public.virtual_rooms where id = rid for update;
  if r.seats = 0 then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if act in ('take', 'leave', 'ask', 'unask') then target := me;
  elsif not public.is_room_staff(rid, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if act in ('lock', 'unlock') then
    if n is null or n not between 2 and 8 or r.kind = 'wedding' and n <= 4 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    update public.virtual_rooms set seats_locked = case when act = 'lock' then array_append(array_remove(seats_locked, n::smallint), n::smallint) else array_remove(seats_locked, n::smallint) end where id = rid;
    if act = 'lock' then update public.room_participants set seat = null, seat_muted = false, seat_auto = false where room_id = rid and left_at is null and seat = n and user_id is distinct from r.host_id; end if;
    perform public._room_changed(rid);
    return public._room_seats_json(rid, me);
  end if;
  select * into p from public.room_participants x where x.room_id = rid and x.user_id = target and x.left_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- a helper keeps order among the guests, not over the owner or the other helper
  if act in ('off', 'mute') and target <> me and me is distinct from r.host_id and public.is_room_staff(rid, target) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if act in ('take', 'ask', 'give') then
    if p.watching then raise exception 'watching_only' using errcode = 'P0001'; end if;
    if act <> 'give' then perform public._assert_not_restricted('chat'); end if;
  end if;
  if act = 'ask' then
    if p.seat is null then update public.room_participants set hand_at = coalesce(hand_at, now()) where id = p.id; end if;
  elsif act = 'unask' then
    update public.room_participants set hand_at = null where id = p.id;
  elsif act in ('take', 'give') then
    if act = 'take' and not r.seat_free and not public.is_room_staff(rid, me) and p.seat is null and coalesce(public._wedding_seat(rid, me), 0) = 0 then raise exception 'seat_ask' using errcode = 'P0001'; end if;
    -- moving from one seat to another counts as well: the own one is free for this question
    update public.room_participants set seat = null where id = p.id;
    if n is null then to_ := public._seat_free(r, target);
    elsif n between 1 and r.seats and public._seat_mine(r, target, n) and not (n = any (r.seats_locked) and me is distinct from r.host_id)
      and not exists (select 1 from public.room_participants x where x.room_id = rid and x.left_at is null and x.seat = n) then to_ := n;
    end if;
    if to_ is null then raise exception 'seat_none' using errcode = 'P0001'; end if;
    update public.room_participants set seat = to_, seat_auto = false, seat_muted = case when p.seat is null then false else p.seat_muted end, hand_at = null where id = p.id;
  elsif act in ('leave', 'off') then
    update public.room_participants set seat = null, seat_muted = false, seat_auto = false, hand_at = null where id = p.id;
  elsif act in ('mute', 'unmute') then
    update public.room_participants set seat_muted = act = 'mute' where id = p.id;
  else raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public._room_changed(rid);
  return public._room_seats_json(rid, me);
end;
$$;

-- What the owner sets: how many seats, whether one may simply sit down, spectators and their writing; helpers may silence the seats (a film begins).
create or replace function public.room_set(rid uuid, seats integer default null, free boolean default null, hush boolean default null, watch boolean default null, watch_chat boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(rid); r public.virtual_rooms;
begin
  perform public._check_rate('room_seat');
  select * into r from public.virtual_rooms where id = rid for update;
  if not public.is_room_staff(rid, me) or ((room_set.seats is not null or free is not null or watch is not null or room_set.watch_chat is not null) and r.host_id is distinct from me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if room_set.seats is not null and (room_set.seats not in (2, 4, 6, 8) or r.seats = 0 or r.kind = 'wedding') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- fewer seats: nobody is thrown off, a seat that is left does not come back
  update public.virtual_rooms v set seats = coalesce(room_set.seats, v.seats), seat_free = coalesce(free, v.seat_free), hush = coalesce(room_set.hush, v.hush), watch_on = coalesce(watch, v.watch_on),
         watch_chat = coalesce(room_set.watch_chat, v.watch_chat) where v.id = rid;
  if watch = false then update public.room_participants p set left_at = now(), left_reason = 'watch_off' where p.room_id = rid and p.left_at is null and p.watching; end if;
  perform public._room_changed(rid);
  return public._room_seats_json(rid, me);
end;
$$;

create or replace function public.room_watchers(rid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._place_me(rid);
begin
  return (select coalesce(jsonb_agg(public._person_json(p.user_id) order by p.joined_at), '[]'::jsonb) from public.room_participants p
           where p.room_id = rid and p.left_at is null and p.watching and (p.user_id = me or not public.is_blocked_between(p.user_id, me)));
end;
$$;

-- The DJ can always be heard: a free seat for as long as the turn lasts.
create or replace function public._club_seat() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.virtual_rooms; to_ smallint;
begin
  if new.dj is not distinct from old.dj then return null; end if;
  select * into r from public.virtual_rooms where id = new.room_id;
  if r.seats = 0 then return null; end if;
  update public.room_participants set seat = null, seat_auto = false, seat_muted = false where room_id = r.id and left_at is null and seat_auto and user_id is distinct from new.dj;
  if new.dj is not null then
    to_ := public._seat_free(r, new.dj);
    if to_ is not null then update public.room_participants set seat = to_, seat_auto = true, hand_at = null where room_id = r.id and user_id = new.dj and left_at is null and not watching and seat is null; end if;
  end if;
  perform public._room_changed(r.id);
  return null;
exception when others then return null; -- the music never stops over a seat
end;
$$;
drop trigger if exists club_state_seat on public.club_state;
create trigger club_state_seat after update of dj on public.club_state for each row execute function public._club_seat();

-- Somebody has gone: the seat is free, and those who waited for a place hear of it.
create or replace function public._room_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.virtual_rooms; w uuid; free_ integer;
begin
  if old.left_at is not null or new.left_at is null then return null; end if;
  select * into r from public.virtual_rooms where id = new.room_id;
  if r.id is null or r.status = 'closed' or new.left_reason = 'room_closed' then return null; end if;
  if new.seat is not null or new.hand_at is not null then perform public._room_changed(r.id); end if;
  if exists (select 1 from public.room_waits x where x.room_id = r.id) then
    free_ := r.max_capacity - (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null and not p.watching);
    if r.watch_on then free_ := greatest(free_, r.watch_max - (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null and p.watching)); end if;
    for w in select x.user_id from public.room_waits x where x.room_id = r.id order by x.created_at limit greatest(free_, 0) loop
      delete from public.room_waits x where x.room_id = r.id and x.user_id = w;
      perform public._notify(w, 'room_place', jsonb_build_object('room_id', r.id, 'room_name', r.name, 'venue_id', r.venue_id), 'place:' || r.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
    end loop;
  end if;
  return null;
exception when others then return null; -- leaving never fails over a notice
end;
$$;
drop trigger if exists room_participants_gone on public.room_participants;
create trigger room_participants_gone after update of left_at on public.room_participants for each row execute function public._room_gone();

create or replace function public.room_wait(rid uuid, on_ boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate('room_wait');
  if not coalesce(on_, true) then delete from public.room_waits where room_id = rid and user_id = me; return; end if;
  if not public.can_see_room(rid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  delete from public.room_waits x where x.user_id = me and (x.created_at < now() - interval '3 hours' or (select count(*) from public.room_waits y where y.user_id = me) >= 5);
  insert into public.room_waits (room_id, user_id) values (rid, me) on conflict (room_id, user_id) do update set created_at = now();
end;
$$;

-- ------------------------------------------------------------------ spectators have no body: no table, no queue at the desk
create or replace function public._watching(rid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_participants p where p.room_id = rid and p.user_id = uid and p.left_at is null and p.watching);
$$;
create or replace function public._watching_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if tg_table_name = 'club_queue' then
    if public._watching(new.room_id, new.user_id) then raise exception 'watching_only' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'game_rooms' then
    if new.venue_room_id is not null and (tg_op = 'INSERT' or old.venue_room_id is distinct from new.venue_room_id) and public._watching(new.venue_room_id, new.host_id) then raise exception 'watching_only' using errcode = 'P0001'; end if;
  elsif new.role = 'player' and new.status = 'joined' and (tg_op = 'INSERT' or old.status <> 'joined' or old.role <> 'player') then
    select g.venue_room_id into rid from public.game_rooms g where g.id = new.room_id;
    if rid is not null and public._watching(rid, new.user_id) then raise exception 'watching_only' using errcode = 'P0001'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists club_queue_watching on public.club_queue;
create trigger club_queue_watching before insert on public.club_queue for each row execute function public._watching_guard();
drop trigger if exists game_rooms_watching on public.game_rooms;
create trigger game_rooms_watching before insert or update of venue_room_id on public.game_rooms for each row execute function public._watching_guard();
drop trigger if exists game_room_participants_watching on public.game_room_participants;
create trigger game_room_participants_watching before insert or update of status, role on public.game_room_participants for each row execute function public._watching_guard();

-- Spectators write once in three seconds, and not at all where the owner does not want it.
create or replace function public._watching_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public._watching(new.room_id, new.user_id) then
    if not (select r.watch_chat from public.virtual_rooms r where r.id = new.room_id) then raise exception 'watch_quiet' using errcode = 'P0001'; end if;
    if exists (select 1 from public.room_messages x where x.room_id = new.room_id and x.user_id = new.user_id and x.created_at > now() - interval '3 seconds') then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists room_messages_watching on public.room_messages;
create trigger room_messages_watching before insert on public.room_messages for each row execute function public._watching_chat();

-- ------------------------------------------------------------------ the life of a room
create or replace function public._reconcile_room(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r  public.virtual_rooms;
  nh uuid;
  farewell constant interval := interval '3 minutes';
begin
  update public.room_participants
     set left_at = now(), left_reason = 'timeout'
   where room_id = rid and left_at is null and last_seen_at <= now() - public.room_stale_after();
  perform public._room_clock(rid);

  select * into r from public.virtual_rooms where id = rid;
  if not found or r.status = 'closed' then return; end if;

  if r.host_id is not null and exists (select 1 from public.room_participants p where p.room_id = rid and p.user_id = r.host_id and p.left_at is null and not p.watching) then
    if r.alone_at is not null then
      update public.virtual_rooms set alone_at = null where id = rid;
      perform public._room_changed(rid);
    end if;
    return;
  end if;
  -- being created: nobody has been here yet
  if not exists (select 1 from public.room_participants p where p.room_id = rid) then return; end if;

  -- Prefer a helper; where the room belongs to nobody in particular, or was paid for, also whoever has been here longest.
  select p.user_id into nh
    from public.room_participants p
   where p.room_id = rid and p.left_at is null and not p.watching
     and (r.kind <> 'private' or r.paid or exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id))
   order by exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id) desc, p.joined_at asc
   limit 1;
  if nh is not null then
    update public.virtual_rooms set host_id = nh, alone_at = null, updated_at = now() where id = rid;
    delete from public.room_moderators where room_id = rid and user_id = nh;
    perform public._seat_greet(rid, nh);
    perform public._room_changed(rid);
  elsif r.kind = 'private' and not r.paid then
    if r.alone_at is null then
      update public.virtual_rooms set alone_at = now(), updated_at = now() where id = rid;
      perform public._room_changed(rid);
    elsif r.alone_at <= now() - farewell then perform public._shut_room(rid);
    end if;
  elsif r.kind in ('private', 'wedding') and r.expires_at > now() then
    -- paid for and empty: it waits for its owner
    update public.virtual_rooms set host_id = owner_id, updated_at = now() where id = rid and host_id is distinct from owner_id;
  elsif not exists (select 1 from public.room_participants p where p.room_id = rid and p.left_at is null and not p.watching) then
    perform public._shut_room(rid);
  end if;
end;
$$;

-- The owner runs the room again as soon as they are back; whoever looked after it goes on helping.
create or replace function public._room_owner_back() returns trigger
language plpgsql security definer set search_path = '' as $$
declare was uuid;
begin
  if new.watching then return null; end if;
  select r.host_id into was from public.virtual_rooms r where r.id = new.room_id and r.kind in ('private', 'wedding') and r.owner_id = new.user_id;
  if not found then return null; end if;
  if was is distinct from new.user_id then
    update public.virtual_rooms set host_id = new.user_id, updated_at = now() where id = new.room_id;
    delete from public.room_moderators m where m.room_id = new.room_id and m.user_id = new.user_id;
    if was is not null and public.in_room(new.room_id, was) and (select count(*) from public.room_moderators m where m.room_id = new.room_id) < 2 then
      insert into public.room_moderators (room_id, user_id, granted_by) values (new.room_id, was, new.user_id) on conflict do nothing;
    end if;
    -- the first seat is the owner's
    update public.room_participants p set seat = public._seat_free(r, p.user_id) from public.virtual_rooms r where r.id = new.room_id and r.kind = 'private' and p.room_id = r.id and p.left_at is null and p.seat = 1 and p.user_id <> new.user_id;
  end if;
  update public.virtual_rooms set alone_at = null where id = new.room_id and alone_at is not null;
  return null;
end;
$$;
drop trigger if exists room_participants_owner on public.room_participants;
create trigger room_participants_owner after insert or update of watching on public.room_participants for each row execute function public._room_owner_back();

create or replace function public._sweep_rooms(venue text) returns void
language plpgsql security definer set search_path = '' as $$
declare rr record;
begin
  for rr in
    select r.id from public.virtual_rooms r where r.status <> 'closed' and ((r.expires_at is not null and r.expires_at <= now()) or r.alone_at <= now() - interval '3 minutes') and (venue is null or r.venue_id = venue)
    union
    select distinct p.room_id from public.room_participants p join public.virtual_rooms r on r.id = p.room_id
     where p.left_at is null and p.last_seen_at <= now() - public.room_stale_after() and r.status <> 'closed' and (venue is null or r.venue_id = venue)
    limit 200
  loop
    perform public._reconcile_room(rr.id);
  end loop;
end;
$$;

create or replace function public._room_state(rid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('room_id', r.id, 'host_id', r.host_id, 'status', r.status, 'session_id', p.session_id, 'joined_at', p.joined_at, 'watching', p.watching)
  from public.virtual_rooms r
  join public.room_participants p on p.room_id = r.id and p.user_id = uid and p.left_at is null
  where r.id = rid;
$$;

-- The one place a user enters a room, with a body or as a spectator. Everything is checked BEFORE the user leaves their current room, in one transaction.
create or replace function public._enter_room(me uuid, rid uuid, pw text, watch boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r        public.virtual_rooms;
  existing public.room_participants;
  live     integer;
  kept     integer := 0;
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

  select * into existing from public.room_participants p where p.room_id = rid and p.user_id = me and p.left_at is null;
  -- Already here (reconnect, or a second device): a NEW session; the old one is refused from now on.
  if existing.id is not null and (watch is null or existing.watching = watch) then
    update public.room_participants set session_id = gen_random_uuid(), last_seen_at = now() where id = existing.id;
    return public._room_state(rid, me);
  end if;
  watch := coalesce(watch, false);

  staff := public.is_room_staff(rid, me);
  invited := public.is_invited(rid, me);
  if not staff and existing.id is null then
    if public.is_blocked_between(me, r.host_id) or public.is_blocked_between(me, r.owner_id) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.status = 'locked' and not invited then raise exception 'room_locked' using errcode = 'P0001'; end if;
    if r.access = 'friends' and not (invited or public.are_friends(r.host_id, me)) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.access = 'invite' and not invited then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.access = 'password' and not invited then
      if pw is null or pw = '' then raise exception 'password_required' using errcode = 'P0001'; end if;
      if extensions.crypt(pw, r.password_hash) <> r.password_hash then raise exception 'wrong_password' using errcode = 'P0001'; end if;
    end if;
  end if;

  select count(*) into live from public.room_participants p where p.room_id = rid and p.left_at is null and p.watching = watch;
  if watch then
    if not r.watch_on or r.watch_max = 0 then raise exception 'watch_off' using errcode = 'P0001'; end if;
    if live >= r.watch_max then raise exception 'watch_full' using errcode = 'P0001'; end if;
  else
    -- At a wedding the places of those who were invited are kept for them; everybody else sees it as a spectator when it gets crowded.
    if r.kind = 'wedding' then
      select count(*) into kept from (
        select unnest(array[c.a, c.b, w.witness_1, w.witness_2]) as u from public.weddings w join public.couples c on c.id = w.couple_id where w.room_id = rid
        union select g.user_id from public.wedding_guests g join public.weddings w on w.id = g.wedding_id where w.room_id = rid) x
       where x.u is not null and not exists (select 1 from public.room_participants p where p.room_id = rid and p.user_id = x.u and p.left_at is null and not p.watching);
      if public._wedding_seat(rid, me) is not null or exists (select 1 from public.wedding_guests g join public.weddings w on w.id = g.wedding_id where w.room_id = rid and g.user_id = me) then kept := 0; end if;
      -- the party itself always gets in
      if public._wedding_seat(rid, me) is not null then live := least(live, r.max_capacity - 1); end if;
    end if;
    if live + kept >= r.max_capacity then raise exception 'room_full' using errcode = 'P0001'; end if;
  end if;

  delete from public.room_waits x where x.room_id = rid and x.user_id = me;
  if existing.id is not null then
    -- from the spectators into the room, or back
    update public.room_participants set watching = watch, seat = null, seat_muted = false, seat_auto = false, hand_at = null, session_id = gen_random_uuid(), last_seen_at = now(), joined_at = clock_timestamp() where id = existing.id;
    perform public._reconcile_room(rid);
    perform public._room_changed(rid);
  else
    -- Only now leave whatever room the user was in.
    for old in select p.id, p.room_id from public.room_participants p where p.user_id = me and p.left_at is null loop
      update public.room_participants set left_at = now(), left_reason = 'moved' where id = old.id;
      perform public._reconcile_room(old.room_id);
    end loop;
    insert into public.room_participants (room_id, user_id, watching) values (rid, me, watch);
  end if;
  if not watch then perform public._seat_greet(rid, me); end if;
  return public._room_state(rid, me);
end;
$$;

-- Older callers (homes, events, weddings, `join_room`): a second device finds the room as it was.
create or replace function public._join_room(me uuid, rid uuid, pw text) returns jsonb
language sql security definer set search_path = '' as $$ select public._enter_room(me, rid, pw, null); $$;

create or replace function public.enter_room(rid uuid, room_password text default null, watch boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return public._enter_room(me, rid, room_password, coalesce(watch, false));
end;
$$;

create or replace function public._room_time(rid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', r.kind, 'number', r.number, 'expires_at', r.expires_at, 'closing_at', r.closing_at, 'alone_at', r.alone_at, 'now', now()) from public.virtual_rooms r where r.id = rid;
$$;

create or replace function public.heartbeat_room(rid uuid, session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  p  public.room_participants;
  r  public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into p from public.room_participants where room_id = rid and user_id = me order by left_at desc nulls first, joined_at desc limit 1;
  if not found then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  if p.left_at is not null then
    raise exception '%', case p.left_reason
      when 'kicked' then 'removed' when 'banned' then 'removed' when 'watch_off' then 'watch_off'
      when 'room_closed' then 'room_closed' when 'moved' then 'moved'
      when 'timeout' then 'timed_out' else 'not_in_room' end using errcode = 'P0001';
  end if;
  if p.session_id <> session then raise exception 'session_replaced' using errcode = 'P0001'; end if;

  update public.room_participants set last_seen_at = now() where id = p.id;
  perform public._reconcile_room(rid);
  select * into r from public.virtual_rooms where id = rid;
  return jsonb_build_object(
    'status', r.status, 'host_id', r.host_id, 'muted_until', p.muted_until, 'rev', r.rev,
    'participants', (select count(*) from public.room_participants x where x.room_id = rid and x.left_at is null and not x.watching),
    'watchers', (select count(*) from public.room_participants x where x.room_id = rid and x.left_at is null and x.watching)
  ) || public._room_time(rid);
end;
$$;

-- Who is in the room with a body; spectators have their own list (`room_watchers`).
create or replace function public.list_room_participants(rid uuid)
returns table (user_id uuid, username text, display_name text, avatar_url text, joined_at timestamptz, is_host boolean, is_moderator boolean, muted boolean)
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
     where p.room_id = rid and p.left_at is null and not p.watching
       and (p.user_id = me or not public.is_blocked_between(p.user_id, me))
     order by p.joined_at;
end;
$$;

-- ------------------------------------------------------------------ opening
create or replace function public._open_hosted(me uuid, venue text, room_name text, access_mode text, room_password text, seats_ integer, free_ boolean, watch_ boolean, key uuid, expected integer, room_settings jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare rid uuid; old public.virtual_rooms; d public.venue_doors;
begin
  if room_name is null or char_length(btrim(room_name)) not between 1 and 60 or key is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode is null or access_mode not in ('public', 'friends', 'invite', 'password') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode = 'password' and (room_password is null or char_length(room_password) not between 4 and 64) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if jsonb_typeof(coalesce(room_settings, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if seats_ is not null and seats_ not in (2, 4, 6, 8) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._venue_open(venue);
  select * into d from public.venue_doors x where x.venue_id = venue;

  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  -- the answer was lost: the room is there
  select r.id into rid from public.virtual_rooms r where r.request = key and r.owner_id = me and r.status <> 'closed';
  if rid is not null then return public._join_room(me, rid, room_password); end if;
  -- One room per person. The old one goes to whoever runs it now, or closes; one that was paid for has to be closed by its owner.
  for old in select * from public.virtual_rooms r where r.owner_id = me and r.kind = 'private' and r.status <> 'closed' order by r.id loop
    perform public._reconcile_room(old.id);
    select * into old from public.virtual_rooms r where r.id = old.id;
    continue when old.status = 'closed';
    if old.paid or (old.host_id = me and public.in_room(old.id, me)) then raise exception 'too_many_rooms' using errcode = 'P0001'; end if;
    if old.host_id is distinct from me and public.in_room(old.id, old.host_id) then update public.virtual_rooms set owner_id = old.host_id where id = old.id;
    else perform public._shut_room(old.id); end if;
  end loop;
  if access_mode = 'password' then perform public._place_pay(me, 'room_password', expected, 'room:' || key::text, jsonb_build_object('venue', venue)); end if;
  insert into public.virtual_rooms (venue_id, name, host_id, owner_id, max_capacity, access, password_hash, settings, kind, expires_at, request, seats, seat_free, watch_on, paid)
  values (venue, btrim(room_name), me, me, coalesce(d.room_max, 20), access_mode,
          case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end,
          coalesce(room_settings, '{}'::jsonb), 'private', now() + interval '3 hours', key, coalesce(seats_, nullif(d.seats, 0), 8), coalesce(free_, true), coalesce(watch_, true), access_mode = 'password')
  returning id into rid;
  return public._join_room(me, rid, room_password);
end;
$$;

create or replace function public.room_open(venue text, room_name text, access_mode text, request uuid, seats integer default null, free boolean default true, watch boolean default true, expected integer default 0,
                                            room_password text default null, room_settings jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return public._open_hosted(me, venue, room_name, access_mode, room_password, seats, free, watch, request, expected, room_settings);
end;
$$;

-- A password for a room that is open already.
create or replace function public.room_password(rid uuid, new_password text, request uuid, expected integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid for update;
  if not found or r.status = 'closed' then raise exception 'room_closed' using errcode = 'P0001'; end if;
  if r.host_id is distinct from me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if new_password is null or char_length(new_password) not between 4 and 64 or request is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if r.kind = 'private' and r.access <> 'password' then
    perform public._place_pay(me, 'room_password', expected, 'roompw:' || request::text, jsonb_build_object('room', rid));
  end if;
  update public.virtual_rooms set access = 'password', password_hash = extensions.crypt(new_password, extensions.gen_salt('bf')), paid = paid or kind = 'private', updated_at = now() where id = rid;
end;
$$;

-- Older apps still ask for a paid hour: they get the same free room (only the password costs something).
create or replace function public._open_private(me uuid, venue text, room_name text, capacity integer, access_mode text, room_password text, hours integer, key uuid, expected integer, room_settings jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if venue = 'home' then
    if room_name is null or char_length(btrim(room_name)) not between 1 and 60 or capacity is null or capacity not between 2 and 200
       or access_mode is null or access_mode not in ('public', 'friends', 'invite', 'password')
       or (access_mode = 'password' and (room_password is null or char_length(room_password) not between 4 and 64))
       or jsonb_typeof(coalesce(room_settings, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
    if (select count(*) from public.virtual_rooms r where r.host_id = me and r.status <> 'closed' and r.kind = 'free') >= 3 then raise exception 'too_many_rooms' using errcode = 'P0001'; end if;
    insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, password_hash, settings)
    values (venue, btrim(room_name), me, capacity, access_mode,
            case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end, coalesce(room_settings, '{}'::jsonb))
    returning id into rid;
    return public._join_room(me, rid, room_password);
  end if;
  return public._open_hosted(me, venue, room_name, access_mode, room_password, null, true, true, key, (select p.price from public.place_prices p where p.id = 'room_password'), room_settings);
end;
$$;

create or replace function public.extend_room(rid uuid, hours integer, request uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if hours is null or hours not between 1 and 3 or request is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid for update;
  if not found or r.status = 'closed' then raise exception 'room_closed' using errcode = 'P0001'; end if;
  if r.kind <> 'private' or r.host_id is distinct from me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  -- six hours in all: a room is an evening, not a flat
  if greatest(r.expires_at, now()) + make_interval(hours => hours) > r.created_at + interval '6 hours 10 minutes' then raise exception 'room_too_long' using errcode = 'P0001'; end if;
  if public._place_pay(me, 'room_' || hours, expected, 'roomtime:' || request::text, jsonb_build_object('room', rid)) then
    update public.virtual_rooms set expires_at = greatest(expires_at, now()) + make_interval(hours => hours), closing_at = null, paid = true, updated_at = now() where id = rid returning * into r;
  end if;
  return public._room_time(rid);
end;
$$;

-- Older apps' "Gir": a room somebody runs that has a place, friends first; else their own.
create or replace function public.quick_join(venue text, capacity integer default 25, new_room_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._venue_open(venue);
  perform public._sweep_rooms(venue);
  select x.id into rid from (
    select r.id, r.max_capacity, r.created_at,
           (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null and not p.watching) as people,
           (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(me, p.user_id)) as friends
      from public.virtual_rooms r
     where r.venue_id = venue and r.kind = 'private' and r.status = 'open' and r.access = 'public' and r.alone_at is null and not public.is_blocked_between(me, r.host_id)
       and not exists (select 1 from public.room_bans b where b.room_id = r.id and b.user_id = me and (b.expires_at is null or b.expires_at > now()))
  ) x where x.people > 0 and x.people < x.max_capacity order by x.friends desc, x.people desc, x.created_at limit 1;
  if rid is not null then
    begin
      return public._join_room(me, rid, null);
    exception when others then
      if sqlerrm not in ('room_full', 'room_closed', 'room_locked') then raise; end if;
    end;
  end if;
  return public._open_hosted(me, venue, left(coalesce(nullif(btrim(new_room_name), ''), 'Oda'), 60), 'public', null, null, true, true, gen_random_uuid(), 0, '{}'::jsonb);
end;
$$;

-- A password is set (and paid) with room_password; everything else as before.
create or replace function public._room_password_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.access = 'password' and old.access <> 'password' and new.kind = 'private' and not new.paid then raise exception 'password_costs' using errcode = 'P0001'; end if;
  return new;
end;
$$;
drop trigger if exists virtual_rooms_password on public.virtual_rooms;
create trigger virtual_rooms_password before update of access on public.virtual_rooms for each row execute function public._room_password_guard();

create or replace function public.set_moderator(rid uuid, target uuid, make_moderator boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform 1 from public.virtual_rooms r where r.id = rid and r.host_id = me and r.status <> 'closed' for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if make_moderator then
    if not public.in_room(rid, target) or public._watching(rid, target) then raise exception 'not_found' using errcode = 'P0001'; end if;
    if (select count(*) from public.room_moderators m where m.room_id = rid and m.user_id <> target) >= 2 then raise exception 'helpers_full' using errcode = 'P0001'; end if;
    insert into public.room_moderators (room_id, user_id, granted_by) values (rid, target, me) on conflict do nothing;
  else
    delete from public.room_moderators where room_id = rid and user_id = target;
  end if;
  perform public._room_changed(rid);
end;
$$;

create or replace function public.room_page(venue text, lim integer default 20, search text default null, only_ text default null, room uuid default null, seen text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  term text := nullif(lower(btrim(left(coalesce(search, ''), 60))), '');
  size integer := greatest(1, least(coalesce(lim, 20), 200));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or (only_ is not null and only_ not in ('friends', 'mine')) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._sweep_rooms(venue);
  return public._if_changed((
    with seen_rooms as materialized (
      select r.*, n.people, n.watchers, n.mates
        from public.virtual_rooms r
        cross join lateral (select (count(*) filter (where not p.watching))::integer as people, (count(*) filter (where p.watching))::integer as watchers,
                                   (count(*) filter (where p.user_id <> me and public.are_friends(p.user_id, me) and not public.is_blocked_between(p.user_id, me)))::integer as mates
                              from public.room_participants p where p.room_id = r.id and p.left_at is null) n
       where r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room) and public.can_see_room(r.id)
         -- nobody is there and nobody will come: only its owner still sees it
         and (n.people > 0 or r.paid or r.kind <> 'private' or r.owner_id = me or r.id = room)
    ), wanted as materialized (
      select r.* from seen_rooms r
       where (term is null or position(term in lower(r.name)) > 0)
         and (only_ is null or (only_ = 'mine' and (r.host_id = me or r.owner_id = me)) or (only_ = 'friends' and (r.access = 'friends' or r.mates > 0)))
       order by (r.mates > 0) desc, r.people desc, r.created_at desc, r.id limit size + 1
    )
    select jsonb_build_object(
      'total', (select count(*) from seen_rooms), 'inside', (select coalesce(sum(people), 0) from seen_rooms), 'more', (select count(*) from wanted) > size,
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'venue_id', w.venue_id, 'name', w.name, 'host_id', w.host_id, 'max_capacity', w.max_capacity,
                  'participant_count', w.people, 'access', w.access, 'status', w.status, 'event_id', w.event_id, 'created_at', w.created_at,
                  'kind', w.kind, 'number', w.number, 'expires_at', w.expires_at, 'closing_at', w.closing_at, 'owner_id', w.owner_id,
                  'watchers', w.watchers, 'watch_max', case when w.watch_on then w.watch_max else 0 end, 'seats', w.seats, 'mates', w.mates, 'host_name', public._shown_name(w.host_id))
                  order by (w.mates > 0) desc, w.people desc, w.created_at desc, w.id), '[]'::jsonb)
                  from (select * from wanted order by (mates > 0) desc, people desc, created_at desc, id limit size) w))), seen);
end;
$$;

-- ------------------------------------------------------------------ weddings
create or replace function public._wedding_in(wedding uuid, watch boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._wedding_me('wedding_action'); w public.weddings; c public.couples; rid uuid; g uuid; res jsonb;
begin
  select * into w from public.weddings x where x.id = wedding for update;
  if not found or w.status = 'cancelled' or not public._wedding_known(w, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.couples x where x.id = w.couple_id;
  if not exists (select 1 from public.virtual_rooms v where v.id = w.room_id and v.status <> 'closed') then
    if w.status = 'done' then raise exception 'room_closed' using errcode = 'P0001'; end if;
    if me not in (c.a, c.b) then raise exception 'wedding_not_open' using errcode = 'P0001'; end if;
    if now() < w.starts_at - interval '15 minutes' then raise exception 'wedding_early' using errcode = 'P0001'; end if;
    insert into public.virtual_rooms (venue_id, name, host_id, owner_id, max_capacity, access, kind, expires_at, request, paid)
    values ('wedding-registry-office', left(public._shown_name(c.a), 27) || ' & ' || left(public._shown_name(c.b), 27),
            me, me, 20, 'invite', 'wedding', greatest(now(), w.starts_at) + interval '2 hours', gen_random_uuid(), true)
    returning id into rid;
    update public.weddings set room_id = rid, status = 'open', step = 'gather', step_at = now(), signed_1 = false, signed_2 = false where id = w.id returning * into w;
    for g in select x.user_id from public.wedding_guests x where x.wedding_id = w.id union select case when c.a = me then c.b else c.a end loop
      perform public._notify(g, 'wedding_open', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me, 'partner', public._shown_name(case when c.a = me then c.b else c.a end), 'wedding_id', w.id), 'wopen:' || rid::text);
    end loop;
  end if;
  -- their own key (invited_by = themselves): the invitation was already checked above, and no second notice is sent
  insert into public.room_invites (room_id, user_id, invited_by) values (w.room_id, me, me) on conflict do nothing;
  res := public._enter_room(me, w.room_id, null, case when me in (c.a, c.b) then false else watch end);
  -- both of them keep order in their hall
  insert into public.room_moderators (room_id, user_id, granted_by) select v.id, me, v.host_id from public.virtual_rooms v where v.id = w.room_id and me in (c.a, c.b) and v.host_id is distinct from me and v.owner_id is distinct from me on conflict do nothing;
  return res;
end;
$$;

create or replace function public.wedding_enter(wedding uuid) returns jsonb
language sql security definer set search_path = '' as $$ select public._wedding_in(wedding, null); $$;
-- The same hall as a spectator.
create or replace function public.wedding_watch(wedding uuid) returns jsonb
language sql security definer set search_path = '' as $$ select public._wedding_in(wedding, true); $$;

create or replace function public._wedding_step(wid uuid, to_ text, at_ timestamptz) returns public.weddings
language plpgsql security definer set search_path = '' as $$
declare w public.weddings; was text;
begin
  select x.step into was from public.weddings x where x.id = wid;
  update public.weddings set step = to_, step_at = at_ where id = wid returning * into w;
  if to_ = 'pronounce' then
    update public.couples set status = 'married', married_at = now() where id = w.couple_id and status = 'engaged';
    update public.weddings set status = 'done', guests = (select count(distinct p.user_id) from public.room_participants p join public.couples c on c.id = w.couple_id where p.room_id = w.room_id and p.user_id not in (c.a, c.b))
     where id = wid returning * into w;
  elsif to_ = 'bouquet' then
    update public.weddings set bouquet_to = (select p.user_id from public.room_participants p join public.couples c on c.id = w.couple_id
       where p.room_id = w.room_id and p.left_at is null and not p.watching and p.user_id not in (c.a, c.b) order by random() limit 1) where id = wid returning * into w;
  end if;
  -- while the ceremony lasts only the party may be heard
  if w.room_id is not null and (coalesce(was, 'gather') in ('gather', 'party')) <> (to_ in ('gather', 'party')) then perform public._room_changed(w.room_id); end if;
  return w;
end;
$$;

-- ------------------------------------------------------------------ groups before a game: a chat, and where everybody is
alter table public.game_crew_members add column if not exists app_at timestamptz;
create table if not exists public.game_crew_messages (
  id         bigint generated always as identity primary key,
  crew_id    uuid not null references public.game_crews(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists game_crew_messages_crew_idx on public.game_crew_messages (crew_id, id desc);
create index if not exists game_crew_messages_user_idx on public.game_crew_messages (user_id);
alter table public.game_crew_messages enable row level security;
revoke all on public.game_crew_messages from anon, authenticated;
drop trigger if exists game_crew_messages_p9_enforce on public.game_crew_messages;
create trigger game_crew_messages_p9_enforce before insert on public.game_crew_messages for each row execute function public._enforce_restriction('chat', 'crew_chat', 'user_id');

create or replace function public.game_crew_post(message text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); cid uuid; text_ text := btrim(coalesce(message, '')); m public.game_crew_messages;
begin
  select x.crew_id into cid from public.game_crew_members x where x.user_id = me;
  if cid is null then raise exception 'crew_none' using errcode = 'P0001'; end if;
  if char_length(text_) not between 1 and 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  insert into public.game_crew_messages (crew_id, user_id, body) values (cid, me, text_) returning * into m;
  delete from public.game_crew_messages x where x.crew_id = cid and x.id < (select min(y.id) from (select z.id from public.game_crew_messages z where z.crew_id = cid order by z.id desc limit 100) y);
  perform public._emit('crew:' || cid::text, 'message', to_jsonb(m) - 'crew_id');
  return to_jsonb(m) - 'crew_id';
end;
$$;

-- What was written since I came; whoever joins does not read what was said before.
create or replace function public.game_crew_chat(after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  return (select coalesce(jsonb_agg(to_jsonb(x) - 'crew_id' order by x.id), '[]'::jsonb) from (
    select m.* from public.game_crew_messages m join public.game_crew_members c on c.crew_id = m.crew_id and c.user_id = me
     where m.id > coalesce(after, 0) and m.created_at >= c.joined_at order by m.id desc limit 100) x);
end;
$$;

-- The avatars of my group: whoever plays together sees each other as they are, friends or not (as in a room).
create or replace function public.game_crew_avatars() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  return (select coalesce(jsonb_object_agg(a.user_id, a.creator_config), '{}'::jsonb) from public.game_crew_members mine
    join public.game_crew_members m on m.crew_id = mine.crew_id join public.avatars a on a.user_id = m.user_id
   where mine.user_id = me and a.creator_config is not null and (a.user_id = me or not public.is_blocked_between(a.user_id, me)));
end;
$$;

create or replace function public.can_use_crew_topic(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when topic ~ '^crew:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (select 1 from public.game_crew_members m where m.crew_id = substr(topic, 6)::uuid and m.user_id = (select auth.uid())) else false end;
$$;
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists crew_topic_receive on realtime.messages';
    execute $p$create policy crew_topic_receive on realtime.messages for select to authenticated using (public.can_use_crew_topic(realtime.topic()))$p$;
  end if;
end $$;

-- Something about the group changed: whoever looks at it asks again at once.
create or replace function public._crew_hint() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if tg_table_name = 'game_crews' then cid := coalesce(new.id, old.id); else cid := coalesce(new.crew_id, old.crew_id); end if;
  perform public._emit('crew:' || cid::text, 'crew', jsonb_build_object('id', cid));
  if tg_table_name = 'game_crew_members' and tg_op = 'DELETE' then perform public._emit('crew:' || cid::text, 'membership', jsonb_build_object('user_id', old.user_id, 'removed', true)); end if;
  return null;
exception when others then return null;
end;
$$;
drop trigger if exists game_crews_hint on public.game_crews;
create trigger game_crews_hint after update of leader_id, game_id, fill_seats, allow_bots, status, room_id on public.game_crews for each row execute function public._crew_hint();
drop trigger if exists game_crew_members_hint on public.game_crew_members;
create trigger game_crew_members_hint after insert or delete or update of is_ready, wish on public.game_crew_members for each row execute function public._crew_hint();

create or replace function public._crew_json(c public.game_crews, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'code', c.code, 'leader_id', c.leader_id, 'game_id', c.game_id, 'fill_seats', c.fill_seats, 'allow_bots', c.allow_bots,
    'status', c.status, 'search_at', c.search_at,
    'ask', c.status = 'searching' and c.allow_bots and c.ask_at <= now()
      and coalesce((select (g.manifest->'crew'->>'bots')::boolean from public.games g where g.id = c.game_id), false),
    -- the match the group was put into, as long as the viewer has a seat in it
    'room', (select jsonb_build_object('id', r.id, 'game_id', r.game_id, 'status', r.status, 'at', c.matched_at)
             from public.game_rooms r join public.game_room_participants p on p.room_id = r.id and p.user_id = viewer and p.status = 'joined'
             where r.id = c.room_id and r.status in ('waiting', 'in_progress')),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(m.user_id), 'user_id', m.user_id, 'ready', m.is_ready, 'wish', m.wish,
                  'here', greatest(m.last_seen_at, m.app_at) > now() - interval '40 seconds',
                  -- their voice is elsewhere just now
                  'at', case when exists (select 1 from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
                                           where p.user_id = m.user_id and p.status = 'joined' and r.status in ('waiting', 'in_progress') and p.last_seen_at > now() - interval '90 seconds') then 'game'
                             when exists (select 1 from public.room_participants p where p.user_id = m.user_id and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()) then 'venue' end)
                  order by m.joined_at, m.user_id), '[]'::jsonb)
                from public.game_crew_members m where m.crew_id = c.id));
$$;

-- `looking`: the group is on the screen (`game_crew_state`). False (`game_crew_glance`): the app only wants to know who belongs to it (the voice goes on on every page).
create or replace function public._crew_state(looking boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews; nl uuid;
begin
  select x.* into c from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me;
  if c.id is not null then
    if c.status = 'searching' then
      -- seen first, so that a search does not end because this very call is late
      perform pg_advisory_xact_lock(hashtext('game_match:' || c.game_id));
      update public.game_crew_members set last_seen_at = now() where user_id = me and last_seen_at < now() - interval '3 seconds' and looking;
      perform public._crew_match(c.game_id);
    elsif c.leader_id <> me and looking then
      -- a leader who has gone hands over to somebody who is here
      if not exists (select 1 from public.game_crew_members m where m.user_id = c.leader_id and greatest(m.last_seen_at, m.app_at) > now() - interval '3 minutes') then
        select x.id into nl from public.game_crews x where x.id = c.id for update skip locked;
        if nl is not null then update public.game_crews set leader_id = me where id = c.id and leader_id = c.leader_id; end if;
      end if;
    end if;
    update public.game_crew_members set last_seen_at = case when looking then now() else last_seen_at end, app_at = now()
     where user_id = me and (app_at is null or app_at < now() - interval '3 seconds' or (looking and last_seen_at < now() - interval '3 seconds'));
    select x.* into c from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me;
  end if;
  return jsonb_build_object(
    'server_now', now(),
    'crew', case when c.id is not null then public._crew_json(c, me) end,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'sender', public._game_profile(i.sender_id), 'game_id', x.game_id,
                  'people', cardinality(public._crew_people(x.id)), 'expires_at', i.expires_at) order by i.created_at desc), '[]'::jsonb)
                from public.game_crew_invites i join public.game_crews x on x.id = i.crew_id
                where i.receiver_id = me and i.expires_at > now() and x.id is distinct from c.id and not public.is_blocked_between(i.sender_id, me)));
end;
$$;

create or replace function public.game_crew_state() returns jsonb
language sql security definer set search_path = '' as $$ select public._crew_state(true); $$;
create or replace function public.game_crew_glance() returns jsonb
language sql security definer set search_path = '' as $$ select public._crew_state(false); $$;

-- ------------------------------------------------------------------ what the servers on Cloudflare ask with the person's own login
-- Into the live room with a body ('in'), as a spectator ('watch'), or not at all (null).
create or replace function public.room_channel_role(topic text) returns text
language sql stable security definer set search_path = '' as $$
  select case when topic ~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    (select case when p.watching then 'watch' else 'in' end from public.room_participants p
      where p.room_id = substr(topic, 6)::uuid and p.user_id = (select auth.uid()) and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()) end;
$$;

create or replace function public.voice_access(topic text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  kind text := split_part(topic, ':', 1);
  rid uuid;
  mine public.game_room_participants;
  r public.game_rooms;
  s record;
  people uuid[];
  talkers uuid[];
begin
  if me is null or topic !~ '^(game|room|crew):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('ok', false); end if;
  rid := substr(topic, 6)::uuid;
  if kind <> 'game' then
    if kind = 'room' then
      if public.is_restricted(me, 'room') or not public.in_room(rid, me) or exists (select 1 from public.virtual_rooms v where v.id = rid and v.status = 'closed') then return jsonb_build_object('ok', false); end if;
      select array_agg(p.user_id) into people from public.room_participants p where p.room_id = rid and p.left_at is null and p.last_seen_at > now() - public.room_stale_after();
      talkers := public._room_talkers(rid);
    else
      if public.is_restricted(me, 'games') then return jsonb_build_object('ok', false); end if;
      people := public._crew_people(rid);
      if not me = any (people) then return jsonb_build_object('ok', false); end if;
    end if;
    return jsonb_build_object('ok', true, 'stage', 'lobby', 'session', null, 'judged', false, 'role', 'player',
      'say', not public.is_restricted(me, 'chat') and not exists (select 1 from public.room_participants p where kind = 'room' and p.room_id = rid and p.user_id = me and p.left_at is null and p.muted_until > now()),
      'talkers', to_jsonb(talkers), 'here', to_jsonb(people),
      'blocked', coalesce((select jsonb_agg(u) from unnest(people) u where u <> me and public.is_blocked_between(me, u)), '[]'::jsonb));
  end if;
  select * into mine from public.game_room_participants p where p.room_id = rid and p.user_id = me and p.status = 'joined';
  select * into r from public.game_rooms g where g.id = rid;
  if mine.user_id is null or r.id is null or r.status in ('cancelled', 'expired') or public.is_restricted(me, 'games') then return jsonb_build_object('ok', false); end if;
  select x.id, x.status into s from public.game_sessions x where x.room_id = rid order by x.started_at desc limit 1;
  return jsonb_build_object(
    'ok', true,
    'stage', case when r.status = 'in_progress' then 'playing' when r.status = 'completed' then 'over' else 'lobby' end,
    'session', case when r.status = 'waiting' then null else s.id end,
    'judged', coalesce((select g.manifest->>'voice' = 'judged' from public.games g where g.id = r.game_id), false),
    'role', mine.role,
    -- Whoever may not write in a chat may not speak either.
    'say', not public.is_restricted(me, 'chat'),
    -- Whoever is no longer in this list is asked about again at once, so somebody thrown out does not go on listening.
    'here', (select jsonb_agg(p.user_id) from public.game_room_participants p where p.room_id = rid and p.status = 'joined'),
    'blocked', coalesce((
      select jsonb_agg(p.user_id) from public.game_room_participants p
       where p.room_id = rid and p.status = 'joined' and p.user_id <> me and public.is_blocked_between(me, p.user_id)), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------ the change itself
-- Rooms people paid for keep what they were promised. The rooms that belonged to nobody close (whoever is inside is told that the room has closed).
update public.virtual_rooms set paid = true where kind in ('private', 'wedding') and status <> 'closed' and request is not null and not paid and created_at < now() and alone_at is null and rev = 0 and watch_max = 0;
do $$ declare rr record; begin
  for rr in select r.id from public.virtual_rooms r where r.kind = 'open' and r.status <> 'closed' loop perform public._shut_room(rr.id); end loop;
end $$;
update public.virtual_rooms r set seats = 0, max_capacity = 8 where r.status <> 'closed' and r.venue_id in ('home', 'my-home') and r.event_id is null and r.seats <> 0;

revoke all on function public._room_shape(), public._room_changed(uuid), public._wedding_seat(uuid, uuid), public._seat_mine(public.virtual_rooms, uuid, integer), public._seat_free(public.virtual_rooms, uuid), public._seat_greet(uuid, uuid),
  public._room_talkers(uuid), public._room_seats_json(uuid, uuid), public._club_seat(), public._room_gone(), public._watching(uuid, uuid), public._watching_guard(), public._watching_chat(), public._enter_room(uuid, uuid, text, boolean),
  public._open_hosted(uuid, text, text, text, text, integer, boolean, boolean, uuid, integer, jsonb), public._room_password_guard(), public._crew_hint(), public._reconcile_room(uuid), public._room_owner_back(), public._sweep_rooms(text),
  public._room_state(uuid, uuid), public._join_room(uuid, uuid, text), public._room_time(uuid), public._open_private(uuid, text, text, integer, text, text, integer, uuid, integer, jsonb), public._wedding_step(uuid, text, timestamptz),
  public._crew_json(public.game_crews, uuid), public._crew_state(boolean), public._wedding_in(uuid, boolean) from public, anon, authenticated;
revoke all on function public.room_seats(uuid), public.room_seat(uuid, text, uuid, integer), public.room_set(uuid, integer, boolean, boolean, boolean, boolean), public.room_watchers(uuid), public.room_wait(uuid, boolean),
  public.enter_room(uuid, text, boolean), public.room_open(text, text, text, uuid, integer, boolean, boolean, integer, text, jsonb), public.room_password(uuid, text, uuid, integer), public.wedding_enter(uuid), public.wedding_watch(uuid),
  public.game_crew_post(text), public.game_crew_chat(bigint), public.game_crew_avatars(), public.can_use_crew_topic(text), public.game_crew_state(), public.game_crew_glance(), public.room_channel_role(text), public.voice_access(text) from public, anon;
grant execute on function public.room_seats(uuid), public.room_seat(uuid, text, uuid, integer), public.room_set(uuid, integer, boolean, boolean, boolean, boolean), public.room_watchers(uuid), public.room_wait(uuid, boolean),
  public.enter_room(uuid, text, boolean), public.room_open(text, text, text, uuid, integer, boolean, boolean, integer, text, jsonb), public.room_password(uuid, text, uuid, integer), public.wedding_enter(uuid), public.wedding_watch(uuid),
  public.game_crew_post(text), public.game_crew_chat(bigint), public.game_crew_avatars(), public.can_use_crew_topic(text), public.game_crew_state(), public.game_crew_glance(), public.room_channel_role(text), public.voice_access(text) to authenticated;
