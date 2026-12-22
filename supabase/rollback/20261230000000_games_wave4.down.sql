-- Rollback of 20261230000000_games_wave4.sql: the three games disappear from the catalogue. Rows that rooms, results and ledgers point to are kept.
update public.games set is_active = false where id in ('pool', 'golf', 'hoops');
update public.game_reward_configs set is_active = false where game_id in ('pool', 'golf', 'hoops');
