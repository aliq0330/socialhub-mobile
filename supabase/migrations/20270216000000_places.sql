-- What there is to do in the venues (docs/PLACES.md §3-§6).
--  * Spots: a table or machine of a venue belongs to one game. place_play sits down there: joins the waiting table, watches a running one, or opens one.
--    A full table starts by itself.
--  * Records: who won most this week in the café, the best score or time of each machine in the arcade. Losing the first place is told to the person.
--  * Treats: a tea, a lemonade, popcorn for a friend: a small, pleasant way to spend coins. Nothing is handed over but the picture.
--  * Night club: a queue of DJs, three tracks each, the same music at the same second for everybody; no DJ = the house radio, which follows the clock.
--  * Cinema: public rooms follow a programme that is calculated from the clock (the app has the same table); in a private room the host picks film and time.
-- Everything is written by the functions below only. Safe to run twice. Rollback: supabase/rollback/20270216000000_places.down.sql

-- ------------------------------------------------------------------ small tools
create or replace function public._place_me(rid uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.virtual_rooms v where v.id = rid and v.status <> 'closed') then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public.in_room(rid, me) then raise exception 'not_in_venue' using errcode = 'P0001'; end if;
  return me;
end;
$$;

-- A hint on the room's own private topic: something of the place has changed, look again.
create or replace function public._place_emit(rid uuid, what text, detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  select public._emit('room:' || rid::text || ':chat', 'place', jsonb_build_object('what', what) || coalesce(detail, '{}'::jsonb));
$$;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('place_treat', 20, 600, 'treats in venues per user per 10 minutes'),
  ('club_action', 40, 60, 'DJ desk and likes per user per minute'),
  ('cinema_action', 30, 60, 'film choice, ticket and rating per user per minute')
on conflict (action) do nothing;
update public.chat_limits set max_count = 16 where action = 'game_venue_tables' and max_count < 16;

-- ------------------------------------------------------------------ spots
create table if not exists public.place_spots (
  venue_id text not null,
  spot     text not null,
  game_id  text not null references public.games(id),
  seats    integer not null check (seats between 2 and 8),
  title    text not null,
  settings jsonb not null default '{}'::jsonb,
  -- how the board counts: 'wins' (this week), 'score' (best ever, high), 'time' (best ever, low; milliseconds)
  metric   text not null default 'wins' check (metric in ('wins', 'score', 'time')),
  primary key (venue_id, spot)
);
alter table public.place_spots enable row level security;
revoke all on public.place_spots from anon, authenticated;
insert into public.place_spots (venue_id, spot, game_id, seats, title, metric) values
  ('cafe', 'okey', 'okey', 4, 'Okey masası', 'wins'),
  ('cafe', 'tavla-a', 'backgammon', 2, 'Tavla masası', 'wins'), ('cafe', 'tavla-b', 'backgammon', 2, 'Tavla masası', 'wins'),
  ('cafe', 'tavla-c', 'backgammon', 2, 'Tavla masası', 'wins'), ('cafe', 'tavla-d', 'backgammon', 2, 'Tavla masası', 'wins'),
  ('cafe', 'tavla-e', 'backgammon', 2, 'Tavla masası', 'wins'),
  ('game-arcade', 'race', 'racing', 5, 'Yarış koltukları', 'time'),
  ('game-arcade', 'pool-1', 'pool', 2, 'Bilardo masası', 'wins'), ('game-arcade', 'pool-2', 'pool', 2, 'Bilardo masası', 'wins'),
  ('game-arcade', 'fight', 'headball', 2, 'Kafa Topu', 'wins'),
  ('game-arcade', 'tv', 'bowling', 4, 'Dev ekran', 'score'),
  ('game-arcade', 'hoops-1', 'hoops', 4, 'Basket makinesi', 'score'), ('game-arcade', 'hoops-2', 'hoops', 4, 'Basket makinesi', 'score'),
  ('game-arcade', 'stage', 'hockey', 2, 'Turnuva sahnesi', 'wins'),
  ('game-arcade', 'table-1', 'colorstorm', 4, 'Kart masası', 'wins'), ('game-arcade', 'table-2', 'colorstorm', 4, 'Kart masası', 'wins'),
  ('game-arcade', 'table-3', 'colorstorm', 4, 'Kart masası', 'wins'), ('game-arcade', 'table-4', 'colorstorm', 4, 'Kart masası', 'wins')
on conflict (venue_id, spot) do nothing;

alter table public.game_rooms add column if not exists place text;
alter table public.game_rooms add column if not exists spot text;
create index if not exists game_rooms_spot_idx on public.game_rooms (venue_room_id, spot) where spot is not null and status in ('waiting', 'in_progress');

-- Starts a full table: the same steps as game_start, for the host who sits there. Called with the room row locked.
create or replace function public._place_start(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.game_rooms; players uuid[]; s public.game_sessions; res jsonb;
begin
  select * into r from public.game_rooms where id = rid for update;
  if not found or r.status <> 'waiting' or r.spot is null then return; end if;
  select coalesce(array_agg(p.user_id order by p.joined_at, p.user_id), '{}'::uuid[]) into players
    from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player';
  if cardinality(players) < r.max_players then return; end if;
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (rid, r.game_id, players, jsonb_build_object('settings', r.settings), 'start', 0) returning * into s;
  res := public._game_dispatch(s, 'init', r.host_id, '{}'::jsonb);
  update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = rid;
  update public.game_invitations set status = 'expired' where room_id = rid and status = 'pending';
  perform public._game_apply(s, res, r.host_id, null);
end;
$$;

-- Who waits at a table but has gone away (app closed, left the venue) gives the chair free; an empty table is cleared.
create or replace function public._place_clean(vrid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.game_rooms; nh uuid; gone integer;
begin
  for r in select * from public.game_rooms g where g.venue_room_id = vrid and g.spot is not null and g.status = 'waiting' order by g.id for update skip locked loop
    update public.game_room_participants p set status = 'left', left_at = now(), is_ready = false
     where p.room_id = r.id and p.status = 'joined' and (p.last_seen_at < now() - interval '75 seconds' or not public.in_room(vrid, p.user_id));
    get diagnostics gone = row_count;
    if gone = 0 then continue; end if;
    select p.user_id into nh from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player' order by p.joined_at limit 1;
    if nh is null then update public.game_rooms set status = 'cancelled', updated_at = now() where id = r.id;
    elsif not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = r.host_id and p.status = 'joined') then
      update public.game_rooms set host_id = nh, updated_at = now() where id = r.id;
    end if;
    perform public._game_emit(r.id, 'lobby');
  end loop;
end;
$$;

create or replace function public.place_play(venue_room uuid, spot_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._place_me(venue_room);
  v    text;
  s    public.place_spots;
  r    public.game_rooms;
  mine uuid;
  n    integer;
  watch boolean := false;
begin
  perform public._game_me();
  perform public._assert_not_restricted('games');
  select x.venue_id into v from public.virtual_rooms x where x.id = venue_room;
  select * into s from public.place_spots x where x.venue_id = v and x.spot = spot_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public._room_time_up(venue_room) and not exists (select 1 from public.game_rooms g where g.venue_room_id = venue_room and g.spot = spot_id and g.status = 'in_progress') then
    raise exception 'room_time_up' using errcode = 'P0001';
  end if;
  -- one at a time per venue room: two people never open two tables at the same chair
  perform pg_advisory_xact_lock(hashtextextended('game_venue:' || venue_room::text, 0));
  perform public._place_clean(venue_room);
  -- whoever sits down here gets up elsewhere
  for mine in select g.id from public.game_rooms g join public.game_room_participants p on p.room_id = g.id and p.user_id = me and p.status = 'joined'
               where g.spot is not null and g.status in ('waiting', 'completed') and (g.venue_room_id is distinct from venue_room or g.spot <> spot_id or g.status = 'completed') loop
    perform public.game_leave_room(mine);
  end loop;
  select * into r from public.game_rooms g where g.venue_room_id = venue_room and g.spot = spot_id and g.status = 'waiting' order by g.created_at limit 1;
  if not found then
    select * into r from public.game_rooms g where g.venue_room_id = venue_room and g.spot = spot_id and g.status = 'in_progress' order by g.created_at desc limit 1;
    if found then
      if not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = me and p.status = 'joined') then
        if not r.allow_spectators then raise exception 'spot_busy' using errcode = 'P0001'; end if;
        perform public._check_rate('game_join');
        perform public._game_join(r.id, me, true, true);
      end if;
      watch := exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = me and p.role = 'spectator');
      return jsonb_build_object('room', r.id, 'game', r.game_id, 'status', 'in_progress', 'watching', watch);
    end if;
    r.id := public.game_create_room(s.game_id, s.title, 'public', s.seats, null, s.settings, true);
    update public.game_rooms set venue_room_id = venue_room, place = v, spot = spot_id where id = r.id;
  else
    perform public._check_rate('game_join');
    perform public._game_join(r.id, me, false, true);
    update public.game_room_participants set is_ready = true, last_seen_at = now() where room_id = r.id and user_id = me;
    select count(*) into n from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player';
    if n >= s.seats then perform public._place_start(r.id); end if;
  end if;
  select * into r from public.game_rooms where id = r.id;
  perform public._place_emit(venue_room, 'tables');
  return jsonb_build_object('room', r.id, 'game', r.game_id, 'status', r.status, 'watching', false);
end;
$$;

-- Not everybody has come, but we begin: the host's word.
create or replace function public.place_start(venue_room uuid, spot_id text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); rid uuid;
begin
  perform public._place_clean(venue_room);
  select g.id into rid from public.game_rooms g where g.venue_room_id = venue_room and g.spot = spot_id and g.status = 'waiting' and g.host_id = me order by g.created_at limit 1;
  if rid is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform public.game_start(rid);
  perform public._place_emit(venue_room, 'tables');
  return rid;
end;
$$;

create or replace function public.place_stand_up(venue_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  for rid in select g.id from public.game_rooms g join public.game_room_participants p on p.room_id = g.id and p.user_id = me and p.status = 'joined'
              where g.venue_room_id = venue_room and g.spot is not null and g.status in ('waiting', 'completed') loop
    perform public.game_leave_room(rid);
  end loop;
  perform public._place_emit(venue_room, 'tables');
end;
$$;

-- The tables of the venue as signs: who sits there, how many are missing, is a match on. Says at the same time that I am still here.
create or replace function public.place_tables(venue_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room);
begin
  update public.game_room_participants p set last_seen_at = now() from public.game_rooms g
   where g.id = p.room_id and g.venue_room_id = venue_room and g.spot is not null and g.status = 'waiting' and p.user_id = me and p.status = 'joined';
  perform public._place_clean(venue_room);
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'spot', r.spot, 'room', r.id, 'game', r.game_id, 'status', r.status, 'max', r.max_players, 'min', r.min_players, 'host', r.host_id,
      'players', (select coalesce(jsonb_agg(p.user_id order by p.joined_at), '[]'::jsonb) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player'),
      'watching', (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'spectator')) order by r.spot), '[]'::jsonb)
    from (select distinct on (g.spot) g.* from public.game_rooms g
           where g.venue_room_id = venue_room and g.spot is not null and g.status in ('waiting', 'in_progress') order by g.spot, g.status = 'waiting', g.created_at desc) r);
end;
$$;

-- ------------------------------------------------------------------ records
create table if not exists public.place_records (
  venue_id text not null,
  game_id  text not null references public.games(id),
  -- the week's Monday for a count of wins, 1970-01-01 for the best ever
  week     date not null,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  value    integer not null,
  at       timestamptz not null default now(),
  primary key (venue_id, game_id, week, user_id)
);
create index if not exists place_records_rank_idx on public.place_records (venue_id, game_id, week, value);
alter table public.place_records enable row level security;
revoke all on public.place_records from anon, authenticated;

create or replace function public._place_week() returns date
language sql stable set search_path = '' as $$ select date_trunc('week', (now() at time zone 'Europe/Istanbul'))::date $$;

create or replace function public._place_first(v text, g text, w date, lower_is_better boolean) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.user_id from public.place_records r where r.venue_id = v and r.game_id = g and r.week = w
   order by case when lower_is_better then r.value else -r.value end, r.at limit 1;
$$;

create or replace function public._place_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.game_rooms; m text; val integer; w date; was uuid; is_now uuid; low boolean;
begin
  select * into g from public.game_rooms where id = new.room_id;
  if g.place is null or g.spot is null then return null; end if;
  if coalesce((new.metadata ->> 'left')::boolean, false) then return null; end if;
  select s.metric into m from public.place_spots s where s.venue_id = g.place and s.spot = g.spot;
  if m is null then return null; end if;
  -- a host may change the settings at the table; a best time or score counts with the machine's own settings only
  if m <> 'wins' and g.settings is distinct from public._game_settings(g.game_id, (select s.settings from public.place_spots s where s.venue_id = g.place and s.spot = g.spot)) then return null; end if;
  low := m = 'time';
  if m = 'wins' then
    if new.outcome <> 'win' then return null; end if;
    w := public._place_week(); val := 1;
  else
    w := date '1970-01-01';
    if m = 'time' then select (s.state -> 'runs' -> new.user_id::text ->> 'time_ms')::integer into val from public.game_sessions s where s.id = new.session_id;
    else val := new.score; end if;
    if val is null or val <= 0 then return null; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('place_record:' || g.place || ':' || g.game_id, 0));
  was := public._place_first(g.place, g.game_id, w, low);
  insert into public.place_records as r (venue_id, game_id, week, user_id, value) values (g.place, g.game_id, w, new.user_id, val)
  on conflict (venue_id, game_id, week, user_id) do update set
    value = case when m = 'wins' then r.value + 1 when low then least(r.value, excluded.value) else greatest(r.value, excluded.value) end,
    at = case when m = 'wins' or (low and excluded.value < r.value) or (not low and excluded.value > r.value) then now() else r.at end;
  is_now := public._place_first(g.place, g.game_id, w, low);
  if was is not null and is_now is distinct from was and is_now = new.user_id and not public.is_blocked_between(was, is_now) then
    perform public._notify(was, 'place_record_beaten', jsonb_build_object('venue_id', g.place, 'game_id', g.game_id, 'metric', m, 'actor_id', is_now,
        'name', (select coalesce(nullif(p.display_name, ''), p.username) from public.profiles p where p.id = is_now)),
      'place:' || g.place || ':' || g.game_id || ':' || new.session_id::text);
  end if;
  return null;
exception when others then return null; -- a finished match is never lost over a board
end;
$$;
drop trigger if exists game_results_place on public.game_results;
create trigger game_results_place after insert on public.game_results for each row execute function public._place_result();

create or replace function public.place_board(venue text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('game', x.game_id, 'metric', x.metric,
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('person', public._person_json(t.user_id), 'value', t.value) order by t.n), '[]'::jsonb) from (
          select r.user_id, r.value, row_number() over (order by case when x.metric = 'time' then r.value else -r.value end, r.at) as n from public.place_records r
           where r.venue_id = venue and r.game_id = x.game_id and r.week = x.week and not public.is_blocked_between(r.user_id, me)) t where t.n <= 10),
      'mine', (select jsonb_build_object('value', r.value, 'rank', 1 + (select count(*) from public.place_records o where o.venue_id = venue and o.game_id = x.game_id and o.week = x.week
                 and (case when x.metric = 'time' then o.value < r.value else o.value > r.value end)))
               from public.place_records r where r.venue_id = venue and r.game_id = x.game_id and r.week = x.week and r.user_id = me)) order by x.game_id), '[]'::jsonb)
    from (select s.game_id, min(s.metric) as metric, case when min(s.metric) = 'wins' then public._place_week() else date '1970-01-01' end as week
            from public.place_spots s where s.venue_id = venue group by s.game_id) x);
end;
$$;

-- ------------------------------------------------------------------ treats
insert into public.place_prices (id, price, note) values
  ('treat_tea', 5, 'a glass of tea'), ('treat_coffee', 8, 'a coffee'), ('treat_cake', 12, 'a slice of cake'),
  ('treat_lemonade', 6, 'a lemonade'), ('treat_cocktail', 15, 'a fruit cocktail without alcohol'),
  ('treat_popcorn', 8, 'popcorn'), ('treat_soda', 6, 'a soda')
on conflict (id) do nothing;

-- For a friend, or for oneself (target = me). Only the picture of it: nothing goes from one wallet into another.
create or replace function public.place_treat(venue_room uuid, item text, target uuid, request uuid, expected integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room);
begin
  if request is null or target is null or item !~ '^treat_[a-z]+$' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  if not public.in_room(venue_room, target) or public.is_blocked_between(me, target) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('place_treat');
  if public._place_pay(me, item, expected, 'treat:' || request::text, jsonb_build_object('room', venue_room, 'to', target)) then
    perform public._place_emit(venue_room, 'treat', jsonb_build_object('item', item, 'from', me, 'to', target));
  end if;
end;
$$;

-- ------------------------------------------------------------------ night club
create table if not exists public.club_tracks (
  id      text primary key,
  seconds numeric not null check (seconds between 30 and 900),
  bpm     numeric not null check (bpm between 60 and 200),
  sort    integer not null
);
alter table public.club_tracks enable row level security;
revoke all on public.club_tracks from anon, authenticated;
-- all by Kevin MacLeod (incompetech.com), CC BY 4.0; cut to whole bars (public/media/club/, src/features/places/engine/tracks.ts holds the same list)
insert into public.club_tracks (id, seconds, bpm, sort) values
  ('brain_dance', 129.70, 124, 0),
  ('voxel_revolution', 129.90, 122, 1),
  ('raving_energy', 129.90, 122, 2),
  ('voltaic', 130.00, 120, 3),
  ('realizer', 128.70, 125, 4),
  ('disco_con_tutti', 129.40, 115, 5),
  ('who_likes_to_party', 129.30, 117, 6),
  ('latin_industries', 129.90, 122, 7),
  ('ethernight_club', 129.30, 117, 8),
  ('getting_it_done', 129.80, 135, 9)
on conflict (id) do update set seconds = excluded.seconds, bpm = excluded.bpm, sort = excluded.sort;

create table if not exists public.club_state (
  room_id    uuid primary key references public.virtual_rooms(id) on delete cascade,
  -- one number per track played here: likes belong to it
  play       integer not null default 0,
  dj         uuid references public.profiles(id) on delete set null,
  track      text references public.club_tracks(id),
  started_at timestamptz,
  ends_at    timestamptz,
  set_left   integer not null default 0,
  light      integer not null default 0 check (light between 0 and 5),
  fog        boolean not null default false,
  hands_at   timestamptz,
  burst_at   timestamptz
);
create table if not exists public.club_queue (
  room_id   uuid not null references public.virtual_rooms(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  picks     text[] not null check (cardinality(picks) between 1 and 3),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);
create table if not exists public.club_likes (
  room_id uuid not null references public.virtual_rooms(id) on delete cascade,
  play    integer not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (room_id, play, user_id)
);
create table if not exists public.club_djs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  likes   integer not null default 0,
  plays   integer not null default 0
);
alter table public.club_state enable row level security;
alter table public.club_queue enable row level security;
alter table public.club_likes enable row level security;
alter table public.club_djs enable row level security;
revoke all on public.club_state, public.club_queue, public.club_likes, public.club_djs from anon, authenticated;

-- What the house plays while nobody stands at the desk: the list round and round since 1970. Everybody gets the same answer without a word being exchanged.
create or replace function public._club_radio(t timestamptz) returns table (track text, started_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with l as (select c.id, c.seconds, sum(c.seconds) over (order by c.sort) - c.seconds as from_s, sum(c.seconds) over () as whole from public.club_tracks c),
       p as (select extract(epoch from t)::numeric as now_s, extract(epoch from t)::numeric % (select whole from l limit 1) as pos)
  select l.id, to_timestamp((p.now_s - p.pos + l.from_s)::double precision), to_timestamp((p.now_s - p.pos + l.from_s + l.seconds)::double precision)
    from l, p where p.pos >= l.from_s and p.pos < l.from_s + l.seconds;
$$;

-- Whose turn is it? Three tracks, then the next one in the queue; the one who has played stands at its end again. People who have left lose their place.
create or replace function public._club_advance(rid uuid, skip boolean default false) returns public.club_state
language plpgsql security definer set search_path = '' as $$
declare s public.club_state; q public.club_queue; t public.club_tracks; keep boolean;
begin
  insert into public.club_state (room_id) values (rid) on conflict (room_id) do nothing;
  select * into s from public.club_state where room_id = rid for update;
  delete from public.club_queue c where c.room_id = rid and not public.in_room(rid, c.user_id);
  if s.dj is not null and not skip and s.ends_at > now() and exists (select 1 from public.club_queue c where c.room_id = rid and c.user_id = s.dj) then return s; end if;
  if s.dj is null and not exists (select 1 from public.club_queue c where c.room_id = rid) then return s; end if;
  keep := s.dj is not null and s.set_left > 0;
  if keep then
    select * into q from public.club_queue c where c.room_id = rid and c.user_id = s.dj;
    keep := found;
  end if;
  if not keep then
    if s.dj is not null then update public.club_queue c set joined_at = clock_timestamp() where c.room_id = rid and c.user_id = s.dj; end if;
    select * into q from public.club_queue c where c.room_id = rid order by c.joined_at limit 1;
    if not found then
      update public.club_state set dj = null, track = null, started_at = null, ends_at = null, set_left = 0, fog = false, play = play + 1 where room_id = rid returning * into s;
      return s;
    end if;
    s.set_left := cardinality(q.picks);
  end if;
  select * into t from public.club_tracks c where c.id = q.picks[cardinality(q.picks) - s.set_left + 1];
  if not found then select * into t from public.club_tracks c order by c.sort limit 1; end if;
  insert into public.club_djs (user_id, plays) values (q.user_id, 1) on conflict (user_id) do update set plays = public.club_djs.plays + 1;
  -- three seconds for the phones to load it: nobody hears a cut beginning
  update public.club_state set dj = q.user_id, track = t.id, started_at = now() + interval '3 seconds', ends_at = now() + interval '3 seconds' + make_interval(secs => t.seconds::double precision),
         set_left = s.set_left - 1, play = play + 1, burst_at = null, hands_at = null
   where room_id = rid returning * into s;
  delete from public.club_likes l where l.room_id = rid and l.play < s.play - 1;
  perform public._place_emit(rid, 'club');
  return s;
end;
$$;

create or replace function public._club_json(rid uuid, me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.club_state := public._club_advance(rid); r record; crowd integer; hearts integer;
begin
  select count(*) into crowd from public.room_participants p where p.room_id = rid and p.left_at is null;
  select count(*) into hearts from public.club_likes l where l.room_id = rid and l.play = s.play;
  if s.dj is null then select * into r from public._club_radio(now());
  else select s.track as track, s.started_at as started_at, s.ends_at as ends_at into r; end if;
  return jsonb_build_object('now', now(), 'play', s.play, 'dj', public._person_json(s.dj), 'track', r.track, 'started_at', r.started_at, 'ends_at', r.ends_at,
    'set_left', s.set_left, 'light', s.light, 'fog', s.fog, 'hands_at', s.hands_at, 'burst_at', s.burst_at, 'likes', hearts,
    'liked', exists (select 1 from public.club_likes l where l.room_id = rid and l.play = s.play and l.user_id = me), 'crowd', crowd,
    'dj_likes', coalesce((select d.likes from public.club_djs d where d.user_id = s.dj), 0),
    'my_likes', coalesce((select d.likes from public.club_djs d where d.user_id = me), 0),
    'queue', (select coalesce(jsonb_agg(public._person_json(c.user_id) || jsonb_build_object('picks', case when c.user_id = me then to_jsonb(c.picks) end) order by c.user_id is not distinct from s.dj desc, c.joined_at), '[]'::jsonb)
                from public.club_queue c where c.room_id = rid));
end;
$$;

create or replace function public.club_now(venue_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room);
begin
  if not exists (select 1 from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'nightclub') then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._club_json(venue_room, me);
end;
$$;

-- 'join' (value: up to three tracks), 'pick' (change them), 'leave', 'like'; at the desk only: 'light' (0-5), 'fog', 'hands', 'skip'.
create or replace function public.club_do(venue_room uuid, act text, value jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); s public.club_state; list text[]; crowd integer; hearts integer;
begin
  if not exists (select 1 from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'nightclub') then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('club_action');
  s := public._club_advance(venue_room);
  if act in ('join', 'pick') then
    perform public._assert_not_restricted('chat');
    if jsonb_typeof(value) is distinct from 'array' or jsonb_array_length(value) not between 1 and 3 then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    select array_agg(x order by o) into list from jsonb_array_elements_text(value) with ordinality as e(x, o);
    if exists (select 1 from unnest(list) x where not exists (select 1 from public.club_tracks t where t.id = x)) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if act = 'join' then
      if (select count(*) from public.club_queue c where c.room_id = venue_room) >= 20 then raise exception 'room_full' using errcode = 'P0001'; end if;
      insert into public.club_queue (room_id, user_id, picks) values (venue_room, me, list) on conflict (room_id, user_id) do update set picks = excluded.picks where s.dj is distinct from me;
    else
      -- the one who plays keeps the list of this turn
      update public.club_queue c set picks = list where c.room_id = venue_room and c.user_id = me and s.dj is distinct from me;
    end if;
    perform public._club_advance(venue_room);
  elsif act = 'leave' then
    delete from public.club_queue c where c.room_id = venue_room and c.user_id = me;
    perform public._club_advance(venue_room);
  elsif act = 'like' then
    if s.dj is null or s.dj = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    insert into public.club_likes (room_id, play, user_id) values (venue_room, s.play, me) on conflict do nothing;
    if found then
      insert into public.club_djs (user_id, likes) values (s.dj, 1) on conflict (user_id) do update set likes = public.club_djs.likes + 1;
      select count(*) into crowd from public.room_participants p where p.room_id = venue_room and p.left_at is null;
      select count(*) into hearts from public.club_likes l where l.room_id = venue_room and l.play = s.play;
      -- half of the listeners, two at least where there are two: the hall goes wild, once a track
      if s.burst_at is null and hearts >= greatest(least(2, crowd - 1), ceil((crowd - 1) / 2.0), 1) then update public.club_state set burst_at = now() + interval '1 second' where room_id = venue_room; end if;
    end if;
  else
    if s.dj is distinct from me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if act = 'light' then update public.club_state set light = greatest(0, least(5, (value #>> '{}')::integer)) where room_id = venue_room;
    elsif act = 'fog' then update public.club_state set fog = (value #>> '{}')::boolean where room_id = venue_room;
    elsif act = 'hands' then
      if s.hands_at > now() - interval '20 seconds' then raise exception 'rate_limited' using errcode = 'P0001'; end if;
      update public.club_state set hands_at = now() + interval '1 second' where room_id = venue_room;
    elsif act = 'skip' then perform public._club_advance(venue_room, true);
    else raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  end if;
  perform public._place_emit(venue_room, 'club');
  return public._club_json(venue_room, me);
end;
$$;

-- ------------------------------------------------------------------ cinema
create table if not exists public.cinema_films (
  id      text primary key,
  seconds integer not null check (seconds between 30 and 10800),
  -- its place in the programme; null: only for private rooms
  slot    integer unique
);
alter table public.cinema_films enable row level security;
revoke all on public.cinema_films from anon, authenticated;
-- open films of the Blender Foundation (CC BY); src/features/places/engine/films.ts holds the same list, with addresses and credits
insert into public.cinema_films (id, seconds, slot) values
  ('caminandes', 90, 0), ('bunny', 597, 1), ('sintel', 888, 2), ('llamigos', 150, 3), ('steel', 734, 4), ('elephants', 654, 5)
on conflict (id) do update set seconds = excluded.seconds, slot = excluded.slot;

create table if not exists public.cinema_shows (
  room_id   uuid primary key references public.virtual_rooms(id) on delete cascade,
  film      text not null references public.cinema_films(id),
  starts_at timestamptz not null
);
create table if not exists public.cinema_tickets (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  film     text not null references public.cinema_films(id),
  first_at timestamptz not null default now(),
  times    integer not null default 1,
  last_show timestamptz not null,
  stars    integer check (stars between 1 and 5),
  primary key (user_id, film)
);
alter table public.cinema_shows enable row level security;
alter table public.cinema_tickets enable row level security;
revoke all on public.cinema_shows, public.cinema_tickets from anon, authenticated;

-- The programme: every film is followed by a break of four minutes, and each show begins at a whole minute. The list repeats for ever, counted from 1970.
create or replace function public._cinema_programme(t timestamptz) returns table (film text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with l as (select f.id, f.seconds, f.slot, (ceil(f.seconds / 60.0) * 60 + 240)::integer as room_s from public.cinema_films f where f.slot is not null),
       c as (select l.*, (sum(l.room_s) over (order by l.slot) - l.room_s)::bigint as from_s, (sum(l.room_s) over ())::bigint as whole from l),
       p as (select floor(extract(epoch from t))::bigint as now_s)
  select c.id, to_timestamp(x.s), to_timestamp(x.s + c.seconds)
    from c, p, lateral (select (p.now_s / c.whole + k) * c.whole + c.from_s as s from generate_series(-1, 1) k) x
   where x.s + c.room_s > p.now_s and x.s < p.now_s + c.whole
   order by x.s;
$$;

-- The show that runs or comes next in a room.
create or replace function public._cinema_show(rid uuid) returns table (film text, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.virtual_rooms v where v.id = rid and v.kind = 'open') then
    return query select * from public._cinema_programme(now()) limit 1;
  else
    return query select s.film, s.starts_at, s.starts_at + make_interval(secs => f.seconds) from public.cinema_shows s join public.cinema_films f on f.id = s.film
                  where s.room_id = rid and s.starts_at + make_interval(secs => f.seconds + 240) > now();
  end if;
end;
$$;

create or replace function public.cinema_now(venue_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); s record; k text;
begin
  select v.kind into k from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'cinema-hall';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into s from public._cinema_show(venue_room);
  return jsonb_build_object('now', now(), 'kind', k, 'film', s.film, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
    'next', case when k = 'open' then (select coalesce(jsonb_agg(jsonb_build_object('film', p.film, 'starts_at', p.starts_at) order by p.starts_at), '[]'::jsonb) from public._cinema_programme(now()) p) else '[]'::jsonb end,
    'tickets', (select coalesce(jsonb_object_agg(t.film, jsonb_build_object('times', t.times, 'stars', t.stars, 'first_at', t.first_at)), '{}'::jsonb) from public.cinema_tickets t where t.user_id = me),
    'stars', (select coalesce(jsonb_object_agg(x.film, jsonb_build_object('mean', x.mean, 'count', x.n)), '{}'::jsonb)
                from (select t.film, round(avg(t.stars), 1) as mean, count(t.stars) as n from public.cinema_tickets t where t.stars is not null group by t.film) x));
end;
$$;

-- Private room: the host chooses the film and when it begins (in 0 to 30 minutes). film = null takes it off.
create or replace function public.cinema_choose(venue_room uuid, film_id text, in_minutes integer default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room);
begin
  if not exists (select 1 from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'cinema-hall' and v.kind <> 'open' and (v.host_id = me or v.owner_id = me)) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  perform public._check_rate('cinema_action');
  if film_id is null then delete from public.cinema_shows s where s.room_id = venue_room;
  else
    if not exists (select 1 from public.cinema_films f where f.id = film_id) or coalesce(in_minutes, -1) not between 0 and 30 then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    insert into public.cinema_shows (room_id, film, starts_at) values (venue_room, film_id, now() + make_interval(mins => in_minutes, secs => 10))
    on conflict (room_id) do update set film = excluded.film, starts_at = excluded.starts_at;
  end if;
  perform public._place_emit(venue_room, 'cinema');
  return public.cinema_now(venue_room);
end;
$$;

-- The stub in the album: for whoever is there in the last quarter and came before the middle of the film. Once per show.
create or replace function public.cinema_stub(venue_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); s record; len interval;
begin
  perform public._check_rate('cinema_action');
  select * into s from public._cinema_show(venue_room);
  if s.film is null then return false; end if;
  len := s.ends_at - s.starts_at;
  if now() < s.starts_at + len * 0.75 or now() > s.ends_at + interval '2 minutes' then return false; end if;
  if not exists (select 1 from public.room_participants p where p.room_id = venue_room and p.user_id = me and p.left_at is null and p.joined_at <= s.starts_at + len * 0.5) then return false; end if;
  insert into public.cinema_tickets as t (user_id, film, last_show) values (me, s.film, s.starts_at)
  on conflict (user_id, film) do update set times = t.times + 1, last_show = excluded.last_show where t.last_show <> excluded.last_show;
  return found;
end;
$$;

create or replace function public.cinema_rate(film_id text, points integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if points not between 1 and 5 then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  perform public._check_rate('cinema_action');
  update public.cinema_tickets t set stars = points where t.user_id = me and t.film = film_id;
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
end;
$$;

-- ------------------------------------------------------------------ who may call what
do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('_place_me', '_place_emit', '_place_start', '_place_clean', '_place_week', '_place_first', '_place_result', '_club_radio', '_club_advance',
              '_club_json', '_cinema_programme', '_cinema_show', 'place_play', 'place_start', 'place_stand_up', 'place_tables', 'place_board', 'place_treat', 'club_now', 'club_do',
              'cinema_now', 'cinema_choose', 'cinema_stub', 'cinema_rate') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
