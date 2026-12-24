-- Yakan Top (Dodgeball): the game, its store, missions and achievements (docs/DODGEBALL.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270128000000_games_wave12.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('dodgeball', 'reflex', '1.0.0', 2, 8, true, true, 4, 'basketball-outline', 330,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true,
     "settings": [{"key": "size", "kind": "choice", "options": [2, 3, 4], "default": 4},
                  {"key": "sides", "kind": "choice", "options": ["versus", "together"], "default": "versus"},
                  {"key": "wins", "kind": "choice", "options": [1, 2, 3], "default": 2},
                  {"key": "seconds", "kind": "choice", "options": [60, 90, 120], "default": 90},
                  {"key": "balls", "kind": "choice", "options": [3, 5, 6], "default": 5},
                  {"key": "catch", "kind": "choice", "options": ["easy", "normal", "hard"], "default": "normal"},
                  {"key": "rescue", "kind": "choice", "options": ["off", "on"], "default": "off"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do nothing;

-- The reward policy of the other room games (docs/GAME-REWARDS.md, RULES.md L.3), with the coins of a short game (docs/GAME-CHIPS.md, 20270124000000).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'short game: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'dodgeball'
on conflict (game_id, version) do nothing;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('dodgeball_ball', 'dodgeball', 'ball', null, 110),
  ('dodgeball_trail', 'dodgeball', 'trail', null, 120),
  ('dodgeball_burst', 'dodgeball', 'burst', null, 130),
  ('dodgeball_floor', 'dodgeball', 'floor', null, 140),
  ('dodgeball_light', 'dodgeball', 'light', null, 150),
  ('dodgeball_ring', 'dodgeball', 'ring', null, 160),
  ('dodgeball_victory', 'dodgeball', 'victory', null, 200),
  ('dodgeball_title', 'dodgeball', 'title', 'title', 300),
  ('dodgeball_badge', 'dodgeball', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('dodgeball_ball_lemon', 'dodgeball', 'dodgeball_ball', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"lemon"}', 100),
  ('dodgeball_ball_mint', 'dodgeball', 'dodgeball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 101),
  ('dodgeball_ball_berry', 'dodgeball', 'dodgeball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"berry"}', 102),
  ('dodgeball_ball_lava', 'dodgeball', 'dodgeball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"lava"}', 103),
  ('dodgeball_ball_galaxy', 'dodgeball', 'dodgeball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"galaxy"}', 104),
  ('dodgeball_ball_royal', 'dodgeball', 'dodgeball_ball', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"royal"}', 105),
  ('dodgeball_trail_ice', 'dodgeball', 'dodgeball_trail', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 120),
  ('dodgeball_trail_toxic', 'dodgeball', 'dodgeball_trail', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"toxic"}', 121),
  ('dodgeball_trail_fire', 'dodgeball', 'dodgeball_trail', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"fire"}', 122),
  ('dodgeball_trail_violet', 'dodgeball', 'dodgeball_trail', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 123),
  ('dodgeball_trail_gold', 'dodgeball', 'dodgeball_trail', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 124),
  ('dodgeball_burst_aqua', 'dodgeball', 'dodgeball_burst', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"aqua"}', 140),
  ('dodgeball_burst_rose', 'dodgeball', 'dodgeball_burst', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 141),
  ('dodgeball_burst_lime', 'dodgeball', 'dodgeball_burst', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 142),
  ('dodgeball_burst_sun', 'dodgeball', 'dodgeball_burst', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"sun"}', 143),
  ('dodgeball_floor_walnut', 'dodgeball', 'dodgeball_floor', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"walnut"}', 160),
  ('dodgeball_floor_ocean', 'dodgeball', 'dodgeball_floor', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ocean"}', 161),
  ('dodgeball_floor_candy', 'dodgeball', 'dodgeball_floor', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 162),
  ('dodgeball_floor_night', 'dodgeball', 'dodgeball_floor', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"night"}', 163),
  ('dodgeball_light_sunset', 'dodgeball', 'dodgeball_light', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 180),
  ('dodgeball_light_aurora', 'dodgeball', 'dodgeball_light', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"aurora"}', 181),
  ('dodgeball_light_midnight', 'dodgeball', 'dodgeball_light', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"midnight"}', 182),
  ('dodgeball_ring_white', 'dodgeball', 'dodgeball_ring', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 200),
  ('dodgeball_ring_lime', 'dodgeball', 'dodgeball_ring', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 201),
  ('dodgeball_ring_cyan', 'dodgeball', 'dodgeball_ring', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cyan"}', 202),
  ('dodgeball_ring_gold', 'dodgeball', 'dodgeball_ring', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 203),
  ('dodgeball_victory_balls', 'dodgeball', 'dodgeball_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"balls"}', 220),
  ('dodgeball_victory_comets', 'dodgeball', 'dodgeball_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"comets"}', 221),
  ('dodgeball_victory_champion', 'dodgeball', 'dodgeball_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"champion"}', 222),
  ('dodgeball_title_dodger', 'dodgeball', 'dodgeball_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('dodgeball_title_glove', 'dodgeball', 'dodgeball_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('dodgeball_title_legend', 'dodgeball', 'dodgeball_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('dodgeball_badge_winner', 'dodgeball', 'dodgeball_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('dodgeball_badge_streak', 'dodgeball', 'dodgeball_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('dodgeball_badge_collector', 'dodgeball', 'dodgeball_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('dodgeball_first_win', 'dodgeball', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'dodgeball_badge_winner', 10),
  ('dodgeball_games_25', 'dodgeball', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('dodgeball_wins_10', 'dodgeball', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'dodgeball_ball_lava', 30),
  ('dodgeball_streak_3', 'dodgeball', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('dodgeball_streak_5', 'dodgeball', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'dodgeball_badge_streak', 50),
  ('dodgeball_level_10', 'dodgeball', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('dodgeball_level_20', 'dodgeball', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('dodgeball_games_100', 'dodgeball', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('dodgeball_wins_50', 'dodgeball', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'dodgeball_title_legend', 90),
  ('dodgeball_shows_3', 'dodgeball', 'category_owned', 'dodgeball_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('dodgeball_daily_3', 'dodgeball', 'games_played', 'daily', 3, 40, 20, 10),
  ('dodgeball_daily_win', 'dodgeball', 'wins', 'daily', 1, 40, 20, 20),
  ('dodgeball_daily_xp', 'dodgeball', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('dodgeball_weekly_10', 'dodgeball', 'games_played', 'weekly', 10, 120, 80, 40),
  ('dodgeball_weekly_wins_5', 'dodgeball', 'wins', 'weekly', 5, 120, 90, 50),
  ('dodgeball_weekly_friend_3', 'dodgeball', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('dodgeball_once_first', 'dodgeball', 'games_played', 'once', 1, 30, 50, 70),
  ('dodgeball_once_50', 'dodgeball', 'games_played', 'once', 50, 200, 200, 80),
  ('dodgeball_once_wins_25', 'dodgeball', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('dodgeball_ball_lemon', 'coin', null, null, 100, 1, null),
  ('dodgeball_ball_mint', 'coin', null, null, 240, 1, null),
  ('dodgeball_ball_berry', 'coin', null, null, 240, 1, null),
  ('dodgeball_ball_lava', 'achievement', null, 'dodgeball_wins_10', null, 1, null),
  ('dodgeball_ball_galaxy', 'coin', null, null, 520, 3, null),
  ('dodgeball_ball_royal', 'coin', null, null, 1200, 6, null),
  ('dodgeball_trail_ice', 'coin', null, null, 100, 1, null),
  ('dodgeball_trail_toxic', 'coin', null, null, 240, 1, null),
  ('dodgeball_trail_fire', 'coin', null, null, 520, 3, null),
  ('dodgeball_trail_violet', 'coin', null, null, 520, 3, null),
  ('dodgeball_trail_gold', 'coin', null, null, 1200, 6, null),
  ('dodgeball_burst_aqua', 'coin', null, null, 100, 1, null),
  ('dodgeball_burst_rose', 'coin', null, null, 240, 1, null),
  ('dodgeball_burst_lime', 'coin', null, null, 240, 1, null),
  ('dodgeball_burst_sun', 'coin', null, null, 520, 3, null),
  ('dodgeball_floor_walnut', 'coin', null, null, 100, 1, null),
  ('dodgeball_floor_ocean', 'coin', null, null, 240, 1, null),
  ('dodgeball_floor_candy', 'coin', null, null, 520, 3, null),
  ('dodgeball_floor_night', 'coin', null, null, 1200, 6, null),
  ('dodgeball_light_sunset', 'coin', null, null, 100, 1, null),
  ('dodgeball_light_aurora', 'coin', null, null, 240, 1, null),
  ('dodgeball_light_midnight', 'coin', null, null, 520, 3, null),
  ('dodgeball_ring_white', 'coin', null, null, 100, 1, null),
  ('dodgeball_ring_lime', 'level', 5, null, null, 1, null),
  ('dodgeball_ring_cyan', 'coin', null, null, 240, 1, null),
  ('dodgeball_ring_gold', 'coin', null, null, 520, 3, null),
  ('dodgeball_victory_balls', 'coin', null, null, 240, 1, null),
  ('dodgeball_victory_comets', 'coin', null, null, 520, 3, null),
  ('dodgeball_victory_champion', 'coin', null, null, 1200, 6, null),
  ('dodgeball_title_dodger', 'level', 5, null, null, 1, null),
  ('dodgeball_title_glove', 'level', 15, null, null, 1, null),
  ('dodgeball_title_legend', 'achievement', null, 'dodgeball_wins_50', null, 1, null),
  ('dodgeball_badge_winner', 'achievement', null, 'dodgeball_first_win', null, 1, null),
  ('dodgeball_badge_streak', 'achievement', null, 'dodgeball_streak_5', null, 1, null),
  ('dodgeball_badge_collector', 'collection', null, null, null, 1, '{dodgeball_trail_gold,dodgeball_ball_lava,dodgeball_floor_night}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('dodgeball_ball_lemon', false, 100),
  ('dodgeball_ball_mint', false, 101),
  ('dodgeball_ball_berry', false, 102),
  ('dodgeball_ball_lava', false, 103),
  ('dodgeball_ball_galaxy', false, 104),
  ('dodgeball_ball_royal', true, 105),
  ('dodgeball_trail_ice', false, 120),
  ('dodgeball_trail_toxic', false, 121),
  ('dodgeball_trail_fire', false, 122),
  ('dodgeball_trail_violet', false, 123),
  ('dodgeball_trail_gold', true, 124),
  ('dodgeball_burst_aqua', false, 140),
  ('dodgeball_burst_rose', false, 141),
  ('dodgeball_burst_lime', false, 142),
  ('dodgeball_burst_sun', false, 143),
  ('dodgeball_floor_walnut', false, 160),
  ('dodgeball_floor_ocean', false, 161),
  ('dodgeball_floor_candy', false, 162),
  ('dodgeball_floor_night', true, 163),
  ('dodgeball_light_sunset', false, 180),
  ('dodgeball_light_aurora', false, 181),
  ('dodgeball_light_midnight', false, 182),
  ('dodgeball_ring_white', false, 200),
  ('dodgeball_ring_lime', false, 201),
  ('dodgeball_ring_cyan', false, 202),
  ('dodgeball_ring_gold', false, 203),
  ('dodgeball_victory_balls', false, 220),
  ('dodgeball_victory_comets', false, 221),
  ('dodgeball_victory_champion', true, 222),
  ('dodgeball_title_dodger', false, 300),
  ('dodgeball_title_glove', false, 301),
  ('dodgeball_title_legend', true, 302),
  ('dodgeball_badge_winner', false, 310),
  ('dodgeball_badge_streak', false, 311),
  ('dodgeball_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
