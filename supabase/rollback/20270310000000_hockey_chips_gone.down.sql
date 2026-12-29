-- Takes 20270310000000_hockey_chips_gone.sql back as far as that is possible: air hockey is a chip game with closed tables again, as
-- 20270309000000_chat_games.sql left it (its own rollback opens them). The deleted balances and bookings cannot come back; whoever plays there
-- after both rollbacks starts with the ordinary starting chips.
insert into public.chip_games (game_id, seats, sort_order, is_active) values ('hockey', null, 16, false) on conflict (game_id) do nothing;
insert into public.chip_tables (game_id, stake, min_level, is_active)
values ('hockey', 50, 1, false), ('hockey', 250, 3, false), ('hockey', 1000, 6, false) on conflict (game_id, stake) do nothing;
