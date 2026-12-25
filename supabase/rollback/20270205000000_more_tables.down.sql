-- Rollback of 20270205000000_more_tables.sql: new matches of these games are judged by game-referee again; matches the table server holds end there.
delete from public.table_games where game_id in (
  'chess', 'backgammon', 'checkers', 'fourup', 'mangala', 'domino', 'ludo', 'battleship', 'estate',
  'categories', 'forbidden', 'sketch', 'vampire',
  'pool', 'golf', 'hoops', 'bowling');
