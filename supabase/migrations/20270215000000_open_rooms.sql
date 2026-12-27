-- Rooms of the venues (docs/PLACES.md §2): open rooms that belong to nobody, private rooms that cost coins and end.
--  * "Gir" leads into an open room (kind 'open'): no host, nobody can close, rename or lock it. A new one opens when the others are full, an empty one goes away.
--  * A private room (kind 'private') is paid with coins and lasts one to three hours; its host may add hours. When the time is up no table can be opened
--    or started any more; a match that runs is played to its end, and three minutes after it the room closes (after one hour more in any case).
--    It stays its owner's while the time runs, also when it is empty or the owner was away for a moment.
--  * Everything else (homes, events: kind 'free') has no clock.
--  * Venues that are shut (venue_doors.open = false) take no new rooms. Nothing about them is deleted.
-- Older apps go on working: create_room costs the price of one hour, quick_join leads into the open rooms.
-- Safe to run twice. Rollback: supabase/rollback/20270215000000_open_rooms.down.sql

alter table public.virtual_rooms add column if not exists kind text not null default 'free';
alter table public.virtual_rooms add column if not exists number integer;
alter table public.virtual_rooms add column if not exists owner_id uuid references public.profiles(id) on delete set null;
alter table public.virtual_rooms add column if not exists expires_at timestamptz;
alter table public.virtual_rooms add column if not exists closing_at timestamptz;
alter table public.virtual_rooms add column if not exists request uuid;
-- the table is granted column by column (its password hash is nobody's business): the app reads a room's kind, clock and owner, not the request id
grant select (kind, number, owner_id, expires_at, closing_at) on public.virtual_rooms to authenticated;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'virtual_rooms_kind_check') then
    alter table public.virtual_rooms add constraint virtual_rooms_kind_check check (kind in ('free', 'open', 'private', 'wedding'));
  end if;
end $$;
create unique index if not exists virtual_rooms_request_idx on public.virtual_rooms (request) where request is not null;
create unique index if not exists virtual_rooms_open_number_idx on public.virtual_rooms (venue_id, number) where kind = 'open' and status <> 'closed';
create index if not exists virtual_rooms_expiry_idx on public.virtual_rooms (expires_at) where expires_at is not null and status <> 'closed';

create table if not exists public.venue_doors (
  venue_id text primary key,
  open     boolean not null default true,
  title    text not null
);
alter table public.venue_doors enable row level security;
revoke all on public.venue_doors from anon, authenticated;
insert into public.venue_doors (venue_id, open, title) values
  ('cafe', true, 'Kafe'), ('nightclub', true, 'Gece Kulübü'), ('cinema-hall', true, 'Sinema'), ('wedding-registry-office', true, 'Nikâh Salonu'),
  ('game-arcade', true, 'Oyun Salonu'), ('home', true, 'Ev'),
  ('restaurant', false, 'Restoran'), ('park', false, 'Park'), ('hotel-lobby', false, 'Otel Lobisi'), ('beach', false, 'Plaj'), ('stadium', false, 'Stadyum'),
  ('concert-arena', false, 'Konser Salonu'), ('festival', false, 'Festival'), ('courtroom', false, 'Mahkeme Salonu'), ('shopping-mall', false, 'Alışveriş Merkezi')
on conflict (venue_id) do nothing;

-- What things of the venues cost, in coins. The app asks for them and sends back what it showed ("expected").
create table if not exists public.place_prices (
  id    text primary key,
  price integer not null check (price >= 0),
  note  text
);
alter table public.place_prices enable row level security;
revoke all on public.place_prices from anon, authenticated;
insert into public.place_prices (id, price, note) values
  ('room_1', 100, 'a private room for one hour'), ('room_2', 180, 'two hours'), ('room_3', 250, 'three hours')
on conflict (id) do nothing;

create or replace function public.place_price_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, p.price), '{}'::jsonb) from public.place_prices p where (select auth.uid()) is not null;
$$;

-- Takes the price of one thing. Says the balance. A repeated request (lost answer) is not paid twice.
create or replace function public._place_pay(uid uuid, what text, expected integer, key text, detail jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare cost integer;
begin
  perform public._economy_ensure_user(uid);
  perform public._wallet_lock(uid);
  if exists (select 1 from public.wallet_transactions t where t.user_id = uid and t.idempotency_key = key) then return false; end if;
  select p.price into cost from public.place_prices p where p.id = what;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if expected is distinct from cost then raise exception 'price_changed' using errcode = 'P0001'; end if;
  if cost > 0 then perform public._wallet_apply(uid, -cost, 'store_purchase', null, key, detail || jsonb_build_object('place', what)); end if;
  return true;
end;
$$;

-- ------------------------------------------------------------------ the clock of a room
create or replace function public._room_time_up(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.virtual_rooms r where r.id = rid and (r.closing_at is not null or (r.expires_at is not null and r.expires_at <= now())));
$$;

create or replace function public._shut_room(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = rid and left_at is null;
  update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid and status <> 'closed';
  update public.game_rooms set status = 'cancelled', updated_at = now() where venue_room_id = rid and status = 'waiting';
  update public.world_events set status = 'ended' where room_id = rid and status = 'live';
end;
$$;

create or replace function public._room_clock(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.virtual_rooms; playing boolean; farewell constant interval := interval '3 minutes';
begin
  select * into r from public.virtual_rooms where id = rid and status <> 'closed';
  if not found or r.expires_at is null or r.expires_at > now() then return; end if;
  if r.closing_at is null then
    -- a table that only waits cannot start any more
    update public.game_rooms set status = 'cancelled', updated_at = now() where venue_room_id = rid and status = 'waiting';
    playing := exists (select 1 from public.game_rooms g where g.venue_room_id = rid and g.status = 'in_progress');
    if playing and now() < r.expires_at + interval '1 hour' then return; end if;
    update public.virtual_rooms set closing_at = now() + farewell, updated_at = now() where id = rid and closing_at is null;
  elsif r.closing_at <= now() then
    perform public._shut_room(rid);
  end if;
end;
$$;

-- No table opens or starts in a room whose time is up; the last match's end starts the three minutes at once.
create or replace function public._game_room_time() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.venue_room_id is null then return new; end if;
  if new.status in ('waiting', 'in_progress') and (tg_op = 'INSERT' or new.status is distinct from old.status or new.venue_room_id is distinct from old.venue_room_id)
     and public._room_time_up(new.venue_room_id) then
    raise exception 'room_time_up' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists game_rooms_time on public.game_rooms;
create trigger game_rooms_time before insert or update of status, venue_room_id on public.game_rooms for each row execute function public._game_room_time();

create or replace function public._game_room_over() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.venue_room_id is not null and old.status = 'in_progress' and new.status <> 'in_progress' and public._room_time_up(new.venue_room_id) then
    perform public._room_clock(new.venue_room_id);
  end if;
  return null;
exception when others then return null; -- a finished match is never lost over the room it was played in
end;
$$;
drop trigger if exists game_rooms_over on public.game_rooms;
create trigger game_rooms_over after update of status on public.game_rooms for each row execute function public._game_room_over();

create or replace function public._reconcile_room(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r  public.virtual_rooms;
  nh uuid;
begin
  update public.room_participants
     set left_at = now(), left_reason = 'timeout'
   where room_id = rid and left_at is null and last_seen_at <= now() - public.room_stale_after();
  perform public._room_clock(rid);

  select * into r from public.virtual_rooms where id = rid;
  if not found or r.status = 'closed' then return; end if;

  if r.kind = 'open' then
    -- nobody's room: it goes away when the last one has left
    if exists (select 1 from public.room_participants p where p.room_id = rid)
       and not exists (select 1 from public.room_participants p where p.room_id = rid and p.left_at is null) then
      perform public._shut_room(rid);
    end if;
    return;
  end if;

  if r.host_id is null or not exists (
    select 1 from public.room_participants p where p.room_id = rid and p.user_id = r.host_id and p.left_at is null
  ) then
    -- Prefer a moderator, then whoever has been here longest.
    select p.user_id into nh
      from public.room_participants p
     where p.room_id = rid and p.left_at is null
     order by exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id) desc, p.joined_at asc
     limit 1;
    -- A room nobody has ever joined yet (being created) is left alone; an emptied room is closed, a paid one waits for its owner until its time is up.
    if nh is null then
      if exists (select 1 from public.room_participants p where p.room_id = rid) then
        if r.kind in ('private', 'wedding') and r.expires_at > now() then
          update public.virtual_rooms set host_id = owner_id, updated_at = now() where id = rid and host_id is distinct from owner_id;
        else
          update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid;
          update public.world_events set status = case when status = 'live' then 'ended' else status end where room_id = rid;
        end if;
      end if;
    else
      update public.virtual_rooms set host_id = nh, updated_at = now() where id = rid;
      delete from public.room_moderators where room_id = rid and user_id = nh;
    end if;
  end if;
end;
$$;

-- Whoever paid for the room is its host again as soon as they are back.
create or replace function public._room_owner_back() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.virtual_rooms set host_id = new.user_id, updated_at = now()
   where id = new.room_id and kind in ('private', 'wedding') and owner_id = new.user_id and host_id is distinct from new.user_id;
  return null;
end;
$$;
drop trigger if exists room_participants_owner on public.room_participants;
create trigger room_participants_owner after insert on public.room_participants for each row execute function public._room_owner_back();

-- Whoever paid for a room always gets in and may keep order in it, also while somebody else holds it.
create or replace function public.is_room_staff(rid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.virtual_rooms r where r.id = rid and (r.host_id = uid or (r.owner_id = uid and r.kind in ('private', 'wedding'))))
      or exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = uid);
$$;

create or replace function public.can_see_room(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.virtual_rooms r
    where r.id = rid and r.status <> 'closed'
      and (
        r.host_id = (select auth.uid())
        or r.owner_id = (select auth.uid())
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

-- Rooms nobody is in are not asked for by anybody: lists sweep them.
create or replace function public._sweep_rooms(venue text) returns void
language plpgsql security definer set search_path = '' as $$
declare rr record;
begin
  for rr in
    select r.id from public.virtual_rooms r where r.status <> 'closed' and r.expires_at is not null and r.expires_at <= now() and (venue is null or r.venue_id = venue)
    union
    select distinct p.room_id from public.room_participants p join public.virtual_rooms r on r.id = p.room_id
     where p.left_at is null and p.last_seen_at <= now() - public.room_stale_after() and r.status <> 'closed' and (venue is null or r.venue_id = venue)
    limit 200
  loop
    perform public._reconcile_room(rr.id);
  end loop;
end;
$$;

-- ------------------------------------------------------------------ opening
create or replace function public._venue_open(venue text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if exists (select 1 from public.venue_doors d where d.venue_id = venue and not d.open) then raise exception 'venue_closed' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public._open_private(me uuid, venue text, room_name text, capacity integer, access_mode text, room_password text, hours integer, key uuid, expected integer, room_settings jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare rid uuid; paid boolean;
begin
  if room_name is null or char_length(btrim(room_name)) not between 1 and 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if capacity is null or capacity not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if hours is null or hours not between 1 and 3 or key is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode is null or access_mode not in ('public', 'friends', 'invite', 'password') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode = 'password' and (room_password is null or char_length(room_password) not between 4 and 64) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if jsonb_typeof(coalesce(room_settings, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._venue_open(venue);

  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  -- A room in the house stays what it was: free, without a clock, three at a time.
  if venue = 'home' then
    if (select count(*) from public.virtual_rooms r where r.host_id = me and r.status <> 'closed' and r.kind = 'free') >= 3 then raise exception 'too_many_rooms' using errcode = 'P0001'; end if;
    insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, password_hash, settings)
    values (venue, btrim(room_name), me, capacity, access_mode,
            case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end, coalesce(room_settings, '{}'::jsonb))
    returning id into rid;
    return public._join_room(me, rid, room_password);
  end if;
  -- the answer was lost: the room is there and paid
  select r.id into rid from public.virtual_rooms r where r.request = key and r.owner_id = me and r.status <> 'closed';
  if rid is not null then return public._join_room(me, rid, room_password); end if;
  for rid in select r.id from public.virtual_rooms r where r.owner_id = me and r.kind = 'private' and r.status <> 'closed' and r.expires_at <= now() loop
    perform public._reconcile_room(rid);
  end loop;
  if exists (select 1 from public.virtual_rooms r where r.owner_id = me and r.kind = 'private' and r.status <> 'closed') then
    raise exception 'too_many_rooms' using errcode = 'P0001';
  end if;
  paid := public._place_pay(me, 'room_' || hours, expected, 'room:' || key::text, jsonb_build_object('venue', venue));
  if not paid then raise exception 'room_closed' using errcode = 'P0001'; end if;
  insert into public.virtual_rooms (venue_id, name, host_id, owner_id, max_capacity, access, password_hash, settings, kind, expires_at, request)
  values (venue, btrim(room_name), me, me, capacity, access_mode,
          case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end,
          coalesce(room_settings, '{}'::jsonb), 'private', now() + make_interval(hours => hours), key)
  returning id into rid;
  return public._join_room(me, rid, room_password);
end;
$$;

create or replace function public.open_private_room(venue text, room_name text, capacity integer, access_mode text, hours integer, request uuid, expected integer,
                                                    room_password text default null, room_settings jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return public._open_private(me, venue, room_name, capacity, access_mode, room_password, hours, request, expected, room_settings);
end;
$$;

-- Older apps: the same room for one hour at today's price.
create or replace function public.create_room(venue text, room_name text, capacity integer, access_mode text default 'public', room_password text default null, room_settings jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return public._open_private(me, venue, room_name, capacity, access_mode, room_password, 1, gen_random_uuid(), (select p.price from public.place_prices p where p.id = 'room_1'), room_settings);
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
    update public.virtual_rooms set expires_at = greatest(expires_at, now()) + make_interval(hours => hours), closing_at = null, updated_at = now() where id = rid returning * into r;
  end if;
  return public._room_time(rid);
end;
$$;

create or replace function public._room_time(rid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', r.kind, 'number', r.number, 'expires_at', r.expires_at, 'closing_at', r.closing_at, 'now', now()) from public.virtual_rooms r where r.id = rid;
$$;

-- "Gir": the open room with friends in it, else the fullest one that still has a place; people I do not want to meet put it last.
create or replace function public.quick_join(venue text, capacity integer default 25, new_room_name text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  rid uuid;
  tries integer := 0;
  n   integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._venue_open(venue);
  perform public._sweep_rooms(venue);
  loop
    tries := tries + 1;
    select x.id into rid from (
      select r.id, r.max_capacity, r.created_at,
             (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null) as people,
             (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(me, p.user_id)) as friends,
             exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.is_blocked_between(me, p.user_id)) as unwanted
        from public.virtual_rooms r
       where r.venue_id = venue and r.kind = 'open' and r.status = 'open'
         and not exists (select 1 from public.room_bans b where b.room_id = r.id and b.user_id = me and (b.expires_at is null or b.expires_at > now()))
    ) x where x.people < x.max_capacity order by x.unwanted, x.friends desc, x.people desc, x.created_at limit 1;

    if rid is null then
      -- one at a time per venue, so two people who come at once share the new room
      perform pg_advisory_xact_lock(hashtextextended('open_room:' || venue, 0));
      select r.id into rid from public.virtual_rooms r
       where r.venue_id = venue and r.kind = 'open' and r.status = 'open' and r.created_at > now() - interval '20 seconds'
         and (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null) < r.max_capacity
         and not exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and public.is_blocked_between(me, p.user_id))
       limit 1;
      if rid is null then
        select min(g) into n from generate_series(1, 500) g
         where not exists (select 1 from public.virtual_rooms r where r.venue_id = venue and r.kind = 'open' and r.status <> 'closed' and r.number = g);
        insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, kind, number)
        values (venue, left(coalesce((select d.title from public.venue_doors d where d.venue_id = venue), 'Oda'), 50) || ' ' || n, null, greatest(2, least(coalesce(quick_join.capacity, 25), 60)), 'public', 'open', n)
        returning id into rid;
      end if;
    end if;
    begin
      return public._join_room(me, rid, null);
    exception when others then
      -- filled up or closed between choosing and joining: look again
      if sqlerrm not in ('room_full', 'room_closed', 'room_locked') or tries >= 4 then raise; end if;
      rid := null;
    end;
  end loop;
end;
$$;

-- ------------------------------------------------------------------ what the app is told
create or replace function public.heartbeat_room(rid uuid, session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  ) || public._room_time(rid);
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
      select r.*, (select count(*)::integer from public.room_participants p where p.room_id = r.id and p.left_at is null) as people
        from public.virtual_rooms r
       where r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room) and public.can_see_room(r.id)
    ), wanted as materialized (
      select r.* from seen_rooms r
       where (term is null or position(term in lower(r.name)) > 0)
         and (only_ is null or (only_ = 'mine' and (r.host_id = me or r.owner_id = me))
              or (only_ = 'friends' and (r.access = 'friends' or exists (
                    select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(p.user_id, me) and not public.is_blocked_between(p.user_id, me)))))
       order by r.created_at desc, r.id limit size + 1
    )
    select jsonb_build_object(
      'total', (select count(*) from seen_rooms), 'inside', (select coalesce(sum(people), 0) from seen_rooms), 'more', (select count(*) from wanted) > size,
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'venue_id', w.venue_id, 'name', w.name, 'host_id', w.host_id, 'max_capacity', w.max_capacity,
                  'participant_count', w.people, 'access', w.access, 'status', w.status, 'event_id', w.event_id, 'created_at', w.created_at,
                  'kind', w.kind, 'number', w.number, 'expires_at', w.expires_at, 'closing_at', w.closing_at, 'owner_id', w.owner_id) order by w.created_at desc, w.id), '[]'::jsonb)
                  from (select * from wanted order by created_at desc, id limit size) w))), seen);
end;
$$;

-- Rooms that people opened for nothing before today: they get one more hour. Homes and events keep having no clock.
update public.virtual_rooms r set kind = 'private', owner_id = r.host_id, expires_at = now() + interval '1 hour'
 where r.status <> 'closed' and r.kind = 'free' and r.event_id is null and r.venue_id <> 'home'
   and not exists (select 1 from public.home_rooms h where h.room_id = r.id) and not exists (select 1 from public.world_events e where e.room_id = r.id);

revoke all on function public._place_pay(uuid, text, integer, text, jsonb), public._room_time_up(uuid), public._shut_room(uuid), public._room_clock(uuid), public._game_room_time(), public._game_room_over(),
  public._room_owner_back(), public._sweep_rooms(text), public._venue_open(text), public._open_private(uuid, text, text, integer, text, text, integer, uuid, integer, jsonb), public._room_time(uuid),
  public._reconcile_room(uuid) from public, anon, authenticated;
revoke all on function public.place_price_list(), public.open_private_room(text, text, integer, text, integer, uuid, integer, text, jsonb), public.extend_room(uuid, integer, uuid, integer) from public, anon;
grant execute on function public.place_price_list(), public.open_private_room(text, text, integer, text, integer, uuid, integer, text, jsonb), public.extend_room(uuid, integer, uuid, integer) to authenticated;
