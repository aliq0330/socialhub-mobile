-- Air hockey's chips are taken away for good (owner, 2026-12-29). The game moved into the chats (20270309000000_chat_games.sql) and its tables
-- were closed; now the balances, the bookings, the entries on tables, the tables and the game's own row go too. Nothing of the other 17 chip
-- games is touched, and no coins, goods, levels, missions or results of air hockey either.
-- This cannot be undone: the rollback brings the closed tables back, never anybody's balance.
-- docs/GAME-CHIPS.md. Rollback: supabase/rollback/20270310000000_hockey_chips_gone.down.sql. Additive only in the schema: rows of one game go.

-- Rooms and queues that still carry an entry become friendly ones; without this a room of that time could not start its next match.
update public.game_rooms set stake = 0 where game_id = 'hockey' and stake > 0;
update public.game_matchmaking_queue set stake = 0 where game_id = 'hockey' and stake > 0;

-- The four tables below hang on this row with "on delete cascade"; they are named so that it can be read here what goes.
delete from public.chip_holds where game_id = 'hockey';
delete from public.chip_transactions where game_id = 'hockey';
delete from public.chip_wallets where game_id = 'hockey';
delete from public.chip_tables where game_id = 'hockey';
delete from public.chip_games where game_id = 'hockey';
