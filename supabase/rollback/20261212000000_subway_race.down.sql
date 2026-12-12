-- Rollback of 20261212000000_subway_race.sql. Run only with the owner's approval; production has no staging copy.
-- DESTRUCTIVE for the Subway Game only: every subway room (with its sessions, events and results), every verified subway run and
-- the leaderboards are deleted, because the catalogue row they reference is removed. Other games and every other table are untouched.
-- The four engine functions are restored exactly as in 20260901000000_games_phase7.sql. Idempotent.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists subway_ghost_receive on realtime.messages';
    execute 'drop policy if exists subway_ghost_send on realtime.messages';
  end if;
end;
$$;
drop function if exists public.can_use_subway_ghost(text);
drop function if exists public.subway_leaderboard(text, text, integer);
drop function if exists public.subway_submit_record(uuid, text, uuid, integer, integer, boolean);
drop function if exists public.subway_submit_open(uuid, text, uuid);

-- The engine functions as in 20260901000000_games_phase7.sql (no subway branch, no auto start).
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
    else return '{}'::jsonb;
  end case;
end;
$$;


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
  return rid;
end;
$$;


drop function if exists public._game_autostart(uuid);
drop function if exists public._subway_bests(uuid, text);
drop function if exists public._subway_since(text);
drop function if exists public._subway_rate(uuid);
drop function if exists public._subway_view(public.game_sessions, uuid);
drop function if exists public._subway_handle(public.game_sessions, text, uuid, jsonb);
drop function if exists public._subway_close(public.game_sessions, jsonb, text);
drop function if exists public._subway_const(text);

drop table if exists public.subway_runs;
delete from public.game_matchmaking_queue where game_id = 'subway';
delete from public.game_rooms where game_id = 'subway';
delete from public.game_results where game_id = 'subway';
delete from public.game_sessions where game_id = 'subway';
delete from public.games where id = 'subway';
delete from public.rate_events where action = 'subway_submit';
delete from public.chat_limits where action = 'subway_submit';

revoke execute on function
  public._game_settings(text, jsonb), public._game_dispatch(public.game_sessions, text, uuid, jsonb), public._game_view_of(public.game_sessions, uuid),
  public._game_join(uuid, uuid, boolean, boolean)
from public, anon, authenticated;
