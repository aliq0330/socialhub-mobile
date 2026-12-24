-- Hangisi Sahte? (Spot the Fake): the game, its store, missions and achievements (docs/HIDE-SEEK.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270128000000_games_wave12.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('hideseek', 'reflex', '1.0.0', 2, 8, true, true, 4, 'search-outline', 330,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "minutes", "kind": "choice", "options": [2, 3, 4, 5], "default": 3},
                  {"key": "halves", "kind": "choice", "options": [1, 2], "default": 1},
                  {"key": "hide", "kind": "choice", "options": [15, 25, 40], "default": 25},
                  {"key": "things", "kind": "choice", "options": ["few", "normal", "many"], "default": "normal"},
                  {"key": "radar", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'hideseek'
on conflict (game_id, version) do nothing;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('hideseek_puff', 'hideseek', 'puff', null, 110),
  ('hideseek_wave', 'hideseek', 'wave', null, 120),
  ('hideseek_mark', 'hideseek', 'mark', null, 130),
  ('hideseek_sky', 'hideseek', 'sky', null, 140),
  ('hideseek_victory', 'hideseek', 'victory', null, 200),
  ('hideseek_title', 'hideseek', 'title', 'title', 300),
  ('hideseek_badge', 'hideseek', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('hideseek_puff_mint', 'hideseek', 'hideseek_puff', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 100),
  ('hideseek_puff_candy', 'hideseek', 'hideseek_puff', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 101),
  ('hideseek_puff_fire', 'hideseek', 'hideseek_puff', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"fire"}', 102),
  ('hideseek_puff_magic', 'hideseek', 'hideseek_puff', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"magic"}', 103),
  ('hideseek_puff_gold', 'hideseek', 'hideseek_puff', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 104),
  ('hideseek_wave_ice', 'hideseek', 'hideseek_wave', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 120),
  ('hideseek_wave_rose', 'hideseek', 'hideseek_wave', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 121),
  ('hideseek_wave_lime', 'hideseek', 'hideseek_wave', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 122),
  ('hideseek_wave_violet', 'hideseek', 'hideseek_wave', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 123),
  ('hideseek_wave_ruby', 'hideseek', 'hideseek_wave', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"ruby"}', 124),
  ('hideseek_mark_white', 'hideseek', 'hideseek_mark', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 140),
  ('hideseek_mark_lime', 'hideseek', 'hideseek_mark', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 141),
  ('hideseek_mark_cyan', 'hideseek', 'hideseek_mark', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cyan"}', 142),
  ('hideseek_mark_pink', 'hideseek', 'hideseek_mark', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"pink"}', 143),
  ('hideseek_mark_gold', 'hideseek', 'hideseek_mark', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 144),
  ('hideseek_sky_morning', 'hideseek', 'hideseek_sky', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"morning"}', 160),
  ('hideseek_sky_sunset', 'hideseek', 'hideseek_sky', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 161),
  ('hideseek_sky_cherry', 'hideseek', 'hideseek_sky', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cherry"}', 162),
  ('hideseek_sky_lilac', 'hideseek', 'hideseek_sky', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"lilac"}', 163),
  ('hideseek_sky_moon', 'hideseek', 'hideseek_sky', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"moon"}', 164),
  ('hideseek_victory_questions', 'hideseek', 'hideseek_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"questions"}', 220),
  ('hideseek_victory_balloons', 'hideseek', 'hideseek_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"balloons"}', 221),
  ('hideseek_victory_searchlights', 'hideseek', 'hideseek_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"searchlights"}', 222),
  ('hideseek_title_vase', 'hideseek', 'hideseek_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('hideseek_title_chameleon', 'hideseek', 'hideseek_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('hideseek_title_phantom', 'hideseek', 'hideseek_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('hideseek_badge_winner', 'hideseek', 'hideseek_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('hideseek_badge_streak', 'hideseek', 'hideseek_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('hideseek_badge_collector', 'hideseek', 'hideseek_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('hideseek_first_win', 'hideseek', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'hideseek_badge_winner', 10),
  ('hideseek_games_25', 'hideseek', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('hideseek_wins_10', 'hideseek', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'hideseek_mark_pink', 30),
  ('hideseek_streak_3', 'hideseek', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('hideseek_streak_5', 'hideseek', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'hideseek_badge_streak', 50),
  ('hideseek_level_10', 'hideseek', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('hideseek_level_20', 'hideseek', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('hideseek_games_100', 'hideseek', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('hideseek_wins_50', 'hideseek', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'hideseek_title_phantom', 90),
  ('hideseek_shows_3', 'hideseek', 'category_owned', 'hideseek_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('hideseek_daily_3', 'hideseek', 'games_played', 'daily', 3, 40, 20, 10),
  ('hideseek_daily_win', 'hideseek', 'wins', 'daily', 1, 40, 20, 20),
  ('hideseek_daily_xp', 'hideseek', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('hideseek_weekly_10', 'hideseek', 'games_played', 'weekly', 10, 120, 80, 40),
  ('hideseek_weekly_wins_5', 'hideseek', 'wins', 'weekly', 5, 120, 90, 50),
  ('hideseek_weekly_friend_3', 'hideseek', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('hideseek_once_first', 'hideseek', 'games_played', 'once', 1, 30, 50, 70),
  ('hideseek_once_50', 'hideseek', 'games_played', 'once', 50, 200, 200, 80),
  ('hideseek_once_wins_25', 'hideseek', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('hideseek_puff_mint', 'coin', null, null, 100, 1, null),
  ('hideseek_puff_candy', 'coin', null, null, 240, 1, null),
  ('hideseek_puff_fire', 'coin', null, null, 240, 1, null),
  ('hideseek_puff_magic', 'coin', null, null, 520, 3, null),
  ('hideseek_puff_gold', 'coin', null, null, 1200, 6, null),
  ('hideseek_wave_ice', 'coin', null, null, 100, 1, null),
  ('hideseek_wave_rose', 'coin', null, null, 100, 1, null),
  ('hideseek_wave_lime', 'coin', null, null, 240, 1, null),
  ('hideseek_wave_violet', 'level', 5, null, null, 1, null),
  ('hideseek_wave_ruby', 'coin', null, null, 520, 3, null),
  ('hideseek_mark_white', 'coin', null, null, 100, 1, null),
  ('hideseek_mark_lime', 'coin', null, null, 100, 1, null),
  ('hideseek_mark_cyan', 'coin', null, null, 240, 1, null),
  ('hideseek_mark_pink', 'achievement', null, 'hideseek_wins_10', null, 1, null),
  ('hideseek_mark_gold', 'coin', null, null, 520, 3, null),
  ('hideseek_sky_morning', 'coin', null, null, 100, 1, null),
  ('hideseek_sky_sunset', 'coin', null, null, 240, 1, null),
  ('hideseek_sky_cherry', 'coin', null, null, 240, 1, null),
  ('hideseek_sky_lilac', 'coin', null, null, 520, 3, null),
  ('hideseek_sky_moon', 'coin', null, null, 1200, 6, null),
  ('hideseek_victory_questions', 'coin', null, null, 240, 1, null),
  ('hideseek_victory_balloons', 'coin', null, null, 520, 3, null),
  ('hideseek_victory_searchlights', 'coin', null, null, 1200, 6, null),
  ('hideseek_title_vase', 'level', 5, null, null, 1, null),
  ('hideseek_title_chameleon', 'level', 15, null, null, 1, null),
  ('hideseek_title_phantom', 'achievement', null, 'hideseek_wins_50', null, 1, null),
  ('hideseek_badge_winner', 'achievement', null, 'hideseek_first_win', null, 1, null),
  ('hideseek_badge_streak', 'achievement', null, 'hideseek_streak_5', null, 1, null),
  ('hideseek_badge_collector', 'collection', null, null, null, 1, '{hideseek_puff_gold,hideseek_mark_gold,hideseek_sky_moon}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('hideseek_puff_mint', false, 100),
  ('hideseek_puff_candy', false, 101),
  ('hideseek_puff_fire', false, 102),
  ('hideseek_puff_magic', false, 103),
  ('hideseek_puff_gold', true, 104),
  ('hideseek_wave_ice', false, 120),
  ('hideseek_wave_rose', false, 121),
  ('hideseek_wave_lime', false, 122),
  ('hideseek_wave_violet', false, 123),
  ('hideseek_wave_ruby', false, 124),
  ('hideseek_mark_white', false, 140),
  ('hideseek_mark_lime', false, 141),
  ('hideseek_mark_cyan', false, 142),
  ('hideseek_mark_pink', false, 143),
  ('hideseek_mark_gold', false, 144),
  ('hideseek_sky_morning', false, 160),
  ('hideseek_sky_sunset', false, 161),
  ('hideseek_sky_cherry', false, 162),
  ('hideseek_sky_lilac', false, 163),
  ('hideseek_sky_moon', true, 164),
  ('hideseek_victory_questions', false, 220),
  ('hideseek_victory_balloons', false, 221),
  ('hideseek_victory_searchlights', true, 222),
  ('hideseek_title_vase', false, 300),
  ('hideseek_title_chameleon', false, 301),
  ('hideseek_title_phantom', true, 302),
  ('hideseek_badge_winner', false, 310),
  ('hideseek_badge_streak', false, 311),
  ('hideseek_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
