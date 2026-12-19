-- Okey 101: a hand can now be multiplied up to x8 (finishing by throwing the okey x2, finishing with pairs x2 and finishing in the very
-- turn of the first opening, "elden bitiş", x2 multiply each other). The first Okey migration allowed 1..4, so a recorded game with such
-- a hand would have been refused by the database. Only the CHECK on public.okey_game_history changes; no data, no policy, no grant.
alter table public.okey_game_history drop constraint if exists okey_game_history_multiplier_check;
alter table public.okey_game_history add constraint okey_game_history_multiplier_check check (multiplier between 1 and 8);
