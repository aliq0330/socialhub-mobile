-- Ejderha Geçidi (Dragon Pass): the game, its store, missions and achievements (docs/DRAGON.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows follow src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270128000000_games_wave12.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('dragon', 'reflex', '1.0.0', 2, 8, false, true, 5, 'flame-outline', 360,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "minutes", "kind": "choice", "options": [3, 4, 5, 6], "default": 4},
                  {"key": "rows", "kind": "choice", "options": [10, 12, 15], "default": 12},
                  {"key": "renew", "kind": "choice", "options": [20, 30, 45], "default": 30},
                  {"key": "temper", "kind": "choice", "options": ["calm", "normal", "wild"], "default": "normal"},
                  {"key": "prints", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "company", "kind": "choice", "options": [4, 5, 6, 7, 8], "default": 8},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do nothing;

-- A match lasts four minutes: the numbers of the short games (20270124000000_coin_balance.sql).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'dragon'
on conflict (game_id, version) do nothing;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('dragon_glass', 'dragon', 'glass', null, 110),
  ('dragon_dragon', 'dragon', 'dragon', null, 120),
  ('dragon_lava', 'dragon', 'lava', null, 130),
  ('dragon_egg', 'dragon', 'egg', null, 140),
  ('dragon_ring', 'dragon', 'ring', null, 150),
  ('dragon_victory', 'dragon', 'victory', null, 200),
  ('dragon_title', 'dragon', 'title', 'title', 300),
  ('dragon_badge', 'dragon', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('dragon_glass_rose', 'dragon', 'dragon_glass', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 100),
  ('dragon_glass_jade', 'dragon', 'dragon_glass', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"jade"}', 101),
  ('dragon_glass_amethyst', 'dragon', 'dragon_glass', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"amethyst"}', 102),
  ('dragon_glass_ice', 'dragon', 'dragon_glass', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 103),
  ('dragon_glass_obsidian', 'dragon', 'dragon_glass', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"obsidian"}', 104),
  ('dragon_glass_sun', 'dragon', 'dragon_glass', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"sun"}', 105),
  ('dragon_dragon_emerald', 'dragon', 'dragon_dragon', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"emerald"}', 120),
  ('dragon_dragon_sapphire', 'dragon', 'dragon_dragon', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sapphire"}', 121),
  ('dragon_dragon_night', 'dragon', 'dragon_dragon', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"night"}', 122),
  ('dragon_dragon_pearl', 'dragon', 'dragon_dragon', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"pearl"}', 123),
  ('dragon_dragon_gold', 'dragon', 'dragon_dragon', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 124),
  ('dragon_lava_rose', 'dragon', 'dragon_lava', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 140),
  ('dragon_lava_venom', 'dragon', 'dragon_lava', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"venom"}', 141),
  ('dragon_lava_frost', 'dragon', 'dragon_lava', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"frost"}', 142),
  ('dragon_lava_plasma', 'dragon', 'dragon_lava', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"plasma"}', 143),
  ('dragon_egg_silver', 'dragon', 'dragon_egg', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"silver"}', 160),
  ('dragon_egg_ruby', 'dragon', 'dragon_egg', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ruby"}', 161),
  ('dragon_egg_turquoise', 'dragon', 'dragon_egg', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"turquoise"}', 162),
  ('dragon_egg_galaxy', 'dragon', 'dragon_egg', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"galaxy"}', 163),
  ('dragon_ring_white', 'dragon', 'dragon_ring', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 180),
  ('dragon_ring_cyan', 'dragon', 'dragon_ring', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cyan"}', 181),
  ('dragon_ring_gold', 'dragon', 'dragon_ring', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 182),
  ('dragon_victory_embers', 'dragon', 'dragon_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"embers"}', 200),
  ('dragon_victory_eggs', 'dragon', 'dragon_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"eggs"}', 201),
  ('dragon_victory_crowns', 'dragon', 'dragon_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"crowns"}', 202),
  ('dragon_title_climber', 'dragon', 'dragon_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('dragon_title_tamer', 'dragon', 'dragon_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('dragon_title_lord', 'dragon', 'dragon_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('dragon_badge_winner', 'dragon', 'dragon_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('dragon_badge_streak', 'dragon', 'dragon_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('dragon_badge_collector', 'dragon', 'dragon_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('dragon_first_win', 'dragon', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'dragon_badge_winner', 10),
  ('dragon_games_25', 'dragon', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('dragon_wins_10', 'dragon', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'dragon_egg_ruby', 30),
  ('dragon_streak_3', 'dragon', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('dragon_streak_5', 'dragon', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'dragon_badge_streak', 50),
  ('dragon_level_10', 'dragon', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('dragon_level_20', 'dragon', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('dragon_games_100', 'dragon', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('dragon_wins_50', 'dragon', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'dragon_title_lord', 90),
  ('dragon_shows_3', 'dragon', 'category_owned', 'dragon_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('dragon_daily_3', 'dragon', 'games_played', 'daily', 3, 40, 20, 10),
  ('dragon_daily_win', 'dragon', 'wins', 'daily', 1, 40, 20, 20),
  ('dragon_daily_xp', 'dragon', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('dragon_weekly_10', 'dragon', 'games_played', 'weekly', 10, 120, 80, 40),
  ('dragon_weekly_wins_5', 'dragon', 'wins', 'weekly', 5, 120, 90, 50),
  ('dragon_weekly_friend_3', 'dragon', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('dragon_once_first', 'dragon', 'games_played', 'once', 1, 30, 50, 70),
  ('dragon_once_50', 'dragon', 'games_played', 'once', 50, 200, 200, 80),
  ('dragon_once_wins_25', 'dragon', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('dragon_glass_rose', 'coin', null, null, 100, 1, null),
  ('dragon_glass_jade', 'level', 5, null, null, 1, null),
  ('dragon_glass_amethyst', 'coin', null, null, 240, 1, null),
  ('dragon_glass_ice', 'coin', null, null, 240, 1, null),
  ('dragon_glass_obsidian', 'coin', null, null, 520, 3, null),
  ('dragon_glass_sun', 'coin', null, null, 1200, 6, null),
  ('dragon_dragon_emerald', 'coin', null, null, 100, 1, null),
  ('dragon_dragon_sapphire', 'coin', null, null, 240, 1, null),
  ('dragon_dragon_night', 'coin', null, null, 520, 3, null),
  ('dragon_dragon_pearl', 'coin', null, null, 520, 3, null),
  ('dragon_dragon_gold', 'coin', null, null, 1200, 6, null),
  ('dragon_lava_rose', 'coin', null, null, 240, 1, null),
  ('dragon_lava_venom', 'coin', null, null, 240, 1, null),
  ('dragon_lava_frost', 'coin', null, null, 520, 3, null),
  ('dragon_lava_plasma', 'coin', null, null, 1200, 6, null),
  ('dragon_egg_silver', 'coin', null, null, 100, 1, null),
  ('dragon_egg_ruby', 'achievement', null, 'dragon_wins_10', null, 1, null),
  ('dragon_egg_turquoise', 'coin', null, null, 240, 1, null),
  ('dragon_egg_galaxy', 'coin', null, null, 520, 3, null),
  ('dragon_ring_white', 'coin', null, null, 100, 1, null),
  ('dragon_ring_cyan', 'coin', null, null, 240, 1, null),
  ('dragon_ring_gold', 'coin', null, null, 520, 3, null),
  ('dragon_victory_embers', 'coin', null, null, 240, 1, null),
  ('dragon_victory_eggs', 'coin', null, null, 520, 3, null),
  ('dragon_victory_crowns', 'coin', null, null, 1200, 6, null),
  ('dragon_title_climber', 'level', 5, null, null, 1, null),
  ('dragon_title_tamer', 'level', 15, null, null, 1, null),
  ('dragon_title_lord', 'achievement', null, 'dragon_wins_50', null, 1, null),
  ('dragon_badge_winner', 'achievement', null, 'dragon_first_win', null, 1, null),
  ('dragon_badge_streak', 'achievement', null, 'dragon_streak_5', null, 1, null),
  ('dragon_badge_collector', 'collection', null, null, null, 1, '{dragon_dragon_gold,dragon_glass_sun,dragon_egg_ruby}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('dragon_glass_rose', false, 100),
  ('dragon_glass_jade', false, 101),
  ('dragon_glass_amethyst', false, 102),
  ('dragon_glass_ice', false, 103),
  ('dragon_glass_obsidian', false, 104),
  ('dragon_glass_sun', true, 105),
  ('dragon_dragon_emerald', false, 120),
  ('dragon_dragon_sapphire', false, 121),
  ('dragon_dragon_night', false, 122),
  ('dragon_dragon_pearl', false, 123),
  ('dragon_dragon_gold', true, 124),
  ('dragon_lava_rose', false, 140),
  ('dragon_lava_venom', false, 141),
  ('dragon_lava_frost', false, 142),
  ('dragon_lava_plasma', true, 143),
  ('dragon_egg_silver', false, 160),
  ('dragon_egg_ruby', false, 161),
  ('dragon_egg_turquoise', false, 162),
  ('dragon_egg_galaxy', false, 163),
  ('dragon_ring_white', false, 180),
  ('dragon_ring_cyan', false, 181),
  ('dragon_ring_gold', false, 182),
  ('dragon_victory_embers', false, 200),
  ('dragon_victory_eggs', false, 201),
  ('dragon_victory_crowns', true, 202),
  ('dragon_title_climber', false, 300),
  ('dragon_title_tamer', false, 301),
  ('dragon_title_lord', true, 302),
  ('dragon_badge_winner', false, 310),
  ('dragon_badge_streak', false, 311),
  ('dragon_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
