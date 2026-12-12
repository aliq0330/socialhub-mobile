-- SocialHub Racing, phase 3: leaderboards per circuit, race history, the "crossed the line" mark and a tighter time bound.
-- docs/RACING-GAME.md §3 and §7, docs/HANDOFF-RACING.md (phase 3).
--
-- Design:
--  * racing_leaderboard(track, laps, mode, period, lim): each user's best verified result on that circuit with that number of laps
--    and that mode, for today / this week / this year (midnight Europe/Istanbul, public._subway_since) or all time. Classic and
--    nitro rank by time; drift ranks by drift score, then time. Blocked users are hidden both ways; the caller's own row comes back
--    as `me` even outside the list. Only racing_runs rows are used, and only racing_submit_record (service role, after the
--    Edge Function replayed the tape) writes them: nothing a phone claims is listed.
--  * racing_history(lim): the caller's last finished races (circuit, laps, mode, drivers, own place / time / status, the winner).
--  * "crossed": a driver's phone tells the room the moment it crosses the line (game_act {"type": "crossed"}). The server stores
--    its own clock (ms since the green light), never a time from the phone. The live board shows the driver as finishing, and
--    the verified result is bound by it:
--  * Tighter bound (slow motion): a replayed time may not be much SHORTER than the real time that went by between the green light
--    and the crossing (or the submission, when no mark arrived): crossing - time > 10 s + 5 % of time is refused (`behind_clock`).
--    A phone now keeps its race on the server's clock (missed time after the app was in the background is driven with the brake,
--    src/features/games/racing/engine/clock.ts), so an honest run is never more than a few seconds behind the wall clock.
--    The Phase 2 bound (time not longer than the elapsed time + 2 s, `too_fast`) is unchanged.
-- Depends on 20261212100000_racing_race.sql (and 20261212000000_subway_race.sql for _subway_since).
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20261213000000_racing_boards.down.sql.

create or replace function public._racing_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'countdown' then 8 when 'limit_ms' then 600000 when 'after_first_ms' then 60000 when 'grace_ms' then 8000
                when 'late_ms' then 10000 when 'late_pct' then 5 end;
$$;

create or replace function public._racing_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st      jsonb := s.state;
  start   timestamptz;
  me      jsonb;
  cut     int;
  elapsed int;
  ref     int;
  t       int;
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
  elapsed := floor(extract(epoch from now() - start) * 1000)::int;

  if kind = 'action' and payload->>'type' = 'crossed' then
    -- The phone crossed the line: remember the SERVER's race clock once (a second mark changes nothing).
    if s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if me->>'status' <> 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    if me ? 'crossed_ms' then return null; end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object('crossed_ms', elapsed));
    return jsonb_build_object('state', st, 'phase', s.phase, 'round', 1, 'deadline', s.deadline,
                              'event_type', 'RACING_CROSSED', 'event_payload', jsonb_build_object('user_id', actor, 'crossed_ms', elapsed));
  elsif kind = 'leave' or (kind = 'action' and payload->>'type' = 'giveup') then
    if me->>'status' <> 'racing' then
      if kind = 'leave' then return null; end if;
      raise exception 'already_finished' using errcode = 'P0001';
    end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object('status', case when kind = 'leave' then 'left' else 'dnf' end));
  elsif kind = 'verified' then
    -- Only racing_submit_record (service role, after the Edge Function replayed the tape) gets here.
    if s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if me->>'status' <> 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    t := (payload->>'time_ms')::int;
    if t > cut then raise exception 'too_slow' using errcode = 'P0001'; end if;
    -- The replayed race cannot be longer than the time that really went by since the green light (2 s for clocks and network).
    if t > elapsed + 2000 then raise exception 'too_fast' using errcode = 'P0001'; end if;
    -- ... nor much shorter than the time that went by until the phone crossed the line (or until now without a mark): a phone
    -- that ran its race in slow motion is refused.
    ref := least(coalesce((me->>'crossed_ms')::int, elapsed), elapsed);
    if ref - t > public._racing_const('late_ms') + t * public._racing_const('late_pct') / 100 then
      raise exception 'behind_clock' using errcode = 'P0001';
    end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object(
            'status', 'finished', 'time_ms', t, 'best_lap_ms', (payload->>'best_lap_ms')::int,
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

-- As in 20261212100000_racing_race.sql, plus `crossed_ms` (server clock when the phone crossed the line; null before).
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
    'scores', s.state->'scores'
  );
$$;

-- ---------------------------------------------------------------------------
-- Leaderboards
-- ---------------------------------------------------------------------------

-- Best verified result per user on one circuit / laps / mode in the period. Equal results share a rank (the earlier is listed first).
create or replace function public.racing_leaderboard(track text default 'city_night', laps integer default 3, mode text default 'classic',
                                                     period text default 'week', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz;
  n     int := greatest(1, least(coalesce(lim, 50), 100));
  drift boolean := racing_leaderboard.mode = 'drift';
begin
  if track not in ('city_night', 'coastal_highway', 'mountain_pass') or laps is null or laps not in (1, 2, 3, 5)
     or mode not in ('classic', 'nitro', 'drift') or period not in ('day', 'week', 'year', 'all') then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  since := public._subway_since(period);
  return (
    with best as (
      select distinct on (x.user_id) x.user_id, x.time_ms, x.best_lap_ms, x.drift_score, x.vehicle_id, x.created_at
      from public.racing_runs x
      where x.track_id = racing_leaderboard.track and x.laps = racing_leaderboard.laps and x.mode = racing_leaderboard.mode
        and x.created_at >= since
      order by x.user_id, case when drift then -x.drift_score else 0 end, x.time_ms, x.created_at
    ), ranked as (
      select b.*,
             rank() over (order by case when drift then -b.drift_score else 0 end, b.time_ms) as rk,
             row_number() over (order by case when drift then -b.drift_score else 0 end, b.time_ms, b.created_at, b.user_id) as rn
      from best b
      where not public.is_blocked_between(me, b.user_id)
    )
    select jsonb_build_object(
      'track', racing_leaderboard.track, 'laps', racing_leaderboard.laps, 'mode', racing_leaderboard.mode, 'period', period,
      'since', case when since = '-infinity'::timestamptz then null else since end,
      'server_now', now(),
      'total', (select count(*) from ranked),
      'entries', (select coalesce(jsonb_agg(jsonb_build_object('rank', r.rk, 'user', public._game_profile(r.user_id), 'user_id', r.user_id,
                                 'time_ms', r.time_ms, 'best_lap_ms', r.best_lap_ms, 'drift_score', r.drift_score, 'vehicle_id', r.vehicle_id,
                                 'at', r.created_at, 'is_me', r.user_id = me) order by r.rn), '[]'::jsonb)
                  from ranked r where r.rn <= n),
      'me', (select jsonb_build_object('rank', r.rk, 'time_ms', r.time_ms, 'best_lap_ms', r.best_lap_ms, 'drift_score', r.drift_score,
                                       'vehicle_id', r.vehicle_id, 'at', r.created_at)
             from ranked r where r.user_id = me)
    )
  );
end;
$$;

-- The caller's last finished races, newest first. Profiles of blocked users are not shown.
create or replace function public.racing_history(lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 20), 50));
begin
  return (
    select coalesce(jsonb_agg(h.item order by h.at desc), '[]'::jsonb)
    from (
      select s.completed_at as at, jsonb_build_object(
        'session_id', s.id,
        'at', s.completed_at,
        'track', s.state->'settings'->>'track',
        'laps', (s.state->'settings'->>'laps')::int,
        'mode', s.state->'settings'->>'mode',
        'drivers', cardinality(s.players),
        'status', s.state->'runs'->me::text->>'status',
        'place', (s.state->'runs'->me::text->>'place')::int,
        'time_ms', (s.state->'runs'->me::text->>'time_ms')::int,
        'best_lap_ms', (s.state->'runs'->me::text->>'best_lap_ms')::int,
        'drift_score', (s.state->'runs'->me::text->>'drift_score')::int,
        'vehicle_id', s.state->'runs'->me::text->>'vehicle_id',
        'winner', (select jsonb_build_object(
                     'user_id', w.key::uuid,
                     'user', case when public.is_blocked_between(me, w.key::uuid) then null else public._game_profile(w.key::uuid) end,
                     'time_ms', (w.value->>'time_ms')::int, 'drift_score', (w.value->>'drift_score')::int)
                   from jsonb_each(s.state->'runs') w
                   where (w.value->>'place')::int = 1
                   order by (w.value->>'time_ms')::int, w.key limit 1)
      ) as item
      from public.game_sessions s
      where s.game_id = 'racing' and s.status = 'completed' and me = any (s.players)
      order by s.completed_at desc nulls last
      limit n
    ) h
  );
end;
$$;

create index if not exists game_sessions_racing_done_idx on public.game_sessions (completed_at desc) where game_id = 'racing' and status = 'completed';

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public._racing_const(text), public._racing_handle(public.game_sessions, text, uuid, jsonb), public._racing_view(public.game_sessions, uuid)
from public, anon, authenticated;

revoke execute on function public.racing_leaderboard(text, integer, text, text, integer), public.racing_history(integer) from public, anon;
grant execute on function public.racing_leaderboard(text, integer, text, text, integer), public.racing_history(integer) to authenticated;
