-- Rollback of 20261226000001_games_wave1.sql: the three games disappear from the catalogue. Rows that rooms, results and ledgers point to are kept.
update public.games set is_active = false where id in ('battleship', 'ludo', 'categories');
update public.game_reward_configs set is_active = false where game_id in ('battleship', 'ludo', 'categories');
