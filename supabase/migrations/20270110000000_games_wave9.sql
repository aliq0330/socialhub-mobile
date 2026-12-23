-- Şehrin Sahibi (City Tycoon): the game, its store, missions and achievements (docs/ESTATE.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270110000000_games_wave9.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('estate', 'strategy', '1.0.0', 2, 6, false, true, 25, 'business-outline', 250,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": true, "referee": true,
     "settings": [{"key": "rounds", "kind": "choice", "options": [15, 10, 25], "default": 15},
                  {"key": "cash", "kind": "choice", "options": ["normal", "low", "high"], "default": "normal"},
                  {"key": "takeover", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "seconds", "kind": "integer", "min": 15, "max": 45, "step": 10, "default": 25}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'estate'
on conflict (game_id, version) do nothing;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('estate_pawn', 'estate', 'pawn', null, 110),
  ('estate_board', 'estate', 'board', null, 120),
  ('estate_sea', 'estate', 'sea', null, 130),
  ('estate_dice', 'estate', 'dice', null, 140),
  ('estate_table', 'estate', 'table', null, 150),
  ('estate_trail', 'estate', 'trail', null, 160),
  ('estate_victory', 'estate', 'victory', null, 200),
  ('estate_title', 'estate', 'title', 'title', 300),
  ('estate_badge', 'estate', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('estate_pawn_teapot', 'estate', 'estate_pawn', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"teapot"}', 100),
  ('estate_pawn_nazar', 'estate', 'estate_pawn', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"nazar"}', 101),
  ('estate_pawn_cat', 'estate', 'estate_pawn', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cat"}', 102),
  ('estate_pawn_balloon', 'estate', 'estate_pawn', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"balloon"}', 103),
  ('estate_pawn_tram', 'estate', 'estate_pawn', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"tram"}', 104),
  ('estate_pawn_crown', 'estate', 'estate_pawn', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"crown"}', 105),
  ('estate_board_rose', 'estate', 'estate_board', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 120),
  ('estate_board_marble', 'estate', 'estate_board', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"marble"}', 121),
  ('estate_board_carpet', 'estate', 'estate_board', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"carpet"}', 122),
  ('estate_board_neon', 'estate', 'estate_board', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"neon"}', 123),
  ('estate_sea_lavender', 'estate', 'estate_sea', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"lavender"}', 140),
  ('estate_sea_moon', 'estate', 'estate_sea', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"moon"}', 141),
  ('estate_sea_sunset', 'estate', 'estate_sea', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 142),
  ('estate_sea_gold', 'estate', 'estate_sea', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 143),
  ('estate_dice_ruby', 'estate', 'estate_dice', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ruby"}', 160),
  ('estate_dice_midnight', 'estate', 'estate_dice', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"midnight"}', 161),
  ('estate_dice_gold', 'estate', 'estate_dice', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 162),
  ('estate_table_ebony', 'estate', 'estate_table', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ebony"}', 180),
  ('estate_table_midnight', 'estate', 'estate_table', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"midnight"}', 181),
  ('estate_table_emerald', 'estate', 'estate_table', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"emerald"}', 182),
  ('estate_trail_stars', 'estate', 'estate_trail', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"stars"}', 200),
  ('estate_trail_petals', 'estate', 'estate_trail', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"petals"}', 201),
  ('estate_trail_coins', 'estate', 'estate_trail', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"coins"}', 202),
  ('estate_victory_keys', 'estate', 'estate_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"keys"}', 220),
  ('estate_victory_skyline', 'estate', 'estate_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"skyline"}', 221),
  ('estate_victory_money', 'estate', 'estate_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"money"}', 222),
  ('estate_title_neighbour', 'estate', 'estate_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('estate_title_landlord', 'estate', 'estate_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('estate_title_tycoon', 'estate', 'estate_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('estate_badge_winner', 'estate', 'estate_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('estate_badge_streak', 'estate', 'estate_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('estate_badge_collector', 'estate', 'estate_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('estate_first_win', 'estate', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'estate_badge_winner', 10),
  ('estate_games_25', 'estate', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('estate_wins_10', 'estate', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'estate_pawn_balloon', 30),
  ('estate_streak_3', 'estate', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('estate_streak_5', 'estate', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'estate_badge_streak', 50),
  ('estate_level_10', 'estate', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('estate_level_20', 'estate', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('estate_games_100', 'estate', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('estate_wins_50', 'estate', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'estate_title_tycoon', 90),
  ('estate_shows_3', 'estate', 'category_owned', 'estate_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('estate_daily_3', 'estate', 'games_played', 'daily', 3, 40, 20, 10),
  ('estate_daily_win', 'estate', 'wins', 'daily', 1, 40, 25, 20),
  ('estate_daily_xp', 'estate', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('estate_weekly_10', 'estate', 'games_played', 'weekly', 10, 120, 80, 40),
  ('estate_weekly_wins_5', 'estate', 'wins', 'weekly', 5, 120, 90, 50),
  ('estate_weekly_friend_3', 'estate', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('estate_once_first', 'estate', 'games_played', 'once', 1, 30, 50, 70),
  ('estate_once_50', 'estate', 'games_played', 'once', 50, 200, 200, 80),
  ('estate_once_wins_25', 'estate', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('estate_pawn_teapot', 'coin', null, null, 100, 1, null),
  ('estate_pawn_nazar', 'coin', null, null, 240, 1, null),
  ('estate_pawn_cat', 'coin', null, null, 240, 1, null),
  ('estate_pawn_balloon', 'achievement', null, 'estate_wins_10', null, 1, null),
  ('estate_pawn_tram', 'coin', null, null, 520, 3, null),
  ('estate_pawn_crown', 'coin', null, null, 1200, 6, null),
  ('estate_board_rose', 'coin', null, null, 100, 1, null),
  ('estate_board_marble', 'coin', null, null, 240, 1, null),
  ('estate_board_carpet', 'coin', null, null, 520, 3, null),
  ('estate_board_neon', 'coin', null, null, 1200, 6, null),
  ('estate_sea_lavender', 'coin', null, null, 100, 1, null),
  ('estate_sea_moon', 'level', 5, null, null, 1, null),
  ('estate_sea_sunset', 'coin', null, null, 240, 1, null),
  ('estate_sea_gold', 'coin', null, null, 520, 3, null),
  ('estate_dice_ruby', 'coin', null, null, 100, 1, null),
  ('estate_dice_midnight', 'coin', null, null, 240, 1, null),
  ('estate_dice_gold', 'coin', null, null, 520, 3, null),
  ('estate_table_ebony', 'coin', null, null, 100, 1, null),
  ('estate_table_midnight', 'coin', null, null, 100, 1, null),
  ('estate_table_emerald', 'coin', null, null, 240, 1, null),
  ('estate_trail_stars', 'coin', null, null, 100, 1, null),
  ('estate_trail_petals', 'coin', null, null, 240, 1, null),
  ('estate_trail_coins', 'coin', null, null, 1200, 6, null),
  ('estate_victory_keys', 'coin', null, null, 240, 1, null),
  ('estate_victory_skyline', 'coin', null, null, 520, 3, null),
  ('estate_victory_money', 'coin', null, null, 1200, 6, null),
  ('estate_title_neighbour', 'level', 5, null, null, 1, null),
  ('estate_title_landlord', 'level', 15, null, null, 1, null),
  ('estate_title_tycoon', 'achievement', null, 'estate_wins_50', null, 1, null),
  ('estate_badge_winner', 'achievement', null, 'estate_first_win', null, 1, null),
  ('estate_badge_streak', 'achievement', null, 'estate_streak_5', null, 1, null),
  ('estate_badge_collector', 'collection', null, null, null, 1, '{estate_board_neon,estate_pawn_crown,estate_trail_coins}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('estate_pawn_teapot', false, 100),
  ('estate_pawn_nazar', false, 101),
  ('estate_pawn_cat', false, 102),
  ('estate_pawn_balloon', false, 103),
  ('estate_pawn_tram', false, 104),
  ('estate_pawn_crown', true, 105),
  ('estate_board_rose', false, 120),
  ('estate_board_marble', false, 121),
  ('estate_board_carpet', false, 122),
  ('estate_board_neon', true, 123),
  ('estate_sea_lavender', false, 140),
  ('estate_sea_moon', false, 141),
  ('estate_sea_sunset', false, 142),
  ('estate_sea_gold', false, 143),
  ('estate_dice_ruby', false, 160),
  ('estate_dice_midnight', false, 161),
  ('estate_dice_gold', false, 162),
  ('estate_table_ebony', false, 180),
  ('estate_table_midnight', false, 181),
  ('estate_table_emerald', false, 182),
  ('estate_trail_stars', false, 200),
  ('estate_trail_petals', false, 201),
  ('estate_trail_coins', true, 202),
  ('estate_victory_keys', false, 220),
  ('estate_victory_skyline', false, 221),
  ('estate_victory_money', true, 222),
  ('estate_title_neighbour', false, 300),
  ('estate_title_landlord', false, 301),
  ('estate_title_tycoon', true, 302),
  ('estate_badge_winner', false, 310),
  ('estate_badge_streak', false, 311),
  ('estate_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
