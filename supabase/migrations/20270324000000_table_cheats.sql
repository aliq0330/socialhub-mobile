-- Holes found by the scan of the table games and the races (docs/ANTI-CHEAT.md, 2026-12-31).
-- 1. A match somebody slept through, or left to the computer, is not won by them. 2. Rüzgâr Kuryeleri: a race ridden in slow motion is refused, as in
-- Racing. 3. Racing: the mark "I crossed the line" cannot be made early to win time. 4. Racing: nobody drives a car they do not have.

CREATE OR REPLACE FUNCTION public._game_finish(sid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s      public.game_sessions;
  active uuid[];
  other  boolean;
  res    jsonb;
begin
  update public.game_sessions set status = 'completed', phase = 'done', deadline = null, completed_at = now()
    where id = sid and status = 'in_progress' returning * into s;
  if not found then return; end if;
  -- Whoever slept through the match (`gone`) or for whom a computer was still playing at the end (`absent`) has left it, even if they stand in the room.
  select coalesce(array_agg(u), '{}'::uuid[]) into active from unnest(public._game_active(s.id)) u
    where not coalesce(s.state->'gone' ? u::text, false) and not coalesce(s.state->'absent' ? u::text, false);
  -- All the winners are gone: the best of those who stayed have won.
  other := jsonb_typeof(s.state->'winners') = 'array' and jsonb_array_length(s.state->'winners') > 0
           and not exists (select 1 from unnest(active) u where s.state->'winners' ? u::text);
  with t as (
    select p as uid, coalesce((s.state->'scores'->>p::text)::int, 0) as sc, (p = any (active)) as present
    from unnest(s.players) p
  ), r as (
    select t.*, rank() over (order by present desc, sc desc) as rk,
           count(*) filter (where present) over (partition by present, sc) as same
    from t
  )
  insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata)
  select s.id, r.uid, s.game_id, s.room_id, r.sc, r.rk,
         case when not r.present then 'loss'
              when other then case when r.rk = 1 then 'win' else 'loss' end
              when jsonb_typeof(s.state->'winners') = 'array' then case when s.state->'winners' ? r.uid::text then 'win' else 'loss' end
              when r.rk = 1 and r.same = 1 then 'win'
              when r.rk = 1 then 'draw'
              else 'loss' end,
         greatest(0, extract(epoch from (now() - s.started_at))::int),
         jsonb_build_object('left', not r.present, 'players', cardinality(s.players))
  from r
  on conflict (session_id, user_id) do nothing;
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome) order by x.rank), '[]'::jsonb)
    into res from public.game_results x where x.session_id = s.id;
  update public.game_sessions set version = version + 1 where id = s.id returning * into s;
  insert into public.game_events (session_id, seq, type, payload) values (s.id, s.version, 'GAME_COMPLETED', jsonb_build_object('results', res));
  update public.game_rooms set status = 'completed', updated_at = now(), last_activity_at = now() where id = s.room_id and status = 'in_progress';
  perform public._game_emit(s.room_id, 'completed');
end;
$function$;

CREATE OR REPLACE FUNCTION public._racing_const(k text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case k when 'countdown' then 8 when 'limit_ms' then 600000 when 'after_first_ms' then 60000 when 'grace_ms' then 8000
                when 'late_ms' then 10000 when 'late_pct' then 5 when 'late_send_ms' then 25000 end;
$function$;

CREATE OR REPLACE FUNCTION public._racing_handle(s game_sessions, kind text, actor uuid, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- The mark is only the phone's word: one made before the replayed race could be over counts for nothing, and the tape has to follow it soon.
    ref := (me->>'crossed_ms')::int;
    ref := case when ref is null or ref + 2000 < t then elapsed else greatest(ref, elapsed - public._racing_const('late_send_ms')) end;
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
$function$;

CREATE OR REPLACE FUNCTION public._subway_const(k text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case k when 'countdown' then 6 when 'limit_ms' then 180000 when 'after_first_ms' then 60000 when 'grace_ms' then 5000
                when 'late_ms' then 10000 when 'late_pct' then 5 when 'late_send_ms' then 25000 end;
$function$;

CREATE OR REPLACE FUNCTION public._subway_handle(s game_sessions, kind text, actor uuid, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    start := now() + make_interval(secs => public._subway_const('countdown'));
    st := st || jsonb_build_object(
      'scores', public._game_zero_scores(s.players),
      'start_at', start,
      'cut_ms', public._subway_const('limit_ms'),
      -- The obstacles of this race are drawn from this number, the same for every rider (engine/layout.ts).
      'seed', 1 + floor(random() * 2147483645)::int,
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

  elapsed := floor(extract(epoch from now() - start) * 1000)::int;

  if kind = 'action' and payload->>'type' = 'crossed' then
    -- The phone crossed the line: remember the SERVER's clock once.
    if s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if me->>'status' <> 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    if me ? 'crossed_ms' then return null; end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object('crossed_ms', elapsed));
    return jsonb_build_object('state', st, 'phase', s.phase, 'round', 1, 'deadline', s.deadline,
                              'event_type', 'SUBWAY_CROSSED', 'event_payload', jsonb_build_object('user_id', actor, 'crossed_ms', elapsed));
  elsif kind = 'leave' or (kind = 'action' and payload->>'type' = 'giveup') then
    if me->>'status' <> 'racing' then
      if kind = 'leave' then return null; end if;
      raise exception 'already_finished' using errcode = 'P0001';
    end if;
    st := jsonb_set(st, array['runs', actor::text], me || jsonb_build_object('status', case when kind = 'leave' then 'left' else 'dnf' end));
  elsif kind = 'verified' then
    -- Only subway_submit_record (service role, after the Edge Function replayed the tape) gets here.
    if s.phase <> 'race' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if me->>'status' <> 'racing' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    t := (payload->>'time_ms')::int;
    if (payload->>'time_ms')::int > cut then raise exception 'too_slow' using errcode = 'P0001'; end if;
    -- The tape cannot be shorter than the time that really went by (2 s for the clocks and the network).
    if (payload->>'time_ms')::int > elapsed + 2000 then raise exception 'too_fast' using errcode = 'P0001'; end if;
    -- ... nor much shorter: who rides in slow motion, or tries the road again and again and sends the best ride, is refused (as in Racing).
    ref := (me->>'crossed_ms')::int;
    ref := case when ref is null or ref + 2000 < t then elapsed else greatest(ref, elapsed - public._subway_const('late_send_ms')) end;
    if ref - t > public._subway_const('late_ms') + t * public._subway_const('late_pct') / 100 then
      raise exception 'behind_clock' using errcode = 'P0001';
    end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.racing_submit_record(p_user uuid, p_room uuid, p_time_ms integer, p_best_lap_ms integer, p_drift_score integer, p_vehicle text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Without a choice in the waiting room the phone names the car: only one of its own, or anybody could drive the fastest without having it.
  -- (Whoever never opened a shop gets the cars everybody has now.)
  perform public._economy_ensure_user(p_user);
  if not exists (select 1 from public.racing_lobby_cars c where c.room_id = p_room and c.user_id = p_user) and not public._racing_vehicle_owned(p_user, p_vehicle) then
    raise exception 'item_locked' using errcode = 'P0001';
  end if;
  -- The handler refuses a second finish, a time past the cut and a time shorter than the clock before anything is written.
  perform public._game_apply(s, public._game_dispatch(s, 'verified', p_user, jsonb_build_object(
            'time_ms', p_time_ms, 'best_lap_ms', p_best_lap_ms, 'drift_score', p_drift_score, 'vehicle_id', p_vehicle)), p_user, null);
  insert into public.racing_runs (user_id, session_id, track_id, laps, mode, vehicle_id, time_ms, best_lap_ms, drift_score)
  values (p_user, s.id, s.state->'settings'->>'track', (s.state->'settings'->>'laps')::int, s.state->'settings'->>'mode',
          p_vehicle, p_time_ms, p_best_lap_ms, p_drift_score);
  return jsonb_build_object('ok', true);
end;
$function$;
