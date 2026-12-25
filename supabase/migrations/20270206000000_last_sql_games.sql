-- Bil Bakalım, Kelime Zinciri and Hafıza become referee games like the others (docs/GAME-REFEREE.md, docs/TABLE-SERVER.md): their rules are now one
-- TypeScript engine each, judged by the table server or by `game-referee`. Rooms, settings, results, rewards and invitations stay as they were.
--   * The catalogue says so: manifest.referee and the list of settings. `_game_settings` keeps checking the settings in its own branch.
--   * The old SQL rules stay in the database: the results screen of an old match still reads them, and the rollback goes back to them.
--   * Matches of these three games that run at this moment were dealt by the old rules and cannot go on: they are cancelled, nobody loses anything.
-- Safe to run twice (the second time nothing is cancelled). Rollback: supabase/rollback/20270206000000_last_sql_games.down.sql.

-- Dealt by the rules in SQL (up to this migration): the state has the questions, the words or the deck itself, not an engine's.
create or replace function public._game_sql_match(s public.game_sessions) returns boolean
language sql immutable security definer set search_path = '' as $$
  select s.game_id in ('trivia', 'word_chain', 'memory') and s.state ?| array['qids', 'words', 'deck'];
$$;
revoke execute on function public._game_sql_match(public.game_sessions) from public, anon, authenticated;

update public.games g set manifest = g.manifest || x.m
from (values
  ('trivia', '{"referee": true, "settings": [
     {"key": "category", "kind": "choice", "options": ["mixed", "general", "science", "technology", "history", "geography", "sports", "cinema", "music", "art", "entertainment"], "default": "mixed"},
     {"key": "rounds", "kind": "choice", "options": [5, 10, 15], "default": 10},
     {"key": "seconds", "kind": "number", "min": 10, "max": 30, "default": 15}]}'::jsonb),
  ('word_chain', '{"referee": true, "settings": [
     {"key": "lang", "kind": "choice", "options": ["tr", "en"], "default": "tr"},
     {"key": "seconds", "kind": "number", "min": 10, "max": 60, "default": 25},
     {"key": "lives", "kind": "choice", "options": [1, 2, 3], "default": 2},
     {"key": "max_words", "kind": "number", "min": 10, "max": 60, "default": 30}]}'::jsonb),
  ('memory', '{"referee": true, "settings": [
     {"key": "difficulty", "kind": "choice", "options": ["easy", "medium", "hard", "expert"], "default": "medium"},
     {"key": "seconds", "kind": "number", "min": 10, "max": 60, "default": 20}]}'::jsonb)
) as x(id, m)
where g.id = x.id;

do $$
declare x record;
begin
  for x in select s.id from public.game_sessions s where s.status = 'in_progress' and public._game_sql_match(s) loop
    perform public._game_cancel(x.id);
  end loop;
end $$;

-- As in 20261227000000_game_referee.sql, with the referee asked first: the three old branches are only for a catalogue without the flag.
create or replace function public._game_dispatch(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public._is_referee(s.game_id) then return public._referee_handle(s, kind, actor, payload); end if;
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
  if public._is_referee(s.game_id) and not public._game_sql_match(s) then return public._referee_view(s, viewer); end if;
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

insert into public.table_games (game_id)
select g.id from public.games g where g.id in ('trivia', 'word_chain', 'memory')
on conflict (game_id) do nothing;
