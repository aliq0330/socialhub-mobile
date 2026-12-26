-- Hırsız Polis (Cops and Robbers): the game, its store, missions and achievements (docs/COPS-ROBBERS.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270211000000_games_wave16.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('copsrobbers', 'reflex', '1.0.0', 2, 8, true, true, 7, 'shield-half-outline', 335,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true, "voice": "judged",
     "settings": [{"key": "minutes", "kind": "choice", "options": [2, 3, 4], "default": 3},
                  {"key": "day", "kind": "choice", "options": ["surprise", "noon", "golden", "night"], "default": "surprise"},
                  {"key": "weather", "kind": "choice", "options": ["surprise", "clear", "rain", "snow", "fog"], "default": "surprise"},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do update set is_active = true;

-- The rewards of Dev Top: a match of about the same length (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'copsrobbers'
on conflict (game_id, version) do nothing;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'game_reward_configs' and column_name = 'full_play_seconds') then
    update public.game_reward_configs set coin_participation = 14, coin_win = 20, coin_rank = 5, full_play_seconds = 180,
      short_coin_participation = 8, short_coin_win = 12, short_coin_rank = 4, note = 'medium game (coin balance)'
    where game_id = 'copsrobbers' and version = 1 and full_play_seconds = 0;
  end if;
end $$;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('copsrobbers_jersey', 'copsrobbers', 'jersey', null, 110),
  ('copsrobbers_cap', 'copsrobbers', 'cap', null, 120),
  ('copsrobbers_sack', 'copsrobbers', 'sack', null, 130),
  ('copsrobbers_smoke', 'copsrobbers', 'smoke', null, 140),
  ('copsrobbers_wave', 'copsrobbers', 'wave', null, 150),
  ('copsrobbers_ring', 'copsrobbers', 'ring', null, 160),
  ('copsrobbers_victory', 'copsrobbers', 'victory', null, 200),
  ('copsrobbers_title', 'copsrobbers', 'title', 'title', 300),
  ('copsrobbers_badge', 'copsrobbers', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('copsrobbers_jersey_cherry', 'copsrobbers', 'copsrobbers_jersey', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"cherry"}', 100),
  ('copsrobbers_jersey_bee', 'copsrobbers', 'copsrobbers_jersey', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"bee"}', 101),
  ('copsrobbers_jersey_ocean', 'copsrobbers', 'copsrobbers_jersey', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ocean"}', 102),
  ('copsrobbers_jersey_mint', 'copsrobbers', 'copsrobbers_jersey', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 103),
  ('copsrobbers_jersey_candy', 'copsrobbers', 'copsrobbers_jersey', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 104),
  ('copsrobbers_jersey_royal', 'copsrobbers', 'copsrobbers_jersey', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"royal"}', 105),
  ('copsrobbers_cap_white', 'copsrobbers', 'copsrobbers_cap', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 120),
  ('copsrobbers_cap_forest', 'copsrobbers', 'copsrobbers_cap', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"forest"}', 121),
  ('copsrobbers_cap_crimson', 'copsrobbers', 'copsrobbers_cap', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"crimson"}', 122),
  ('copsrobbers_cap_sky', 'copsrobbers', 'copsrobbers_cap', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"sky"}', 123),
  ('copsrobbers_cap_black', 'copsrobbers', 'copsrobbers_cap', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"black"}', 124),
  ('copsrobbers_sack_velvet', 'copsrobbers', 'copsrobbers_sack', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"velvet"}', 140),
  ('copsrobbers_sack_night', 'copsrobbers', 'copsrobbers_sack', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"night"}', 141),
  ('copsrobbers_sack_patch', 'copsrobbers', 'copsrobbers_sack', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"patch"}', 142),
  ('copsrobbers_sack_pink', 'copsrobbers', 'copsrobbers_sack', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"pink"}', 143),
  ('copsrobbers_sack_gold', 'copsrobbers', 'copsrobbers_sack', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 144),
  ('copsrobbers_smoke_violet', 'copsrobbers', 'copsrobbers_smoke', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 160),
  ('copsrobbers_smoke_toxic', 'copsrobbers', 'copsrobbers_smoke', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"toxic"}', 161),
  ('copsrobbers_smoke_rose', 'copsrobbers', 'copsrobbers_smoke', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 162),
  ('copsrobbers_smoke_sea', 'copsrobbers', 'copsrobbers_smoke', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"sea"}', 163),
  ('copsrobbers_smoke_fire', 'copsrobbers', 'copsrobbers_smoke', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"fire"}', 164),
  ('copsrobbers_wave_lime', 'copsrobbers', 'copsrobbers_wave', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 180),
  ('copsrobbers_wave_ice', 'copsrobbers', 'copsrobbers_wave', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 181),
  ('copsrobbers_wave_violet', 'copsrobbers', 'copsrobbers_wave', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 182),
  ('copsrobbers_wave_sunset', 'copsrobbers', 'copsrobbers_wave', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 183),
  ('copsrobbers_wave_gold', 'copsrobbers', 'copsrobbers_wave', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 184),
  ('copsrobbers_ring_white', 'copsrobbers', 'copsrobbers_ring', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 200),
  ('copsrobbers_ring_lime', 'copsrobbers', 'copsrobbers_ring', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 201),
  ('copsrobbers_ring_cyan', 'copsrobbers', 'copsrobbers_ring', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cyan"}', 202),
  ('copsrobbers_ring_rose', 'copsrobbers', 'copsrobbers_ring', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 203),
  ('copsrobbers_ring_gold', 'copsrobbers', 'copsrobbers_ring', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 204),
  ('copsrobbers_victory_coins', 'copsrobbers', 'copsrobbers_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"coins"}', 220),
  ('copsrobbers_victory_sheriff', 'copsrobbers', 'copsrobbers_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"sheriff"}', 221),
  ('copsrobbers_victory_loot', 'copsrobbers', 'copsrobbers_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"loot"}', 222),
  ('copsrobbers_title_rookie', 'copsrobbers', 'copsrobbers_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('copsrobbers_title_fox', 'copsrobbers', 'copsrobbers_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('copsrobbers_title_legend', 'copsrobbers', 'copsrobbers_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('copsrobbers_badge_winner', 'copsrobbers', 'copsrobbers_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('copsrobbers_badge_streak', 'copsrobbers', 'copsrobbers_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('copsrobbers_badge_collector', 'copsrobbers', 'copsrobbers_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('copsrobbers_first_win', 'copsrobbers', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'copsrobbers_badge_winner', 10),
  ('copsrobbers_games_25', 'copsrobbers', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('copsrobbers_wins_10', 'copsrobbers', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'copsrobbers_cap_crimson', 30),
  ('copsrobbers_streak_3', 'copsrobbers', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('copsrobbers_streak_5', 'copsrobbers', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'copsrobbers_badge_streak', 50),
  ('copsrobbers_level_10', 'copsrobbers', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('copsrobbers_level_20', 'copsrobbers', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('copsrobbers_games_100', 'copsrobbers', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('copsrobbers_wins_50', 'copsrobbers', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'copsrobbers_title_legend', 90),
  ('copsrobbers_shows_3', 'copsrobbers', 'category_owned', 'copsrobbers_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('copsrobbers_daily_3', 'copsrobbers', 'games_played', 'daily', 3, 40, 20, 10),
  ('copsrobbers_daily_win', 'copsrobbers', 'wins', 'daily', 1, 40, 20, 20),
  ('copsrobbers_daily_xp', 'copsrobbers', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('copsrobbers_weekly_10', 'copsrobbers', 'games_played', 'weekly', 10, 120, 80, 40),
  ('copsrobbers_weekly_wins_5', 'copsrobbers', 'wins', 'weekly', 5, 120, 90, 50),
  ('copsrobbers_weekly_friend_3', 'copsrobbers', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('copsrobbers_once_first', 'copsrobbers', 'games_played', 'once', 1, 30, 50, 70),
  ('copsrobbers_once_50', 'copsrobbers', 'games_played', 'once', 50, 200, 200, 80),
  ('copsrobbers_once_wins_25', 'copsrobbers', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('copsrobbers_jersey_cherry', 'coin', null, null, 100, 1, null),
  ('copsrobbers_jersey_bee', 'coin', null, null, 100, 1, null),
  ('copsrobbers_jersey_ocean', 'level', 5, null, null, 1, null),
  ('copsrobbers_jersey_mint', 'coin', null, null, 240, 1, null),
  ('copsrobbers_jersey_candy', 'coin', null, null, 520, 3, null),
  ('copsrobbers_jersey_royal', 'coin', null, null, 1200, 6, null),
  ('copsrobbers_cap_white', 'coin', null, null, 100, 1, null),
  ('copsrobbers_cap_forest', 'coin', null, null, 240, 1, null),
  ('copsrobbers_cap_crimson', 'achievement', null, 'copsrobbers_wins_10', null, 1, null),
  ('copsrobbers_cap_sky', 'coin', null, null, 520, 3, null),
  ('copsrobbers_cap_black', 'coin', null, null, 1200, 6, null),
  ('copsrobbers_sack_velvet', 'coin', null, null, 100, 1, null),
  ('copsrobbers_sack_night', 'coin', null, null, 240, 1, null),
  ('copsrobbers_sack_patch', 'coin', null, null, 240, 1, null),
  ('copsrobbers_sack_pink', 'coin', null, null, 520, 3, null),
  ('copsrobbers_sack_gold', 'coin', null, null, 1200, 6, null),
  ('copsrobbers_smoke_violet', 'coin', null, null, 100, 1, null),
  ('copsrobbers_smoke_toxic', 'coin', null, null, 240, 1, null),
  ('copsrobbers_smoke_rose', 'coin', null, null, 240, 1, null),
  ('copsrobbers_smoke_sea', 'coin', null, null, 520, 3, null),
  ('copsrobbers_smoke_fire', 'coin', null, null, 1200, 6, null),
  ('copsrobbers_wave_lime', 'coin', null, null, 100, 1, null),
  ('copsrobbers_wave_ice', 'coin', null, null, 100, 1, null),
  ('copsrobbers_wave_violet', 'coin', null, null, 240, 1, null),
  ('copsrobbers_wave_sunset', 'coin', null, null, 520, 3, null),
  ('copsrobbers_wave_gold', 'coin', null, null, 1200, 6, null),
  ('copsrobbers_ring_white', 'coin', null, null, 100, 1, null),
  ('copsrobbers_ring_lime', 'coin', null, null, 240, 1, null),
  ('copsrobbers_ring_cyan', 'coin', null, null, 240, 1, null),
  ('copsrobbers_ring_rose', 'coin', null, null, 520, 3, null),
  ('copsrobbers_ring_gold', 'coin', null, null, 520, 3, null),
  ('copsrobbers_victory_coins', 'coin', null, null, 240, 1, null),
  ('copsrobbers_victory_sheriff', 'coin', null, null, 520, 3, null),
  ('copsrobbers_victory_loot', 'coin', null, null, 1200, 6, null),
  ('copsrobbers_title_rookie', 'level', 5, null, null, 1, null),
  ('copsrobbers_title_fox', 'level', 15, null, null, 1, null),
  ('copsrobbers_title_legend', 'achievement', null, 'copsrobbers_wins_50', null, 1, null),
  ('copsrobbers_badge_winner', 'achievement', null, 'copsrobbers_first_win', null, 1, null),
  ('copsrobbers_badge_streak', 'achievement', null, 'copsrobbers_streak_5', null, 1, null),
  ('copsrobbers_badge_collector', 'collection', null, null, null, 1, '{copsrobbers_jersey_royal,copsrobbers_sack_gold,copsrobbers_wave_gold}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('copsrobbers_jersey_cherry', false, 100),
  ('copsrobbers_jersey_bee', false, 101),
  ('copsrobbers_jersey_ocean', false, 102),
  ('copsrobbers_jersey_mint', false, 103),
  ('copsrobbers_jersey_candy', false, 104),
  ('copsrobbers_jersey_royal', true, 105),
  ('copsrobbers_cap_white', false, 120),
  ('copsrobbers_cap_forest', false, 121),
  ('copsrobbers_cap_crimson', false, 122),
  ('copsrobbers_cap_sky', false, 123),
  ('copsrobbers_cap_black', true, 124),
  ('copsrobbers_sack_velvet', false, 140),
  ('copsrobbers_sack_night', false, 141),
  ('copsrobbers_sack_patch', false, 142),
  ('copsrobbers_sack_pink', false, 143),
  ('copsrobbers_sack_gold', true, 144),
  ('copsrobbers_smoke_violet', false, 160),
  ('copsrobbers_smoke_toxic', false, 161),
  ('copsrobbers_smoke_rose', false, 162),
  ('copsrobbers_smoke_sea', false, 163),
  ('copsrobbers_smoke_fire', true, 164),
  ('copsrobbers_wave_lime', false, 180),
  ('copsrobbers_wave_ice', false, 181),
  ('copsrobbers_wave_violet', false, 182),
  ('copsrobbers_wave_sunset', false, 183),
  ('copsrobbers_wave_gold', true, 184),
  ('copsrobbers_ring_white', false, 200),
  ('copsrobbers_ring_lime', false, 201),
  ('copsrobbers_ring_cyan', false, 202),
  ('copsrobbers_ring_rose', false, 203),
  ('copsrobbers_ring_gold', false, 204),
  ('copsrobbers_victory_coins', false, 220),
  ('copsrobbers_victory_sheriff', false, 221),
  ('copsrobbers_victory_loot', true, 222),
  ('copsrobbers_title_rookie', false, 300),
  ('copsrobbers_title_fox', false, 301),
  ('copsrobbers_title_legend', true, 302),
  ('copsrobbers_badge_winner', false, 310),
  ('copsrobbers_badge_streak', false, 311),
  ('copsrobbers_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
