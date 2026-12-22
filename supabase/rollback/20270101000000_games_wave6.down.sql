-- Rollback of 20270101000000_games_wave6.sql: the game disappears from the catalogue. Rows that rooms, results and ledgers point to are kept.
update public.games set is_active = false where id = 'korebe';
update public.game_reward_configs set is_active = false where game_id = 'korebe';
