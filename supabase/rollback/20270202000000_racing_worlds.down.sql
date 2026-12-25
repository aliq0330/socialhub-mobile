-- Rollback of 20270202000000_racing_worlds.sql: back to three circuits. Runs on the three new ones are deleted (the old check does not
-- allow them), rooms still waiting on one of them go back to City Night. A race that is running on one has to be over first.

update public.game_rooms set settings = jsonb_set(settings, '{track}', '"city_night"')
  where game_id = 'racing' and settings->>'track' in ('neo_city', 'canyon_rise', 'desert_mirage');
delete from public.racing_runs where track_id not in ('city_night', 'coastal_highway', 'mountain_pass');
alter table public.racing_runs drop constraint if exists racing_runs_track_id_check;
alter table public.racing_runs add constraint racing_runs_track_id_check
  check (track_id in ('city_night', 'coastal_highway', 'mountain_pass'));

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
