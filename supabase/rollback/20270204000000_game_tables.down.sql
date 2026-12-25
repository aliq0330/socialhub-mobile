-- Rollback of 20270204000000_game_tables.sql: every game is judged by game-referee again. Matches the table server holds are cancelled first (their
-- moves are only there; chip entries go back). Deploy an app without the table line first, or phones take the way back by themselves.
do $$
declare x record;
begin
  for x in select s.id from public.game_sessions s where s.status = 'in_progress' and s.judge = 'table' loop
    perform public._game_cancel(x.id);
  end loop;
end $$;

create or replace function public.referee_open(p_user uuid, p_room uuid, p_action_id uuid, p_attempt integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.game_room_participants;
  s public.game_sessions;
begin
  -- The caller was authenticated by the Edge Function; the platform's helpers read auth.uid().
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  if coalesce(p_attempt, 0) = 0 then
    perform public._check_rate(case when p_action_id is null then 'game_tick' else 'game_action' end);
  end if;
  select * into p from public.game_room_participants where room_id = p_room and user_id = p_user;
  if not found or p.status <> 'joined' then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  if p_action_id is not null and p.role <> 'player' then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  select * into s from public.game_sessions where room_id = p_room and status = 'in_progress';
  if not found then return '{}'::jsonb; end if;
  if not public._is_referee(s.game_id) then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  if p_action_id is not null and exists (select 1 from public.game_events e where e.session_id = s.id and e.actor_id = p_user and e.client_action_id = p_action_id) then
    return jsonb_build_object('duplicate', true);
  end if;
  return jsonb_build_object('session', s.id, 'game_id', s.game_id, 'version', s.version, 'now_ms', floor(extract(epoch from clock_timestamp()) * 1000),
    'match', jsonb_build_object('players', to_jsonb(s.players), 'active', to_jsonb(public._game_active(s.id)), 'phase', s.phase, 'round', s.round,
      'deadline', case when s.deadline is null then null else floor(extract(epoch from s.deadline) * 1000) end, 'state', s.state - 'views'));
end;
$$;

drop function if exists public.table_open(uuid, text);
drop function if exists public.table_who(uuid, text);
drop function if exists public.table_put(uuid, text, text, integer, jsonb, uuid[]);
drop function if exists public.table_lost(uuid);
drop function if exists public._table_members(uuid);
alter table public.game_sessions drop constraint if exists game_sessions_judge_check;
alter table public.game_sessions drop column if exists judge, drop column if exists table_at, drop column if exists table_lost_at;
drop table if exists public.table_games;
