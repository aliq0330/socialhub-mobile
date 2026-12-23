-- Rollback of 20270120000000_games_wave10.sql: the games disappear from the catalogue and their stores close. Rows that rooms, results,
-- ledgers and inventories point to are kept. Applying the migration again does not bring the games back by itself: set games.is_active.
update public.games set is_active = false where id in ('checkers', 'fourup', 'mangala', 'domino');
update public.game_reward_configs set is_active = false where game_id in ('checkers', 'fourup', 'mangala', 'domino');
update public.game_store_products set is_active = false where item_id in (select id from public.game_items where game_id in ('checkers', 'fourup', 'mangala', 'domino'));
update public.missions set is_active = false where game_id in ('checkers', 'fourup', 'mangala', 'domino');
update public.achievements set is_active = false where game_id in ('checkers', 'fourup', 'mangala', 'domino');
