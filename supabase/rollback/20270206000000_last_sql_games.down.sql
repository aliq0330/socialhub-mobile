-- Rollback of 20270206000000_last_sql_games.sql: Bil Bakalım, Kelime Zinciri and Hafıza are judged by the rules in SQL again. Their running matches
-- were dealt by the engines and are cancelled. Deploy an app that does not call them referee games first.
delete from public.table_games where game_id in ('trivia', 'word_chain', 'memory');
do $$
declare x record;
begin
  for x in select s.id from public.game_sessions s
           where s.status = 'in_progress' and s.game_id in ('trivia', 'word_chain', 'memory') and not (s.state ?| array['qids', 'words', 'deck']) loop
    perform public._game_cancel(x.id);
  end loop;
end $$;
update public.games set manifest = manifest - 'referee' - 'settings' where id in ('trivia', 'word_chain', 'memory');

create or replace function public._game_dispatch(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  case s.game_id
    when 'trivia' then return public._trivia_handle(s, kind, actor, payload);
    when 'word_chain' then return public._word_handle(s, kind, actor, payload);
    when 'memory' then return public._memory_handle(s, kind, actor, payload);
    when 'subway' then return public._subway_handle(s, kind, actor, payload);
    when 'racing' then return public._racing_handle(s, kind, actor, payload);
    else
      if public._is_referee(s.game_id) then return public._referee_handle(s, kind, actor, payload); end if;
      raise exception 'unknown_game' using errcode = 'P0001';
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
    else
      if public._is_referee(s.game_id) then return public._referee_view(s, viewer); end if;
      return '{}'::jsonb;
  end case;
end;
$$;

drop function if exists public._game_sql_match(public.game_sessions);
