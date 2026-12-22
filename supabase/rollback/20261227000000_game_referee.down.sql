-- Rollback of 20261227000000_game_referee.sql. Referee games stop working (their matches are cancelled first); the other games are untouched.
do $$
declare x record;
begin
  for x in select s.id from public.game_sessions s join public.games g on g.id = s.game_id
           where s.status = 'in_progress' and coalesce((g.manifest->>'referee')::boolean, false) loop
    perform public._game_cancel(x.id);
  end loop;
end $$;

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
  elsif gid = 'racing' then
    -- The circuit, laps, mode and nitro; the seats are the room's max_players. The same lists as engine/verify.ts validSettings.
    t := coalesce(v->>'track', 'city_night');
    if t not in ('city_night', 'coastal_highway', 'mountain_pass') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    n := coalesce((v->>'laps')::int, 3);
    if n not in (1, 2, 3, 5) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if coalesce(v->>'mode', 'classic') not in ('classic', 'nitro', 'drift') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if jsonb_typeof(coalesce(v->'nitro', 'true'::jsonb)) <> 'boolean' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('track', t, 'laps', n, 'mode', coalesce(v->>'mode', 'classic'), 'nitro', coalesce((v->>'nitro')::boolean, true));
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
    when 'racing' then return public._racing_handle(s, kind, actor, payload);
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
    when 'racing' then return public._racing_view(s, viewer);
    else return '{}'::jsonb;
  end case;
end;
$$;

drop function if exists public.referee_commit(uuid, uuid, uuid, integer, uuid, jsonb);
drop function if exists public.referee_open(uuid, uuid, uuid, integer);
drop function if exists public._referee_view(public.game_sessions, uuid);
drop function if exists public._referee_handle(public.game_sessions, text, uuid, jsonb);
drop function if exists public._referee_settings(text, jsonb);
drop function if exists public._is_referee(text);
delete from public.chat_limits where action = 'game_tick';
