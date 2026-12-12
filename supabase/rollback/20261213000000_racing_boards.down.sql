-- Rollback of 20261213000000_racing_boards.sql: drops the leaderboard and history functions and puts back the phase 2 versions of
-- _racing_const, _racing_handle and _racing_view (copied unchanged from 20261212100000_racing_race.sql). Verified runs and rooms stay.
-- A `crossed_ms` already stored in a running race's state is simply ignored by the phase 2 handler. Idempotent.

drop function if exists public.racing_leaderboard(text, integer, text, text, integer);
drop function if exists public.racing_history(integer);
drop index if exists public.game_sessions_racing_done_idx;

create or replace function public._racing_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'countdown' then 8 when 'limit_ms' then 600000 when 'after_first_ms' then 60000 when 'grace_ms' then 8000 end;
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

revoke execute on function
  public._racing_const(text), public._racing_handle(public.game_sessions, text, uuid, jsonb), public._racing_view(public.game_sessions, uuid)
from public, anon, authenticated;
