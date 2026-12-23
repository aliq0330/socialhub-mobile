-- Gemideki Hain (Traitor on Board): the game, its store, missions and achievements (docs/STARSHIP.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270109000000_games_wave8.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('starship', 'social', '1.0.0', 2, 8, false, true, 12, 'rocket-outline', 240,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "company", "kind": "choice", "options": [5, 6, 7, 8], "default": 7},
                  {"key": "traitors", "kind": "choice", "options": [1, 2], "default": 1},
                  {"key": "jobs", "kind": "choice", "options": [4, 6, 8], "default": 6},
                  {"key": "minutes", "kind": "choice", "options": [6, 8, 12], "default": 8},
                  {"key": "cold", "kind": "choice", "options": ["fast", "normal", "slow"], "default": "normal"},
                  {"key": "sight", "kind": "choice", "options": ["near", "normal", "far"], "default": "normal"},
                  {"key": "talk", "kind": "choice", "options": [15, 25, 45, 75], "default": 25},
                  {"key": "reveal", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'starship'
on conflict (game_id, version) do nothing;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('starship_light', 'starship', 'light', null, 110),
  ('starship_screen', 'starship', 'screen', null, 120),
  ('starship_ice', 'starship', 'ice', null, 130),
  ('starship_ring', 'starship', 'ring', null, 140),
  ('starship_space', 'starship', 'space', null, 150),
  ('starship_pod', 'starship', 'pod', null, 160),
  ('starship_victory', 'starship', 'victory', null, 200),
  ('starship_title', 'starship', 'title', 'title', 300),
  ('starship_badge', 'starship', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('starship_light_sunset', 'starship', 'starship_light', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 100),
  ('starship_light_aurora', 'starship', 'starship_light', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"aurora"}', 101),
  ('starship_light_violet', 'starship', 'starship_light', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 102),
  ('starship_light_gold', 'starship', 'starship_light', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 103),
  ('starship_screen_amber', 'starship', 'starship_screen', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"amber"}', 120),
  ('starship_screen_matrix', 'starship', 'starship_screen', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"matrix"}', 121),
  ('starship_screen_candy', 'starship', 'starship_screen', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 122),
  ('starship_ice_emerald', 'starship', 'starship_ice', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"emerald"}', 140),
  ('starship_ice_rose', 'starship', 'starship_ice', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 141),
  ('starship_ice_amber', 'starship', 'starship_ice', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"amber"}', 142),
  ('starship_ice_gold', 'starship', 'starship_ice', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 143),
  ('starship_ring_white', 'starship', 'starship_ring', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 160),
  ('starship_ring_cyan', 'starship', 'starship_ring', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cyan"}', 161),
  ('starship_ring_gold', 'starship', 'starship_ring', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 162),
  ('starship_space_ember', 'starship', 'starship_space', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ember"}', 180),
  ('starship_space_nebula', 'starship', 'starship_space', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"nebula"}', 181),
  ('starship_space_royal', 'starship', 'starship_space', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"royal"}', 182),
  ('starship_pod_navy', 'starship', 'starship_pod', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"navy"}', 200),
  ('starship_pod_cherry', 'starship', 'starship_pod', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cherry"}', 201),
  ('starship_pod_candy', 'starship', 'starship_pod', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 202),
  ('starship_pod_gold', 'starship', 'starship_pod', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 203),
  ('starship_victory_snow', 'starship', 'starship_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"snow"}', 220),
  ('starship_victory_launch', 'starship', 'starship_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"launch"}', 221),
  ('starship_victory_galaxy', 'starship', 'starship_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"galaxy"}', 222),
  ('starship_title_cadet', 'starship', 'starship_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('starship_title_detective', 'starship', 'starship_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('starship_title_admiral', 'starship', 'starship_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('starship_badge_winner', 'starship', 'starship_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('starship_badge_streak', 'starship', 'starship_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('starship_badge_collector', 'starship', 'starship_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('starship_first_win', 'starship', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'starship_badge_winner', 10),
  ('starship_games_25', 'starship', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('starship_wins_10', 'starship', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'starship_pod_candy', 30),
  ('starship_streak_3', 'starship', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('starship_streak_5', 'starship', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'starship_badge_streak', 50),
  ('starship_level_10', 'starship', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('starship_level_20', 'starship', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('starship_games_100', 'starship', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('starship_wins_50', 'starship', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'starship_title_admiral', 90),
  ('starship_shows_3', 'starship', 'category_owned', 'starship_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('starship_daily_3', 'starship', 'games_played', 'daily', 3, 40, 20, 10),
  ('starship_daily_win', 'starship', 'wins', 'daily', 1, 40, 25, 20),
  ('starship_daily_xp', 'starship', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('starship_weekly_10', 'starship', 'games_played', 'weekly', 10, 120, 80, 40),
  ('starship_weekly_wins_5', 'starship', 'wins', 'weekly', 5, 120, 90, 50),
  ('starship_weekly_friend_3', 'starship', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('starship_once_first', 'starship', 'games_played', 'once', 1, 30, 50, 70),
  ('starship_once_50', 'starship', 'games_played', 'once', 50, 200, 200, 80),
  ('starship_once_wins_25', 'starship', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('starship_light_sunset', 'coin', null, null, 100, 1, null),
  ('starship_light_aurora', 'coin', null, null, 240, 1, null),
  ('starship_light_violet', 'coin', null, null, 520, 3, null),
  ('starship_light_gold', 'coin', null, null, 1200, 6, null),
  ('starship_screen_amber', 'coin', null, null, 100, 1, null),
  ('starship_screen_matrix', 'coin', null, null, 240, 1, null),
  ('starship_screen_candy', 'coin', null, null, 520, 3, null),
  ('starship_ice_emerald', 'level', 5, null, null, 1, null),
  ('starship_ice_rose', 'coin', null, null, 240, 1, null),
  ('starship_ice_amber', 'coin', null, null, 520, 3, null),
  ('starship_ice_gold', 'coin', null, null, 1200, 6, null),
  ('starship_ring_white', 'coin', null, null, 100, 1, null),
  ('starship_ring_cyan', 'coin', null, null, 240, 1, null),
  ('starship_ring_gold', 'coin', null, null, 520, 3, null),
  ('starship_space_ember', 'coin', null, null, 240, 1, null),
  ('starship_space_nebula', 'coin', null, null, 520, 3, null),
  ('starship_space_royal', 'coin', null, null, 1200, 6, null),
  ('starship_pod_navy', 'coin', null, null, 100, 1, null),
  ('starship_pod_cherry', 'coin', null, null, 240, 1, null),
  ('starship_pod_candy', 'achievement', null, 'starship_wins_10', null, 1, null),
  ('starship_pod_gold', 'coin', null, null, 1200, 6, null),
  ('starship_victory_snow', 'coin', null, null, 240, 1, null),
  ('starship_victory_launch', 'coin', null, null, 520, 3, null),
  ('starship_victory_galaxy', 'coin', null, null, 1200, 6, null),
  ('starship_title_cadet', 'level', 5, null, null, 1, null),
  ('starship_title_detective', 'level', 15, null, null, 1, null),
  ('starship_title_admiral', 'achievement', null, 'starship_wins_50', null, 1, null),
  ('starship_badge_winner', 'achievement', null, 'starship_first_win', null, 1, null),
  ('starship_badge_streak', 'achievement', null, 'starship_streak_5', null, 1, null),
  ('starship_badge_collector', 'collection', null, null, null, 1, '{starship_space_royal,starship_ice_gold,starship_pod_candy}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('starship_light_sunset', false, 100),
  ('starship_light_aurora', false, 101),
  ('starship_light_violet', false, 102),
  ('starship_light_gold', true, 103),
  ('starship_screen_amber', false, 120),
  ('starship_screen_matrix', false, 121),
  ('starship_screen_candy', false, 122),
  ('starship_ice_emerald', false, 140),
  ('starship_ice_rose', false, 141),
  ('starship_ice_amber', false, 142),
  ('starship_ice_gold', true, 143),
  ('starship_ring_white', false, 160),
  ('starship_ring_cyan', false, 161),
  ('starship_ring_gold', false, 162),
  ('starship_space_ember', false, 180),
  ('starship_space_nebula', false, 181),
  ('starship_space_royal', true, 182),
  ('starship_pod_navy', false, 200),
  ('starship_pod_cherry', false, 201),
  ('starship_pod_candy', false, 202),
  ('starship_pod_gold', true, 203),
  ('starship_victory_snow', false, 220),
  ('starship_victory_launch', false, 221),
  ('starship_victory_galaxy', true, 222),
  ('starship_title_cadet', false, 300),
  ('starship_title_detective', false, 301),
  ('starship_title_admiral', true, 302),
  ('starship_badge_winner', false, 310),
  ('starship_badge_streak', false, 311),
  ('starship_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
