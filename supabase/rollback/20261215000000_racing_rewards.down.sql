-- Rollback of 20261215000000_racing_rewards.sql: puts back _racing_car_ok, racing_set_car and _racing_view of
-- 20261214000000_racing_lobby.sql (copied unchanged), drops the award trigger, the reward functions and the reward tables
-- (XP, coins, unlocks and the reward history are LOST). Lobby cars that use a reward paint (8..13) stay and are drawn with the
-- car's own colour by the app. Run it BEFORE the phase 4 rollback (20261214000000_racing_lobby.down.sql). Idempotent.

drop trigger if exists game_sessions_racing_award on public.game_sessions;
drop function if exists public._racing_award();
drop function if exists public.rewards_me();
drop function if exists public.rewards_unlock(text);
drop function if exists public._racing_paint_owned(uuid, integer);
drop function if exists public._racing_reward(text, integer, integer, integer, boolean);
drop function if exists public._reward_level(integer);
drop function if exists public._reward_level_xp(integer);
drop function if exists public._reward_const(text);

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

drop table if exists public.reward_unlocks;
drop table if exists public.reward_items;
drop table if exists public.reward_events;
drop table if exists public.reward_profiles;
delete from public.chat_limits where action = 'reward_unlock';

revoke execute on function public._racing_car_ok(text, integer), public._racing_view(public.game_sessions, uuid) from public, anon, authenticated;
revoke execute on function public.racing_set_car(uuid, text, integer) from public, anon;
grant execute on function public.racing_set_car(uuid, text, integer) to authenticated;
