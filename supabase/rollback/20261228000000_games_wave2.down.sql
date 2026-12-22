-- Rollback of 20261228000000_games_wave2.sql: the four games disappear from the catalogue. Rows that rooms, results and ledgers point to are kept.
update public.games set is_active = false where id in ('chess', 'backgammon', 'pisti', 'batak');
update public.game_reward_configs set is_active = false where game_id in ('chess', 'backgammon', 'pisti', 'batak');
