-- Rollback of 20261222000000_okey_multiplier_up_to_8.sql: back to 1..4. Rows already recorded with a larger multiplier are capped at 4
-- first (their deltas stay as they were), otherwise the old CHECK could not be restored.
update public.okey_game_history set multiplier = 4 where multiplier > 4;
alter table public.okey_game_history drop constraint if exists okey_game_history_multiplier_check;
alter table public.okey_game_history add constraint okey_game_history_multiplier_check check (multiplier between 1 and 4);
