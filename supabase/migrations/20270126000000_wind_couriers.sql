-- Rüzgâr Kuryeleri (game id `subway`): five courses, three levels and obstacles that stand somewhere else in every run. docs/SUBWAY-GAME.md
--
--  * A room chooses the course and the level (`course`, `difficulty`); the server draws the seed of the obstacles when the race begins, so
--    every rider meets the same ones and nobody knows them before.
--  * The verifier rides a race with the course, level and seed of the ROOM (subway_submit_open hands them out), never with the phone's.
--  * Best times are kept per course and level. The runs of the old single line stay in the table without a course and are not listed any more:
--    their times cannot be compared with the new courses.
-- Function bodies otherwise as in 20261212000000_subway_race.sql and 20261227000000_game_referee.sql (_game_settings).
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20270126000000_wind_couriers.down.sql.

alter table public.subway_runs add column if not exists course text;
alter table public.subway_runs add column if not exists level text;
alter table public.subway_runs add column if not exists seed integer;
alter table public.subway_runs drop constraint if exists subway_runs_course_check;
alter table public.subway_runs add constraint subway_runs_course_check check (
  (course is null and level is null and seed is null)
  or (course is not null and level is not null and seed is not null and seed >= 1
      and course in ('reef', 'canyon', 'bosphorus', 'glacier', 'volcano') and level in ('easy', 'medium', 'hard')));
create index if not exists subway_runs_course_idx on public.subway_runs (mode, course, level, created_at desc);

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
    -- Rüzgâr Kuryeleri: the course and the level; the seats are the room's max_players. The same lists as engine/rules.ts.
    t := coalesce(v->>'course', 'canyon');
    if t not in ('reef', 'canyon', 'bosphorus', 'glacier', 'volcano') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if coalesce(v->>'difficulty', 'easy') not in ('easy', 'medium', 'hard') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('course', t, 'difficulty', coalesce(v->>'difficulty', 'easy'));
  elsif gid = 'racing' then
    -- The circuit, laps, mode and nitro; the seats are the room's max_players. The same lists as engine/verify.ts validSettings.
    t := coalesce(v->>'track', 'city_night');
    if t not in ('city_night', 'coastal_highway', 'mountain_pass') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    n := coalesce((v->>'laps')::int, 3);
    if n not in (1, 2, 3, 5) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if coalesce(v->>'mode', 'classic') not in ('classic', 'nitro', 'drift') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if jsonb_typeof(coalesce(v->'nitro', 'true'::jsonb)) <> 'boolean' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('track', t, 'laps', n, 'mode', coalesce(v->>'mode', 'classic'), 'nitro', coalesce((v->>'nitro')::boolean, true));
  elsif public._is_referee(gid) then
    return public._referee_settings(gid, v);
  end if;
  raise exception 'unknown_game' using errcode = 'P0001';
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'invalid_settings' using errcode = 'P0001';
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

create or replace function public._subway_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'start_at', s.state->'start_at',
    'course', coalesce(s.state->'settings'->>'course', 'canyon'),
    'level', coalesce(s.state->'settings'->>'difficulty', 'easy'),
    'seed', coalesce((s.state->>'seed')::int, 1),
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
  -- What the verifier has to ride comes from the room, never from the phone.
  return jsonb_build_object('ok', true, 'start_at', s.state->'start_at', 'course', coalesce(s.state->'settings'->>'course', 'canyon'),
                            'level', coalesce(s.state->'settings'->>'difficulty', 'easy'), 'seed', coalesce((s.state->>'seed')::int, 1));
end;
$$;

drop function if exists public._subway_bests(uuid, text);
create or replace function public._subway_bests(uid uuid, m text, c text, l text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(p.period, (select min(x.time_ms) from public.subway_runs x
                                     where x.user_id = uid and x.mode = m and x.course = c and x.level = l and x.created_at >= public._subway_since(p.period)))
  from unnest(array['day', 'week', 'year', 'all']) p(period);
$$;

drop function if exists public.subway_submit_record(uuid, text, uuid, integer, integer, boolean);
create or replace function public.subway_submit_record(p_user uuid, p_mode text, p_room uuid, p_time_ms integer, p_attempts integer, p_won boolean,
                                                       p_course text, p_level text, p_seed integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s   public.game_sessions;
  sid uuid := null;
begin
  if p_user is null or p_mode not in ('solo', 'race') or p_time_ms is null or p_time_ms not between 1000 and 600000
     or p_attempts is null or p_attempts not between 1 and 100
     or p_course is null or p_course not in ('reef', 'canyon', 'bosphorus', 'glacier', 'volcano')
     or p_level is null or p_level not in ('easy', 'medium', 'hard') or p_seed is null or p_seed < 1 then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  if p_mode = 'race' then
    select id into sid from public.game_sessions where room_id = p_room and status = 'in_progress' and game_id = 'subway';
    if sid is null then raise exception 'not_in_progress' using errcode = 'P0001'; end if;
    perform public._game_advance(sid);
    select * into s from public.game_sessions where id = sid for update;
    if s.status <> 'in_progress' then raise exception 'not_racing' using errcode = 'P0001'; end if;
    if not (p_user = any (s.players)) then raise exception 'not_a_player' using errcode = 'P0001'; end if;
    if p_course <> coalesce(s.state->'settings'->>'course', 'canyon') or p_level <> coalesce(s.state->'settings'->>'difficulty', 'easy')
       or p_seed <> coalesce((s.state->>'seed')::int, 1) then
      raise exception 'invalid_action' using errcode = 'P0001';
    end if;
    -- The handler refuses a second finish, a time past the cut and a time shorter than the clock before anything is written.
    perform public._game_apply(s, public._game_dispatch(s, 'verified', p_user,
              jsonb_build_object('time_ms', p_time_ms, 'attempts', p_attempts)), p_user, null);
    insert into public.subway_runs (user_id, mode, time_ms, attempts, won, session_id, course, level, seed)
    values (p_user, 'race', p_time_ms, p_attempts, coalesce(p_won, false), s.id, p_course, p_level, p_seed);
  else
    -- Alone every finished run counts, whether or not the rival courier was beaten.
    insert into public.subway_runs (user_id, mode, time_ms, attempts, won, course, level, seed)
    values (p_user, 'solo', p_time_ms, p_attempts, coalesce(p_won, false), p_course, p_level, p_seed);
  end if;
  return jsonb_build_object('ok', true, 'recorded', true, 'best', public._subway_bests(p_user, p_mode, p_course, p_level));
end;
$$;

-- Best verified time per user on one course and level in the period, fastest first. The two new parameters have defaults, so an app that was not
-- updated yet still gets a list.
drop function if exists public.subway_leaderboard(text, text, integer);
create or replace function public.subway_leaderboard(mode text default 'solo', period text default 'day', lim integer default 50,
                                                     course text default 'canyon', level text default 'easy') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz;
  n     int := greatest(1, least(coalesce(lim, 50), 100));
begin
  if mode not in ('solo', 'race') or period not in ('day', 'week', 'year', 'all')
     or course not in ('reef', 'canyon', 'bosphorus', 'glacier', 'volcano') or level not in ('easy', 'medium', 'hard') then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  since := public._subway_since(period);
  return (
    with best as (
      select distinct on (x.user_id) x.user_id, x.time_ms, x.attempts, x.created_at
      from public.subway_runs x
      where x.mode = subway_leaderboard.mode and x.course = subway_leaderboard.course and x.level = subway_leaderboard.level
        and x.created_at >= since
      order by x.user_id, x.time_ms, x.created_at
    ), ranked as (
      select b.*, rank() over (order by b.time_ms) as rk, row_number() over (order by b.time_ms, b.created_at, b.user_id) as rn
      from best b
      where not public.is_blocked_between(me, b.user_id)
    )
    select jsonb_build_object(
      'mode', subway_leaderboard.mode, 'course', subway_leaderboard.course, 'level', subway_leaderboard.level, 'period', period, 'since', case when since = '-infinity'::timestamptz then null else since end,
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

revoke execute on function
  public._game_settings(text, jsonb), public._subway_handle(public.game_sessions, text, uuid, jsonb), public._subway_view(public.game_sessions, uuid),
  public._subway_bests(uuid, text, text, text), public.subway_submit_open(uuid, text, uuid),
  public.subway_submit_record(uuid, text, uuid, integer, integer, boolean, text, text, integer)
from public, anon, authenticated;
grant execute on function public.subway_submit_open(uuid, text, uuid), public.subway_submit_record(uuid, text, uuid, integer, integer, boolean, text, text, integer)
to service_role;
revoke execute on function public.subway_leaderboard(text, text, integer, text, text) from public, anon;
grant execute on function public.subway_leaderboard(text, text, integer, text, text) to authenticated;
