-- Seventeen more games on the table server (docs/TABLE-SERVER.md): the board, word and party games and the four with 3D physics. Only the list of games
-- grows; who judges a match, results, rewards and chips stay as in 20270204000000_game_tables.sql. A match that is already running keeps its judge.
-- Additive, safe to run twice. Rollback: supabase/rollback/20270205000000_more_tables.down.sql.
insert into public.table_games (game_id)
select g.id from public.games g where g.id in (
  'chess', 'backgammon', 'checkers', 'fourup', 'mangala', 'domino', 'ludo', 'battleship', 'estate',
  'categories', 'forbidden', 'sketch', 'vampire',
  'pool', 'golf', 'hoops', 'bowling')
on conflict (game_id) do nothing;
