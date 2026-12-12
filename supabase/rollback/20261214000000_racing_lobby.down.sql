-- Rollback of 20261214000000_racing_lobby.sql: puts back game_state (20260901000000_games_phase7.sql), _game_autostart
-- (20261212000000_subway_race.sql), _racing_view (20261213000000_racing_boards.sql) and racing_submit_open
-- (20261212100000_racing_race.sql), copied unchanged; drops the lobby cars, the quick-match timer and game_transfer_host.
-- Run it BEFORE the phase 3 rollback (20261213000000_racing_boards.down.sql). Rooms, sessions and verified runs stay. Idempotent.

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
  if r.status = 'waiting' then
    if r.last_activity_at < now() - interval '2 hours' then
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

drop function if exists public.racing_set_car(uuid, text, integer);
drop function if exists public.game_transfer_host(uuid, uuid);
drop function if exists public._game_lobby_of(public.game_rooms);
drop function if exists public._racing_car_ok(text, integer);
drop trigger if exists game_rooms_auto_start on public.game_rooms;
drop function if exists public._game_rooms_auto_start();
alter table public.game_rooms drop column if exists auto_start_at;
drop table if exists public.racing_lobby_cars;
delete from public.chat_limits where action in ('racing_car', 'game_host');
