-- Subway race: the Subway Game for 2 to 7 riders in one room, and server-verified leaderboards (solo and race) per day, week,
-- year and all time. docs/SUBWAY-GAME.md, docs/GAME-ENGINE.md.
--
-- Design:
--  * The room engine of Phase 7 runs the race: the host picks the number of riders (the room's max_players, 2..7). When the last
--    seat is taken the race starts by itself (manifest autoStart): a countdown phase with a server deadline (the phones show
--    3-2-1 against server_now), then the race phase. The host can still start early with game_start (others must be ready).
--  * Nobody's phone reports a time. A finished run is an input tape that the Edge Function `subway-verify` replays with the same
--    simulation the phone runs; only the time the replay produces is recorded, through the two service-role functions below.
--    Clients cannot call them (no grant), and nothing a client sends through game_act can finish a race: game_act only takes
--    "giveup". The race clock keeps running through crashes (the tape contains the respawns), so a crash costs time, not the race.
--  * Ghosts of the other riders travel on a separate private Broadcast topic `game:<room id>:ghost` that only the room's joined
--    players may send on and read, and only while the room is in progress. They are pictures, never results.
--  * Leaderboards: best verified time per user in the period; "day", "week" (from Monday) and "year" start at midnight
--    Europe/Istanbul. Solo counts only full runs that beat the ghost (the same rule as the local best time).
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20261212000000_subway_race.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('subway', 'reflex', '1.0.0', 2, 7, false, false, 3, 'flash-outline', 40,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "autoStart": true}')
on conflict (id) do nothing;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('subway_submit', 30, 600, 'Subway runs sent for verification per user per 10 minutes (solo and race)')
on conflict (action) do nothing;

-- Every verified run. Written only by subway_submit_record (service role); clients read it through subway_leaderboard().
create table if not exists public.subway_runs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  mode       text not null check (mode in ('solo', 'race')),
  time_ms    integer not null check (time_ms between 1000 and 600000),
  attempts   integer not null default 1 check (attempts between 1 and 100),
  won        boolean not null default false,
  session_id uuid references public.game_sessions (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.subway_runs is 'Server-verified Subway Game runs (input tape replayed by the subway-verify Edge Function). No client access.';
create index if not exists subway_runs_board_idx on public.subway_runs (mode, created_at desc);
create index if not exists subway_runs_user_idx on public.subway_runs (user_id, mode, time_ms);
create unique index if not exists subway_runs_session_user_idx on public.subway_runs (session_id, user_id) where session_id is not null;
alter table public.subway_runs enable row level security;
revoke all on public.subway_runs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The race handler (Phase 7 engine contract: {state, phase, deadline, round, event_type, event_payload, done, cancel})
-- ---------------------------------------------------------------------------

-- Seconds of the countdown before the race (the phones show the last three as 3-2-1), the race cap, the time the others still
-- get after the first rider finishes, and the network grace a submission gets after a deadline.
create or replace function public._subway_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'countdown' then 6 when 'limit_ms' then 180000 when 'after_first_ms' then 60000 when 'grace_ms' then 5000 end;
$$;

-- Ends the race: whoever is still riding is out, places and points are given (equal times share a place). Points per place:
-- (riders - place + 1) * 100, so _game_finish ranks by them; a rider who did not finish scores 0.
create or replace function public._subway_close(s public.game_sessions, st jsonb, ev text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n     int := cardinality(s.players);
  runs  jsonb := st->'runs';
  sc    jsonb := public._game_zero_scores(s.players);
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
      select 1 + count(*) into place from jsonb_each(runs) x
       where x.value->>'status' = 'finished' and (x.value->>'time_ms')::int < (r->>'time_ms')::int;
      runs := jsonb_set(runs, array[u::text], r || jsonb_build_object('place', place));
      sc := jsonb_set(sc, array[u::text], to_jsonb((n - place + 1) * 100));
    end if;
  end loop;
  st := st || jsonb_build_object('runs', runs, 'scores', sc);
  return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', 1, 'done', true,
                            'event_type', ev, 'event_payload', jsonb_build_object('runs', runs));
end;
$$;

create or replace function public._subway_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st      jsonb := s.state;
  start   timestamptz;
  me      jsonb;
  cut     int;
  elapsed int;
begin
  if kind = 'init' then
    start := now() + make_interval(secs => public._subway_const('countdown'));
    st := st || jsonb_build_object(
      'scores', public._game_zero_scores(s.players),
      'start_at', start,
      'cut_ms', public._subway_const('limit_ms'),
      'runs', (select jsonb_object_agg(p::text, jsonb_build_object('status', 'racing')) from unnest(s.players) p));
    return jsonb_build_object('state', st, 'phase', 'countdown', 'deadline', start, 'round', 1,
                              'event_type', 'SUBWAY_COUNTDOWN', 'event_payload', jsonb_build_object('start_at', start));
  end if;

  start := (st->>'start_at')::timestamptz;
  cut := (st->>'cut_ms')::int;
  if kind = 'timeout' then
    if s.phase = 'countdown' then
      return jsonb_build_object('state', st, 'phase', 'race', 'round', 1, 'event_type', 'SUBWAY_GO', 'event_payload', '{}'::jsonb,
                                'deadline', start + make_interval(secs => (cut + public._subway_const('grace_ms')) / 1000.0));
    elsif s.phase = 'race' then
      return public._subway_close(s, st, 'SUBWAY_TIME_UP');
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
    -- Only subway_submit_record (service role, after the Edge Function replayed the tape) gets here.
    if s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if me->>'status' <> 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    elapsed := floor(extract(epoch from now() - start) * 1000)::int;
    if (payload->>'time_ms')::int > cut then raise exception 'too_slow' using errcode = 'P0001'; end if;
    -- The tape cannot be shorter than the time that really went by (2 s for the clocks and the network).
    if (payload->>'time_ms')::int > elapsed + 2000 then raise exception 'too_fast' using errcode = 'P0001'; end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object(
            'status', 'finished', 'time_ms', (payload->>'time_ms')::int, 'attempts', (payload->>'attempts')::int));
    if not exists (select 1 from jsonb_each(s.state->'runs') x where x.value->>'status' = 'finished') then
      -- First rider home: the others get one more minute (never more than the race cap).
      st := st || jsonb_build_object('cut_ms', least(cut, elapsed + public._subway_const('after_first_ms')));
    end if;
  elsif kind = 'action' then
    raise exception 'invalid_action' using errcode = 'P0001';
  else
    return null;
  end if;

  if not exists (select 1 from jsonb_each(st->'runs') x where x.value->>'status' = 'racing') then
    return public._subway_close(s, st, 'SUBWAY_RESULTS');
  end if;
  return jsonb_build_object('state', st, 'phase', s.phase, 'round', 1,
    'deadline', case when s.phase = 'race'
                     then start + make_interval(secs => ((st->>'cut_ms')::int + public._subway_const('grace_ms')) / 1000.0)
                     else s.deadline end,
    'event_type', case kind when 'verified' then 'SUBWAY_FINISH' when 'leave' then 'SUBWAY_LEFT' else 'SUBWAY_GIVE_UP' end,
    'event_payload', jsonb_build_object('user_id', actor, 'run', st->'runs'->actor::text));
end;
$$;

-- Nothing in a race is secret: everyone sees every rider's status, time and place.
create or replace function public._subway_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'start_at', s.state->'start_at',
    'cut_ms', (s.state->>'cut_ms')::int,
    'limit_ms', public._subway_const('limit_ms'),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', u.p, 'status', s.state->'runs'->u.p::text->>'status',
               'time_ms', (s.state->'runs'->u.p::text->>'time_ms')::int,
               'attempts', (s.state->'runs'->u.p::text->>'attempts')::int,
               'place', (s.state->'runs'->u.p::text->>'place')::int) order by u.n), '[]'::jsonb)
             from unnest(s.players) with ordinality u(p, n)),
    'scores', s.state->'scores'
  );
$$;

-- ---------------------------------------------------------------------------
-- Engine hooks: the Phase 7 functions with a subway branch (bodies otherwise unchanged)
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
    else return '{}'::jsonb;
  end case;
end;
$$;

-- Starts a full room of an autoStart game (no host action, no ready check): the same steps as game_start.
-- Called with the room row locked by _game_join.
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
  if cardinality(players) < r.max_players or cardinality(players) < r.min_players then return; end if;
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (rid, r.game_id, players, jsonb_build_object('settings', r.settings), 'start', 0)
  returning * into s;
  res := public._game_dispatch(s, 'init', r.host_id, '{}'::jsonb);
  update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = rid;
  update public.game_invitations set status = 'expired' where room_id = rid and status = 'pending';
  perform public._game_apply(s, res, r.host_id, null);
end;
$$;

-- _game_join as in 20260901000000_games_phase7.sql, plus: the seat that fills an autoStart room starts it.
create or replace function public._game_join(rid uuid, me uuid, as_spectator boolean, by_code boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r  public.game_rooms;
  p  public.game_room_participants;
  invited boolean;
  players int;
begin
  select * into r from public.game_rooms where id = rid for update;
  if not found or public.is_blocked_between(r.host_id, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.game_room_participants where room_id = rid and user_id = me;
  if found and p.status = 'kicked' then raise exception 'kicked' using errcode = 'P0001'; end if;
  if found and p.status = 'joined' then
    -- Reconnect: nothing to do but say we are back.
    update public.game_room_participants set last_seen_at = now() where room_id = rid and user_id = me;
    return rid;
  end if;
  invited := exists (select 1 from public.game_invitations i where i.room_id = rid and i.receiver_id = me and i.status = 'pending' and i.expires_at > now());
  if not (r.visibility = 'public' or by_code or invited or (r.visibility = 'friends' and public.are_friends(r.host_id, me))) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if as_spectator then
    if not r.allow_spectators then raise exception 'no_spectators' using errcode = 'P0001'; end if;
    if r.status not in ('waiting', 'in_progress') then raise exception 'room_closed' using errcode = 'P0001'; end if;
  else
    if r.status = 'in_progress' then raise exception 'game_in_progress' using errcode = 'P0001'; end if;
    if r.status <> 'waiting' then raise exception 'room_closed' using errcode = 'P0001'; end if;
    select count(*) into players from public.game_room_participants x where x.room_id = rid and x.status = 'joined' and x.role = 'player';
    if players >= r.max_players then raise exception 'room_full' using errcode = 'P0001'; end if;
  end if;
  perform public._game_check_active_rooms(me);
  insert into public.game_room_participants (room_id, user_id, role, is_ready, status, joined_at, left_at, last_seen_at)
  values (rid, me, case when as_spectator then 'spectator' else 'player' end, false, 'joined', now(), null, now())
  on conflict (room_id, user_id) do update set role = excluded.role, is_ready = false, status = 'joined', joined_at = now(), left_at = null, last_seen_at = now();
  update public.game_invitations set status = 'accepted', responded_at = now() where room_id = rid and receiver_id = me and status = 'pending';
  update public.game_rooms set updated_at = now(), last_activity_at = now() where id = rid;
  perform public._game_emit(rid, 'lobby');
  if not as_spectator and players + 1 >= r.max_players then
    perform public._game_autostart(rid);
  end if;
  return rid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Submissions (service role only: called by the subway-verify Edge Function)
-- ---------------------------------------------------------------------------

-- Rate limit for a user the function names (the Edge Function calls with the service role, so auth.uid() is empty).
create or replace function public._subway_rate(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.chat_limits;
begin
  select * into l from public.chat_limits where action = 'subway_submit';
  perform pg_advisory_xact_lock(hashtextextended('rate:' || uid::text || ':subway_submit', 0));
  if (select count(*) from public.rate_events e
       where e.user_id = uid and e.action = 'subway_submit' and e.created_at > now() - make_interval(secs => l.window_seconds)) >= l.max_count then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.rate_events (user_id, action) values (uid, 'subway_submit');
end;
$$;

-- Step 1, before the (costly) replay: counts against the rate limit and checks that a race submission can still be taken.
create or replace function public.subway_submit_open(p_user uuid, p_mode text, p_room uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  if p_user is null or p_mode not in ('solo', 'race') then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  perform public._subway_rate(p_user);
  if p_mode = 'solo' then return jsonb_build_object('ok', true); end if;
  select * into s from public.game_sessions where room_id = p_room and status = 'in_progress' and game_id = 'subway';
  if not found then raise exception 'not_in_progress' using errcode = 'P0001'; end if;
  perform public._game_advance(s.id);
  select * into s from public.game_sessions where id = s.id;
  if s.status <> 'in_progress' or s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
  if s.state->'runs'->p_user::text->>'status' is distinct from 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'start_at', s.state->'start_at');
end;
$$;

-- Step 2, after the replay: records the verified time. Race: also finishes the rider in the room (and the race when nobody is
-- left riding). Returns the user's best times for the leaderboard periods.
create or replace function public.subway_submit_record(p_user uuid, p_mode text, p_room uuid, p_time_ms integer, p_attempts integer, p_won boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s   public.game_sessions;
  sid uuid := null;
begin
  if p_user is null or p_mode not in ('solo', 'race') or p_time_ms is null or p_time_ms not between 1000 and 600000
     or p_attempts is null or p_attempts not between 1 and 100 then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  if p_mode = 'race' then
    select id into sid from public.game_sessions where room_id = p_room and status = 'in_progress' and game_id = 'subway';
    if sid is null then raise exception 'not_in_progress' using errcode = 'P0001'; end if;
    perform public._game_advance(sid);
    select * into s from public.game_sessions where id = sid for update;
    if s.status <> 'in_progress' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if not (p_user = any (s.players)) then raise exception 'not_a_player' using errcode = 'P0001'; end if;
    -- The handler refuses a second finish, a time past the cut and a time shorter than the clock before anything is written.
    perform public._game_apply(s, public._game_dispatch(s, 'verified', p_user,
              jsonb_build_object('time_ms', p_time_ms, 'attempts', p_attempts)), p_user, null);
    insert into public.subway_runs (user_id, mode, time_ms, attempts, won, session_id)
    values (p_user, 'race', p_time_ms, p_attempts, coalesce(p_won, false), s.id);
  elsif coalesce(p_won, false) and p_attempts = 1 then
    insert into public.subway_runs (user_id, mode, time_ms, attempts, won) values (p_user, 'solo', p_time_ms, 1, true);
  end if;
  return jsonb_build_object('ok', true, 'recorded', p_mode = 'race' or (coalesce(p_won, false) and p_attempts = 1),
                            'best', public._subway_bests(p_user, p_mode));
end;
$$;

-- ---------------------------------------------------------------------------
-- Leaderboards
-- ---------------------------------------------------------------------------

-- Start of a leaderboard period: midnight Europe/Istanbul of today, of this week's Monday, of 1 January; or the beginning of time.
create or replace function public._subway_since(period text) returns timestamptz
language sql stable set search_path = '' as $$
  select case period
    when 'day'  then date_trunc('day',  now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'
    when 'week' then date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'
    when 'year' then date_trunc('year', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'
    else '-infinity'::timestamptz end;
$$;

create or replace function public._subway_bests(uid uuid, m text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(p.period, (select min(x.time_ms) from public.subway_runs x
                                     where x.user_id = uid and x.mode = m and x.created_at >= public._subway_since(p.period)))
  from unnest(array['day', 'week', 'year', 'all']) p(period);
$$;

-- Best verified time per user in the period, fastest first (equal times share a rank; the earlier one is listed first).
-- `me` is the caller's own row even when it is outside the first `lim`.
create or replace function public.subway_leaderboard(mode text default 'solo', period text default 'day', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz;
  n     int := greatest(1, least(coalesce(lim, 50), 100));
begin
  if mode not in ('solo', 'race') or period not in ('day', 'week', 'year', 'all') then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  since := public._subway_since(period);
  return (
    with best as (
      select distinct on (x.user_id) x.user_id, x.time_ms, x.attempts, x.created_at
      from public.subway_runs x
      where x.mode = subway_leaderboard.mode and x.created_at >= since
      order by x.user_id, x.time_ms, x.created_at
    ), ranked as (
      select b.*, rank() over (order by b.time_ms) as rk, row_number() over (order by b.time_ms, b.created_at, b.user_id) as rn
      from best b
      where not public.is_blocked_between(me, b.user_id)
    )
    select jsonb_build_object(
      'mode', subway_leaderboard.mode, 'period', period, 'since', case when since = '-infinity'::timestamptz then null else since end,
      'server_now', now(),
      'total', (select count(*) from ranked),
      'entries', (select coalesce(jsonb_agg(jsonb_build_object('rank', r.rk, 'user', public._game_profile(r.user_id), 'user_id', r.user_id,
                                 'time_ms', r.time_ms, 'attempts', r.attempts, 'at', r.created_at, 'is_me', r.user_id = me) order by r.rn), '[]'::jsonb)
                  from ranked r where r.rn <= n),
      'me', (select jsonb_build_object('rank', r.rk, 'time_ms', r.time_ms, 'attempts', r.attempts, 'at', r.created_at)
             from ranked r where r.user_id = me)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Ghost topic: `game:<room id>:ghost`, joined players of an in-progress subway room only (send and receive)
-- ---------------------------------------------------------------------------

create or replace function public.can_use_subway_ghost(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^game:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:ghost$'
      then exists (select 1 from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
                   where p.room_id = substr(topic, 6, 36)::uuid and p.user_id = (select auth.uid()) and p.status = 'joined'
                     and p.role = 'player' and r.game_id = 'subway' and r.status in ('waiting', 'in_progress'))
    else false
  end;
$$;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists subway_ghost_receive on realtime.messages';
    execute $p$create policy subway_ghost_receive on realtime.messages for select to authenticated
      using (public.can_use_subway_ghost((select realtime.topic())))$p$;
    execute 'drop policy if exists subway_ghost_send on realtime.messages';
    execute $p$create policy subway_ghost_send on realtime.messages for insert to authenticated
      with check (public.can_use_subway_ghost((select realtime.topic())))$p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public._subway_const(text), public._subway_close(public.game_sessions, jsonb, text),
  public._subway_handle(public.game_sessions, text, uuid, jsonb), public._subway_view(public.game_sessions, uuid),
  public._game_autostart(uuid), public._subway_rate(uuid), public._subway_since(text), public._subway_bests(uuid, text),
  public._game_settings(text, jsonb), public._game_dispatch(public.game_sessions, text, uuid, jsonb), public._game_view_of(public.game_sessions, uuid),
  public._game_join(uuid, uuid, boolean, boolean),
  public.subway_submit_open(uuid, text, uuid), public.subway_submit_record(uuid, text, uuid, integer, integer, boolean)
from public, anon, authenticated;

grant execute on function public.subway_submit_open(uuid, text, uuid), public.subway_submit_record(uuid, text, uuid, integer, integer, boolean)
to service_role;

revoke execute on function public.subway_leaderboard(text, text, integer), public.can_use_subway_ghost(text) from public, anon;
grant execute on function public.subway_leaderboard(text, text, integer), public.can_use_subway_ghost(text) to authenticated;
