-- Rollback of 20261221000000_okey.sql: removes only the Okey objects (finished-game records and Okey statistics are lost).
drop table if exists public.okey_player_stats;
drop table if exists public.okey_room_snapshots;
drop table if exists public.okey_game_events;
drop table if exists public.okey_game_history;
drop table if exists public.okey_game_players;
drop table if exists public.okey_games;
drop function if exists public.okey_my_history(integer, timestamptz);
drop function if exists public.okey_user_summary(uuid);
drop function if exists public.okey_my_stats();
drop function if exists public.okey_record_game(jsonb);
drop function if exists public.okey_in_game(uuid);
