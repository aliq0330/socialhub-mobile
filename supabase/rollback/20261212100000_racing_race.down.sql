-- Rollback of 20261212100000_racing_race.sql. Run only with the owner's approval; production has no staging copy.
-- DESTRUCTIVE for SocialHub Racing only: every racing room (with its sessions, events and results) and every verified racing
-- result are deleted, because the catalogue row they reference is removed. Subway, the other games and every other table are
-- untouched: the three engine functions and the ghost-topic function are restored exactly as in 20261212000000_subway_race.sql.
-- Idempotent.

drop function if exists public.racing_submit_record(uuid, uuid, integer, integer, integer, text);
drop function if exists public.racing_submit_open(uuid, uuid);

-- The engine functions as in 20261212000000_subway_race.sql (no racing branch).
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

-- The ghost topic for subway rooms only, as in 20261212000000_subway_race.sql.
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


drop function if exists public._racing_rate(uuid);
drop function if exists public._racing_view(public.game_sessions, uuid);
drop function if exists public._racing_handle(public.game_sessions, text, uuid, jsonb);
drop function if exists public._racing_close(public.game_sessions, jsonb, text);
drop function if exists public._racing_const(text);

drop table if exists public.racing_runs;
delete from public.game_matchmaking_queue where game_id = 'racing';
delete from public.game_rooms where game_id = 'racing';
delete from public.game_results where game_id = 'racing';
delete from public.game_sessions where game_id = 'racing';
delete from public.games where id = 'racing';
delete from public.rate_events where action = 'racing_submit';
delete from public.chat_limits where action = 'racing_submit';

revoke execute on function
  public._game_settings(text, jsonb), public._game_dispatch(public.game_sessions, text, uuid, jsonb), public._game_view_of(public.game_sessions, uuid)
from public, anon, authenticated;
revoke execute on function public.can_use_subway_ghost(text) from public, anon;
grant execute on function public.can_use_subway_ghost(text) to authenticated;
