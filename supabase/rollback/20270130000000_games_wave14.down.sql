-- Rollback of 20270130000000_games_wave14.sql: the game disappears from the catalogue and its store closes. Rows that rooms, results,
-- ledgers and inventories point to are kept. Applying the migration again does not bring the game back by itself: set games.is_active.
update public.games set is_active = false where id = 'dodgeball';
update public.game_reward_configs set is_active = false where game_id = 'dodgeball';
update public.game_store_products set is_active = false where item_id in (select id from public.game_items where game_id = 'dodgeball');
update public.missions set is_active = false where game_id = 'dodgeball';
update public.achievements set is_active = false where game_id = 'dodgeball';
