-- SocialHub Racing: the multiplayer race (2 to 8 drivers in one room), as a GHOST race (owner's decision, 2026-12-12).
-- docs/RACING-GAME.md §3, docs/HANDOFF-RACING.md, docs/GAME-ENGINE.md.
--
-- Design:
--  * The room engine of Phase 7 runs the race. The host picks the circuit, laps, mode and nitro (room settings, checked below) and
--    the number of seats (max_players, 2..8). When the last seat is taken the race starts by itself (manifest autoStart); the host
--    can start earlier with game_start when everyone else is ready. A countdown phase with a server deadline (start_at) lets every
--    phone build the circuit and show 3-2-1 against server_now; the green light is start_at for everyone.
--  * Every phone drives only its own car, on its own grid slot (its index in the session's player list). The other cars are
--    ghosts on the private Broadcast topic `game:<room id>:ghost` (pictures, never results; no contact between cars).
--  * Nobody's phone reports a time. A finished race is an input tape plus a car snapshot every 4 s, which the Edge Function
--    `racing-verify` replays with the same engine (src/features/games/racing/engine/verify.ts); only the replay's time, best lap
--    and drift score are recorded, through the two service-role functions below. Clients cannot call them (no grant), and nothing
--    a client sends through game_act can finish a race: game_act only takes "giveup".
--  * Order: classic and nitro mode by time; drift mode by drift score (then time). Only finishers are placed. Points per place
--    (drivers - place + 1) * 100, so _game_finish ranks by them.
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20261212100000_racing_race.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('racing', 'reflex', '1.0.0', 2, 8, false, false, 5, 'car-sport-outline', 45,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "autoStart": true}')
on conflict (id) do nothing;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('racing_submit', 20, 600, 'SocialHub Racing tapes sent for verification per user per 10 minutes')
on conflict (action) do nothing;

-- Every verified race result. Written only by racing_submit_record (service role); no client access (leaderboards: phase 3).
create table if not exists public.racing_runs (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  session_id  uuid references public.game_sessions (id) on delete set null,
  track_id    text not null check (track_id in ('city_night', 'coastal_highway', 'mountain_pass')),
  laps        integer not null check (laps in (1, 2, 3, 5)),
  mode        text not null check (mode in ('classic', 'nitro', 'drift')),
  vehicle_id  text not null check (vehicle_id ~ '^[a-z][a-z0-9_]{1,30}$'),
  time_ms     integer not null check (time_ms between 5000 and 600000),
  best_lap_ms integer not null check (best_lap_ms between 5000 and 600000),
  drift_score integer not null default 0 check (drift_score between 0 and 10000000),
  created_at  timestamptz not null default now()
);
comment on table public.racing_runs is 'Server-verified SocialHub Racing results (tape replayed by the racing-verify Edge Function). No client access.';
create index if not exists racing_runs_board_idx on public.racing_runs (track_id, laps, mode, created_at desc);
create index if not exists racing_runs_user_idx on public.racing_runs (user_id, created_at desc);
create unique index if not exists racing_runs_session_user_idx on public.racing_runs (session_id, user_id) where session_id is not null;
alter table public.racing_runs enable row level security;
revoke all on public.racing_runs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The race handler (Phase 7 engine contract: {state, phase, deadline, round, event_type, event_payload, done, cancel})
-- ---------------------------------------------------------------------------

-- Seconds of the countdown phase (the phones build the circuit, then show 3-2-1), the race cap (= engine RACE_LIMIT_SECONDS),
-- the time the others still get after the first driver finishes, and the network grace a submission gets after a deadline.
create or replace function public._racing_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'countdown' then 8 when 'limit_ms' then 600000 when 'after_first_ms' then 60000 when 'grace_ms' then 8000 end;
$$;

-- Ends the race: whoever is still driving is out; finishers get places and points (equal results share a place).
create or replace function public._racing_close(s public.game_sessions, st jsonb, ev text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n     int := cardinality(s.players);
  runs  jsonb := st->'runs';
  sc    jsonb := public._game_zero_scores(s.players);
  drift boolean := st->'settings'->>'mode' = 'drift';
  u     uuid;
  place int;
  r     jsonb;
begin
  foreach u in array s.players loop
    if runs->u::text->>'status' = 'racing' then
      runs := jsonb_set(runs, array[u::text], (runs->u::text) || '{"status": "dnf"}'::jsonb);
    end if;
  end loop;
  foreach u in array s.players loop
    r := runs->u::text;
    if r->>'status' = 'finished' then
      if drift then
        select 1 + count(*) into place from jsonb_each(runs) x
         where x.value->>'status' = 'finished'
           and ((x.value->>'drift_score')::int > (r->>'drift_score')::int
                or ((x.value->>'drift_score')::int = (r->>'drift_score')::int and (x.value->>'time_ms')::int < (r->>'time_ms')::int));
      else
        select 1 + count(*) into place from jsonb_each(runs) x
         where x.value->>'status' = 'finished' and (x.value->>'time_ms')::int < (r->>'time_ms')::int;
      end if;
      runs := jsonb_set(runs, array[u::text], r || jsonb_build_object('place', place));
      sc := jsonb_set(sc, array[u::text], to_jsonb((n - place + 1) * 100));
    end if;
  end loop;
  st := st || jsonb_build_object('runs', runs, 'scores', sc);
  return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', 1, 'done', true,
                            'event_type', ev, 'event_payload', jsonb_build_object('runs', runs));
end;
$$;

create or replace function public._racing_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st      jsonb := s.state;
  start   timestamptz;
  me      jsonb;
  cut     int;
  elapsed int;
begin
  if kind = 'init' then
    start := now() + make_interval(secs => public._racing_const('countdown'));
    st := st || jsonb_build_object(
      'scores', public._game_zero_scores(s.players),
      'start_at', start,
      'cut_ms', public._racing_const('limit_ms'),
      'runs', (select jsonb_object_agg(p::text, jsonb_build_object('status', 'racing')) from unnest(s.players) p));
    return jsonb_build_object('state', st, 'phase', 'countdown', 'deadline', start, 'round', 1,
                              'event_type', 'RACING_COUNTDOWN', 'event_payload', jsonb_build_object('start_at', start));
  end if;

  start := (st->>'start_at')::timestamptz;
  cut := (st->>'cut_ms')::int;
  if kind = 'timeout' then
    if s.phase = 'countdown' then
      return jsonb_build_object('state', st, 'phase', 'race', 'round', 1, 'event_type', 'RACING_GO', 'event_payload', '{}'::jsonb,
                                'deadline', start + make_interval(secs => (cut + public._racing_const('grace_ms')) / 1000.0));
    elsif s.phase = 'race' then
      return public._racing_close(s, st, 'RACING_TIME_UP');
    end if;
    return null;
  end if;

  me := st->'runs'->actor::text;
  if me is null then raise exception 'not_a_player' using errcode = 'P0001'; end if;

  if kind = 'leave' or (kind = 'action' and payload->>'type' = 'giveup') then
    if me->>'status' <> 'racing' then
      if kind = 'leave' then return null; end if;
      raise exception 'already_finished' using errcode = 'P0001';
    end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object('status', case when kind = 'leave' then 'left' else 'dnf' end));
  elsif kind = 'verified' then
    -- Only racing_submit_record (service role, after the Edge Function replayed the tape) gets here.
    if s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if me->>'status' <> 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    elapsed := floor(extract(epoch from now() - start) * 1000)::int;
    if (payload->>'time_ms')::int > cut then raise exception 'too_slow' using errcode = 'P0001'; end if;
    -- The replayed race cannot be longer than the time that really went by since the green light (2 s for clocks and network).
    if (payload->>'time_ms')::int > elapsed + 2000 then raise exception 'too_fast' using errcode = 'P0001'; end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object(
            'status', 'finished', 'time_ms', (payload->>'time_ms')::int, 'best_lap_ms', (payload->>'best_lap_ms')::int,
            'drift_score', (payload->>'drift_score')::int, 'vehicle_id', payload->>'vehicle_id'));
    if not exists (select 1 from jsonb_each(s.state->'runs') x where x.value->>'status' = 'finished') then
      -- First driver home: the others get one more minute (never more than the race cap).
      st := st || jsonb_build_object('cut_ms', least(cut, elapsed + public._racing_const('after_first_ms')));
    end if;
  elsif kind = 'action' then
    raise exception 'invalid_action' using errcode = 'P0001';
  else
    return null;
  end if;

  if not exists (select 1 from jsonb_each(st->'runs') x where x.value->>'status' = 'racing') then
    return public._racing_close(s, st, 'RACING_RESULTS');
  end if;
  return jsonb_build_object('state', st, 'phase', s.phase, 'round', 1,
    'deadline', case when s.phase = 'race'
                     then start + make_interval(secs => ((st->>'cut_ms')::int + public._racing_const('grace_ms')) / 1000.0)
                     else s.deadline end,
    'event_type', case kind when 'verified' then 'RACING_FINISH' when 'leave' then 'RACING_LEFT' else 'RACING_GIVE_UP' end,
    'event_payload', jsonb_build_object('user_id', actor, 'run', st->'runs'->actor::text));
end;
$$;

-- Nothing in a race is secret. `slot` is the driver's grid slot (0-based place in the player list), which the replay also uses.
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
               'place', (s.state->'runs'->u.p::text->>'place')::int) order by u.n), '[]'::jsonb)
             from unnest(s.players) with ordinality u(p, n)),
    'scores', s.state->'scores'
  );
$$;

-- ---------------------------------------------------------------------------
-- Engine hooks: the functions of 20261212000000_subway_race.sql with a racing branch (bodies otherwise unchanged)
-- ---------------------------------------------------------------------------

create or replace function public._game_settings(gid text, s jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := coalesce(s, '{}'::jsonb);
  t text; n int;
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  if gid = 'trivia' then
    t := coalesce(v->>'category', 'mixed');
    if t not in ('mixed', 'general', 'science', 'technology', 'history', 'geography', 'sports', 'cinema', 'music', 'art', 'entertainment') then
      raise exception 'invalid_settings' using errcode = 'P0001';
    end if;
    n := coalesce((v->>'rounds')::int, 10);
    if n not in (5, 10, 15) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('category', t, 'rounds', n, 'seconds', greatest(10, least(30, coalesce((v->>'seconds')::int, 15))));
  elsif gid = 'word_chain' then
    t := coalesce(v->>'lang', 'tr');
    if t not in ('tr', 'en') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('lang', t,
      'seconds', greatest(10, least(60, coalesce((v->>'seconds')::int, 25))),
      'lives', greatest(1, least(3, coalesce((v->>'lives')::int, 2))),
      'max_words', greatest(10, least(60, coalesce((v->>'max_words')::int, 30))));
  elsif gid = 'memory' then
    t := coalesce(v->>'difficulty', 'medium');
    if t not in ('easy', 'medium', 'hard', 'expert') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('difficulty', t, 'seconds', greatest(10, least(60, coalesce((v->>'seconds')::int, 20))));
  elsif gid = 'subway' then
    -- The race has no settings: the course and the rules are the same for everyone; the seats are the room's max_players.
    return '{}'::jsonb;
  elsif gid = 'racing' then
    -- The circuit, laps, mode and nitro; the seats are the room's max_players. The same lists as engine/verify.ts validSettings.
    t := coalesce(v->>'track', 'city_night');
    if t not in ('city_night', 'coastal_highway', 'mountain_pass') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    n := coalesce((v->>'laps')::int, 3);
    if n not in (1, 2, 3, 5) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if coalesce(v->>'mode', 'classic') not in ('classic', 'nitro', 'drift') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if jsonb_typeof(coalesce(v->'nitro', 'true'::jsonb)) <> 'boolean' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('track', t, 'laps', n, 'mode', coalesce(v->>'mode', 'classic'), 'nitro', coalesce((v->>'nitro')::boolean, true));
  end if;
  raise exception 'unknown_game' using errcode = 'P0001';
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'invalid_settings' using errcode = 'P0001';
end;
$$;

create or replace function public._game_dispatch(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  case s.game_id
    when 'trivia' then return public._trivia_handle(s, kind, actor, payload);
    when 'word_chain' then return public._word_handle(s, kind, actor, payload);
    when 'memory' then return public._memory_handle(s, kind, actor, payload);
    when 'subway' then return public._subway_handle(s, kind, actor, payload);
    when 'racing' then return public._racing_handle(s, kind, actor, payload);
    else raise exception 'unknown_game' using errcode = 'P0001';
  end case;
end;
$$;

create or replace function public._game_view_of(s public.game_sessions, viewer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  case s.game_id
    when 'trivia' then return public._trivia_view(s, viewer);
    when 'word_chain' then return public._word_view(s, viewer);
    when 'memory' then return public._memory_view(s, viewer);
    when 'subway' then return public._subway_view(s, viewer);
    when 'racing' then return public._racing_view(s, viewer);
    else return '{}'::jsonb;
  end case;
end;
$$;

-- ---------------------------------------------------------------------------
-- Submissions (service role only: called by the racing-verify Edge Function)
-- ---------------------------------------------------------------------------

create or replace function public._racing_rate(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.chat_limits;
begin
  select * into l from public.chat_limits where action = 'racing_submit';
  perform pg_advisory_xact_lock(hashtextextended('rate:' || uid::text || ':racing_submit', 0));
  if (select count(*) from public.rate_events e
       where e.user_id = uid and e.action = 'racing_submit' and e.created_at > now() - make_interval(secs => l.window_seconds)) >= l.max_count then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.rate_events (user_id, action) values (uid, 'racing_submit');
end;
$$;

-- Step 1, before the (costly) replay: counts against the rate limit, checks that the driver can still finish, and returns what
-- the replay needs from the server (never from the phone): the room's settings and the driver's grid slot.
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
                            'slot', array_position(s.players, p_user) - 1);
end;
$$;

-- Step 2, after the replay: records the verified result and finishes the driver in the room (and the race when nobody is left).
create or replace function public.racing_submit_record(p_user uuid, p_room uuid, p_time_ms integer, p_best_lap_ms integer,
                                                       p_drift_score integer, p_vehicle text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s   public.game_sessions;
  sid uuid := null;
begin
  if p_user is null or p_time_ms is null or p_time_ms not between 5000 and 600000 or p_best_lap_ms is null
     or p_best_lap_ms not between 5000 and p_time_ms or p_drift_score is null or p_drift_score not between 0 and 10000000
     or p_vehicle is null or p_vehicle !~ '^[a-z][a-z0-9_]{1,30}$' then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  select id into sid from public.game_sessions where room_id = p_room and status = 'in_progress' and game_id = 'racing';
  if sid is null then raise exception 'not_in_progress' using errcode = 'P0001'; end if;
  perform public._game_advance(sid);
  select * into s from public.game_sessions where id = sid for update;
  if s.status <> 'in_progress' then raise exception 'not_racing' using errcode = 'P0001'; end if;
  if not (p_user = any (s.players)) then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  -- The handler refuses a second finish, a time past the cut and a time shorter than the clock before anything is written.
  perform public._game_apply(s, public._game_dispatch(s, 'verified', p_user, jsonb_build_object(
            'time_ms', p_time_ms, 'best_lap_ms', p_best_lap_ms, 'drift_score', p_drift_score, 'vehicle_id', p_vehicle)), p_user, null);
  insert into public.racing_runs (user_id, session_id, track_id, laps, mode, vehicle_id, time_ms, best_lap_ms, drift_score)
  values (p_user, s.id, s.state->'settings'->>'track', (s.state->'settings'->>'laps')::int, s.state->'settings'->>'mode',
          p_vehicle, p_time_ms, p_best_lap_ms, p_drift_score);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Ghost topic `game:<room id>:ghost`: the subway function now also admits joined players of a waiting / in-progress racing room
-- (the policies subway_ghost_receive / subway_ghost_send already call it). Body otherwise as in 20261212000000_subway_race.sql.
-- ---------------------------------------------------------------------------

create or replace function public.can_use_subway_ghost(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^game:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:ghost$'
      then exists (select 1 from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
                   where p.room_id = substr(topic, 6, 36)::uuid and p.user_id = (select auth.uid()) and p.status = 'joined'
                     and p.role = 'player' and r.game_id in ('subway', 'racing') and r.status in ('waiting', 'in_progress'))
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public._racing_const(text), public._racing_close(public.game_sessions, jsonb, text),
  public._racing_handle(public.game_sessions, text, uuid, jsonb), public._racing_view(public.game_sessions, uuid),
  public._racing_rate(uuid),
  public._game_settings(text, jsonb), public._game_dispatch(public.game_sessions, text, uuid, jsonb), public._game_view_of(public.game_sessions, uuid),
  public.racing_submit_open(uuid, uuid), public.racing_submit_record(uuid, uuid, integer, integer, integer, text)
from public, anon, authenticated;

grant execute on function public.racing_submit_open(uuid, uuid), public.racing_submit_record(uuid, uuid, integer, integer, integer, text)
to service_role;

revoke execute on function public.can_use_subway_ghost(text) from public, anon;
grant execute on function public.can_use_subway_ghost(text) to authenticated;
