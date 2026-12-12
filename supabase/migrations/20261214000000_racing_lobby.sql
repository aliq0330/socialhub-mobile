-- SocialHub Racing, phase 4: lobby polish. docs/RACING-GAME.md §3 and §9, docs/HANDOFF-RACING.md (phase 4).
--
-- Design:
--  * Car and paint per driver, chosen in the lobby: racing_set_car(room, vehicle, paint) stores the choice in racing_lobby_cars
--    (one row per room and driver; checked against the car list and the paint range of src/features/games/racing/engine/vehicles.ts,
--    a test compares the two lists). Only while the room waits: once the race starts the choice is locked, so the race view
--    (`cars`) and racing_submit_open (`car`) give the car the driver chose. The Edge Function replays the tape with THAT car and
--    refuses another one (`car_mismatch`): nobody drives the fast car while the lobby showed the slow one. A driver without a row
--    (an app version from before this migration) keeps the phase 2 behaviour: the car the phone sends.
--    game_state gives the lobby's cars to everybody who can see the room (`lobby.cars`), so the list shows who drives what.
--  * Quick match of a race game (autoStart: racing, subway): the room is built with 2 to 4 people and 8 seats, so it never filled up
--    and waited for its host to press start. Now it starts by itself 20 s after it was built (or after "play again"):
--    game_rooms.auto_start_at (set by a trigger when a quick-match room of an autoStart game starts waiting, cleared when it starts).
--    game_state starts a room whose timer ran out (lazily, like every other timer of the room engine) with at least 2 drivers;
--    with fewer it becomes an ordinary lobby. game_state gives the time as `lobby.auto_start_at` for the countdown.
--  * Host hand-over: the host who is gone for 90 s is replaced also on the results screen (before, only in the lobby: a gone host
--    locked "play again"). game_transfer_host(room, target): the host hands the room to another joined player (lobby or results).
-- Bodies copied from earlier migrations are unchanged except where the comments above say: game_state (20260901000000_games_phase7),
-- _game_autostart (20261212000000_subway_race), _racing_view (20261213000000_racing_boards), racing_submit_open (20261212100000_racing_race).
-- Depends on 20261213000000_racing_boards.sql. Idempotent: safe to run twice. Rollback: supabase/rollback/20261214000000_racing_lobby.down.sql.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('racing_car', 30, 60, 'SocialHub Racing car / paint changes in a lobby per user per minute'),
  ('game_host', 20, 60, 'host hand-overs per user per minute')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Quick match: a race room starts by itself
-- ---------------------------------------------------------------------------

alter table public.game_rooms add column if not exists auto_start_at timestamptz;
comment on column public.game_rooms.auto_start_at is 'Quick-match room of an autoStart game: when it starts by itself (set by trigger game_rooms_auto_start).';

create or replace function public._game_rooms_auto_start() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'waiting' then
    new.auto_start_at := null;
  elsif (tg_op = 'INSERT' or old.status <> 'waiting') and new.source = 'matchmaking'
        and coalesce((select (g.manifest->>'autoStart')::boolean from public.games g where g.id = new.game_id), false) then
    new.auto_start_at := now() + interval '20 seconds';
  end if;
  return new;
end;
$$;
drop trigger if exists game_rooms_auto_start on public.game_rooms;
create trigger game_rooms_auto_start before insert or update of status on public.game_rooms
  for each row execute function public._game_rooms_auto_start();

-- ---------------------------------------------------------------------------
-- Cars in the lobby
-- ---------------------------------------------------------------------------

create table if not exists public.racing_lobby_cars (
  room_id    uuid not null references public.game_rooms (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  vehicle_id text not null,
  paint      integer not null default 0 check (paint between 0 and 63),
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
comment on table public.racing_lobby_cars is 'SocialHub Racing: the car and paint each driver chose in a room''s lobby (locked once the race starts). No client access: racing_set_car writes, game_state reads.';
alter table public.racing_lobby_cars enable row level security;
revoke all on public.racing_lobby_cars from anon, authenticated;

-- The cars and paints of src/features/games/racing/engine/vehicles.ts (VEHICLES ids; PAINTS has 8 entries, 0 = the car's own colour).
create or replace function public._racing_car_ok(vehicle text, paint integer) returns boolean
language sql immutable set search_path = '' as $$
  select vehicle in ('aurora_gt', 'vortex_r', 'nomad_x', 'falcon_s', 'pulse_e') and paint between 0 and 7;
$$;

create or replace function public.racing_set_car(room uuid, vehicle text, paint integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  perform public._check_rate('racing_car');
  if vehicle is null or paint is null or not public._racing_car_ok(vehicle, paint) then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  -- FOR SHARE: a start (game_start / _game_autostart lock the room FOR UPDATE) waits for this, or this sees the room started.
  select * into r from public.game_rooms where id = room for share;
  if not found or r.game_id <> 'racing' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if r.status <> 'waiting' then raise exception 'already_started' using errcode = 'P0001'; end if;
  insert into public.racing_lobby_cars (room_id, user_id, vehicle_id, paint) values (room, me, vehicle, paint)
  on conflict (room_id, user_id) do update set vehicle_id = excluded.vehicle_id, paint = excluded.paint, updated_at = now()
  where (racing_lobby_cars.vehicle_id, racing_lobby_cars.paint) is distinct from (excluded.vehicle_id, excluded.paint);
  if found then perform public._game_emit(room, 'lobby'); end if;
end;
$$;

-- What game_state adds for the lobby: the quick-match start time, and (racing) the cars of the joined drivers.
create or replace function public._game_lobby_of(r public.game_rooms) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('auto_start_at', r.auto_start_at)
      || case when r.game_id = 'racing' then jsonb_build_object('cars', (
           select coalesce(jsonb_object_agg(c.user_id::text, jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)), '{}'::jsonb)
           from public.racing_lobby_cars c
           join public.game_room_participants p on p.room_id = c.room_id and p.user_id = c.user_id and p.status = 'joined' and p.role = 'player'
           where c.room_id = r.id))
         else '{}'::jsonb end;
$$;

-- As in 20261213000000_racing_boards.sql, plus `cars` (the lobby's choice of every driver; locked while the race runs).
create or replace function public._racing_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'start_at', s.state->'start_at',
    'cut_ms', (s.state->>'cut_ms')::int,
    'limit_ms', public._racing_const('limit_ms'),
    'settings', s.state->'settings',
    'runs', (select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', u.p, 'slot', u.n - 1, 'status', s.state->'runs'->u.p::text->>'status',
               'time_ms', (s.state->'runs'->u.p::text->>'time_ms')::int,
               'best_lap_ms', (s.state->'runs'->u.p::text->>'best_lap_ms')::int,
               'drift_score', (s.state->'runs'->u.p::text->>'drift_score')::int,
               'vehicle_id', s.state->'runs'->u.p::text->>'vehicle_id',
               'crossed_ms', (s.state->'runs'->u.p::text->>'crossed_ms')::int,
               'place', (s.state->'runs'->u.p::text->>'place')::int) order by u.n), '[]'::jsonb)
             from unnest(s.players) with ordinality u(p, n)),
    'scores', s.state->'scores',
    'cars', (select coalesce(jsonb_object_agg(c.user_id::text, jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)), '{}'::jsonb)
             from public.racing_lobby_cars c where c.room_id = s.room_id and c.user_id = any (s.players))
  );
$$;

-- As in 20261212100000_racing_race.sql, plus `car` (the driver's lobby choice, null without one): the Edge Function replays with it.
create or replace function public.racing_submit_open(p_user uuid, p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  if p_user is null or p_room is null then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  perform public._racing_rate(p_user);
  select * into s from public.game_sessions where room_id = p_room and status = 'in_progress' and game_id = 'racing';
  if not found then raise exception 'not_in_progress' using errcode = 'P0001'; end if;
  perform public._game_advance(s.id);
  select * into s from public.game_sessions where id = s.id;
  if s.status <> 'in_progress' or s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
  if not (p_user = any (s.players)) then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  if s.state->'runs'->p_user::text->>'status' is distinct from 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'start_at', s.state->'start_at', 'settings', s.state->'settings',
                            'slot', array_position(s.players, p_user) - 1,
                            'car', (select jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)
                                    from public.racing_lobby_cars c where c.room_id = p_room and c.user_id = p_user));
end;
$$;

-- As in 20261212000000_subway_race.sql, plus: a quick-match room whose timer ran out starts with at least 2 drivers.
create or replace function public._game_autostart(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r       public.game_rooms;
  players uuid[];
  s       public.game_sessions;
  res     jsonb;
begin
  select * into r from public.game_rooms where id = rid for update;
  if not found or r.status <> 'waiting' then return; end if;
  if not coalesce((select (g.manifest->>'autoStart')::boolean from public.games g where g.id = r.game_id), false) then return; end if;
  select coalesce(array_agg(p.user_id order by p.joined_at, p.user_id), '{}'::uuid[]) into players
    from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player';
  if cardinality(players) < greatest(2, r.min_players) then return; end if;
  -- Full, or (quick match) the lobby timer ran out.
  if cardinality(players) < r.max_players and not (r.auto_start_at is not null and r.auto_start_at <= now()) then return; end if;
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (rid, r.game_id, players, jsonb_build_object('settings', r.settings), 'start', 0)
  returning * into s;
  res := public._game_dispatch(s, 'init', r.host_id, '{}'::jsonb);
  update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = rid;
  update public.game_invitations set status = 'expired' where room_id = rid and status = 'pending';
  perform public._game_apply(s, res, r.host_id, null);
end;
$$;

-- As in 20260901000000_games_phase7.sql, plus: the quick-match timer, host hand-over on the results screen, and `lobby`.
create or replace function public.game_state(room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  r   public.game_rooms;
  s   public.game_sessions;
  mine public.game_room_participants;
  nh  uuid;
  last_s public.game_sessions;
  v   jsonb;
begin
  if not public._game_can_view(room, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.game_room_participants where room_id = room and user_id = me;
  if found and mine.status = 'joined' and mine.last_seen_at < now() - interval '10 seconds' then
    update public.game_room_participants set last_seen_at = now() where room_id = room and user_id = me;
  end if;
  select * into s from public.game_sessions where room_id = room and status = 'in_progress';
  if found and s.deadline is not null and s.deadline <= now() then
    perform public._game_advance(s.id);
  end if;
  select * into r from public.game_rooms where id = room;
  -- Quick match of a race game: its lobby timer ran out -> the race starts with whoever is there (at least 2 drivers).
  if r.status = 'waiting' and r.auto_start_at is not null and r.auto_start_at <= now() then
    perform public._game_autostart(room);
    select * into r from public.game_rooms where id = room;
    if r.status = 'waiting' and r.auto_start_at is not null then
      -- Too few drivers left: an ordinary lobby from now on (the host starts, or the last seat does).
      update public.game_rooms set auto_start_at = null where id = room returning * into r;
    end if;
  end if;
  -- Host hand-over also on the results screen (a gone host would otherwise lock "play again").
  if r.status in ('waiting', 'completed') then
    if r.status = 'waiting' and r.last_activity_at < now() - interval '2 hours' then
      update public.game_rooms set status = 'expired', updated_at = now() where id = room returning * into r;
    elsif not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = r.host_id
                       and p.status = 'joined' and p.last_seen_at > now() - interval '90 seconds') then
      nh := public._game_pick_host(room, r.host_id);
      if nh is not null and nh <> r.host_id then
        update public.game_rooms set host_id = nh, updated_at = now() where id = room returning * into r;
        update public.game_room_participants set is_ready = true where room_id = room and user_id = nh;
        perform public._game_emit(room, 'lobby');
      end if;
    end if;
  end if;
  select * into last_s from public.game_sessions where room_id = room order by started_at desc limit 1;
  if last_s.id is not null and last_s.status <> 'cancelled' then v := public._game_view_of(last_s, me); end if;
  select * into mine from public.game_room_participants where room_id = room and user_id = me;
  return jsonb_build_object(
    'server_now', now(),
    'room', public._game_room_json(r, me),
    'lobby', public._game_lobby_of(r),
    'me', case when mine.user_id is not null then jsonb_build_object('role', mine.role, 'status', mine.status, 'is_ready', mine.is_ready) end,
    'participants', (select coalesce(jsonb_agg(jsonb_build_object(
                        'user', public._game_profile(p.user_id), 'user_id', p.user_id, 'role', p.role, 'is_ready', p.is_ready,
                        'status', p.status, 'online', p.last_seen_at > now() - interval '45 seconds', 'joined_at', p.joined_at)
                        order by p.joined_at, p.user_id), '[]'::jsonb)
                     from public.game_room_participants p where p.room_id = room and p.status = 'joined'),
    'session', case when last_s.id is null then null else jsonb_build_object(
                  'id', last_s.id, 'status', last_s.status, 'phase', last_s.phase, 'round', last_s.round, 'version', last_s.version,
                  'deadline', last_s.deadline, 'started_at', last_s.started_at, 'completed_at', last_s.completed_at,
                  'players', (select coalesce(jsonb_agg(public._game_profile(u.p) order by u.n), '[]'::jsonb) from unnest(last_s.players) with ordinality u(p, n)),
                  'active', to_jsonb(public._game_active(last_s.id)),
                  'scores', coalesce(v->'scores', last_s.state->'scores'),
                  'view', v) end,
    'results', (select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome,
                   'duration_seconds', x.duration_seconds, 'left', coalesce((x.metadata->>'left')::boolean, false)) order by x.rank, x.user_id), '[]'::jsonb)
                from public.game_results x where x.session_id = last_s.id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Host hand-over by the host
-- ---------------------------------------------------------------------------

create or replace function public.game_transfer_host(room uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  perform public._check_rate('game_host');
  if target is null or target = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Lock order as in game_leave_room: participant row, then room.
  perform 1 from public.game_room_participants p where p.room_id = room and p.user_id = target and p.status = 'joined' and p.role = 'player' for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me or r.status not in ('waiting', 'completed') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_rooms set host_id = target, updated_at = now(), last_activity_at = now() where id = room;
  update public.game_room_participants set is_ready = true where room_id = room and user_id in (me, target) and status = 'joined';
  perform public._game_emit(room, 'lobby');
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public._racing_car_ok(text, integer), public._game_lobby_of(public.game_rooms), public._racing_view(public.game_sessions, uuid),
  public._game_rooms_auto_start(), public._game_autostart(uuid),
  public.racing_submit_open(uuid, uuid)
from public, anon, authenticated;
grant execute on function public.racing_submit_open(uuid, uuid) to service_role;

revoke execute on function public.racing_set_car(uuid, text, integer), public.game_transfer_host(uuid, uuid), public.game_state(uuid) from public, anon;
grant execute on function public.racing_set_car(uuid, text, integer), public.game_transfer_host(uuid, uuid), public.game_state(uuid) to authenticated;
