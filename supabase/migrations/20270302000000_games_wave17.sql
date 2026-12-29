-- Balon Savaşı (Balloon Battle): the game, its store, missions and achievements (docs/BALLOONS.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270302000000_games_wave17.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('balloons', 'reflex', '1.0.0', 2, 8, true, true, 5, 'balloon-outline', 336,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true, "voice": "judged", "crew": {"side": 4, "bots": true},
     "settings": [{"key": "rounds", "kind": "choice", "options": [1, 2, 3], "default": 3},
                  {"key": "time", "kind": "choice", "options": [60, 75, 90], "default": 75},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "wind", "kind": "choice", "options": ["off", "normal", "strong"], "default": "normal"},
                  {"key": "gifts", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do update set is_active = true;

-- The rewards of Dev Top: a match of about the same length (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'balloons'
on conflict (game_id, version) do nothing;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'game_reward_configs' and column_name = 'full_play_seconds') then
    update public.game_reward_configs set coin_participation = 14, coin_win = 20, coin_rank = 5, full_play_seconds = 180,
      short_coin_participation = 8, short_coin_win = 12, short_coin_rank = 4, note = 'medium game (coin balance)'
    where game_id = 'balloons' and version = 1 and full_play_seconds = 0;
  end if;
end $$;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('balloons_balloon', 'balloons', 'balloon', null, 110),
  ('balloons_gun', 'balloons', 'gun', null, 120),
  ('balloons_sky', 'balloons', 'sky', null, 130),
  ('balloons_burst', 'balloons', 'burst', null, 140),
  ('balloons_trail', 'balloons', 'trail', null, 150),
  ('balloons_victory', 'balloons', 'victory', null, 200),
  ('balloons_title', 'balloons', 'title', 'title', 300),
  ('balloons_badge', 'balloons', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('balloons_balloon_stripes', 'balloons', 'balloons_balloon', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"stripes"}', 100),
  ('balloons_balloon_dots', 'balloons', 'balloons_balloon', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"dots"}', 101),
  ('balloons_balloon_chevron', 'balloons', 'balloons_balloon', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"chevron"}', 102),
  ('balloons_balloon_stars', 'balloons', 'balloons_balloon', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"stars"}', 103),
  ('balloons_balloon_hearts', 'balloons', 'balloons_balloon', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"hearts"}', 104),
  ('balloons_balloon_swirl', 'balloons', 'balloons_balloon', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"swirl"}', 105),
  ('balloons_balloon_foil', 'balloons', 'balloons_balloon', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"foil"}', 106),
  ('balloons_gun_mint', 'balloons', 'balloons_gun', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 120),
  ('balloons_gun_cherry', 'balloons', 'balloons_gun', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"cherry"}', 121),
  ('balloons_gun_ocean', 'balloons', 'balloons_gun', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ocean"}', 122),
  ('balloons_gun_royal', 'balloons', 'balloons_gun', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"royal"}', 123),
  ('balloons_gun_gold', 'balloons', 'balloons_gun', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 124),
  ('balloons_sky_morning', 'balloons', 'balloons_sky', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"morning"}', 140),
  ('balloons_sky_sunset', 'balloons', 'balloons_sky', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 141),
  ('balloons_sky_candy', 'balloons', 'balloons_sky', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 142),
  ('balloons_sky_night', 'balloons', 'balloons_sky', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"night"}', 143),
  ('balloons_burst_confetti', 'balloons', 'balloons_burst', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"confetti"}', 160),
  ('balloons_burst_snow', 'balloons', 'balloons_burst', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"snow"}', 161),
  ('balloons_burst_petals', 'balloons', 'balloons_burst', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"petals"}', 162),
  ('balloons_burst_coins', 'balloons', 'balloons_burst', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"coins"}', 163),
  ('balloons_trail_breeze', 'balloons', 'balloons_trail', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"breeze"}', 180),
  ('balloons_trail_bubbles', 'balloons', 'balloons_trail', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"bubbles"}', 181),
  ('balloons_trail_stardust', 'balloons', 'balloons_trail', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"stardust"}', 182),
  ('balloons_trail_rainbow', 'balloons', 'balloons_trail', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"rainbow"}', 183),
  ('balloons_victory_balloons', 'balloons', 'balloons_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"balloons"}', 200),
  ('balloons_victory_pops', 'balloons', 'balloons_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"pops"}', 201),
  ('balloons_victory_airship', 'balloons', 'balloons_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"airship"}', 202),
  ('balloons_title_rookie', 'balloons', 'balloons_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('balloons_title_ace', 'balloons', 'balloons_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('balloons_title_king', 'balloons', 'balloons_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('balloons_badge_winner', 'balloons', 'balloons_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('balloons_badge_streak', 'balloons', 'balloons_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('balloons_badge_collector', 'balloons', 'balloons_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('balloons_first_win', 'balloons', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'balloons_badge_winner', 10),
  ('balloons_games_25', 'balloons', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('balloons_wins_10', 'balloons', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'balloons_balloon_swirl', 30),
  ('balloons_streak_3', 'balloons', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('balloons_streak_5', 'balloons', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'balloons_badge_streak', 50),
  ('balloons_level_10', 'balloons', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('balloons_level_20', 'balloons', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('balloons_games_100', 'balloons', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('balloons_wins_50', 'balloons', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'balloons_title_king', 90),
  ('balloons_shows_3', 'balloons', 'category_owned', 'balloons_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('balloons_daily_3', 'balloons', 'games_played', 'daily', 3, 40, 20, 10),
  ('balloons_daily_win', 'balloons', 'wins', 'daily', 1, 40, 20, 20),
  ('balloons_daily_xp', 'balloons', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('balloons_weekly_10', 'balloons', 'games_played', 'weekly', 10, 120, 80, 40),
  ('balloons_weekly_wins_5', 'balloons', 'wins', 'weekly', 5, 120, 90, 50),
  ('balloons_weekly_friend_3', 'balloons', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('balloons_once_first', 'balloons', 'games_played', 'once', 1, 30, 50, 70),
  ('balloons_once_50', 'balloons', 'games_played', 'once', 50, 200, 200, 80),
  ('balloons_once_wins_25', 'balloons', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('balloons_balloon_stripes', 'coin', null, null, 100, 1, null),
  ('balloons_balloon_dots', 'coin', null, null, 100, 1, null),
  ('balloons_balloon_chevron', 'coin', null, null, 240, 1, null),
  ('balloons_balloon_stars', 'coin', null, null, 240, 1, null),
  ('balloons_balloon_hearts', 'coin', null, null, 520, 3, null),
  ('balloons_balloon_swirl', 'achievement', null, 'balloons_wins_10', null, 1, null),
  ('balloons_balloon_foil', 'coin', null, null, 1200, 6, null),
  ('balloons_gun_mint', 'coin', null, null, 100, 1, null),
  ('balloons_gun_cherry', 'coin', null, null, 240, 1, null),
  ('balloons_gun_ocean', 'level', 5, null, null, 1, null),
  ('balloons_gun_royal', 'coin', null, null, 520, 3, null),
  ('balloons_gun_gold', 'coin', null, null, 1200, 6, null),
  ('balloons_sky_morning', 'coin', null, null, 240, 1, null),
  ('balloons_sky_sunset', 'coin', null, null, 240, 1, null),
  ('balloons_sky_candy', 'coin', null, null, 520, 3, null),
  ('balloons_sky_night', 'coin', null, null, 520, 3, null),
  ('balloons_burst_confetti', 'coin', null, null, 100, 1, null),
  ('balloons_burst_snow', 'coin', null, null, 240, 1, null),
  ('balloons_burst_petals', 'coin', null, null, 520, 3, null),
  ('balloons_burst_coins', 'coin', null, null, 1200, 6, null),
  ('balloons_trail_breeze', 'coin', null, null, 100, 1, null),
  ('balloons_trail_bubbles', 'coin', null, null, 240, 1, null),
  ('balloons_trail_stardust', 'coin', null, null, 520, 3, null),
  ('balloons_trail_rainbow', 'coin', null, null, 1200, 6, null),
  ('balloons_victory_balloons', 'coin', null, null, 240, 1, null),
  ('balloons_victory_pops', 'coin', null, null, 520, 3, null),
  ('balloons_victory_airship', 'coin', null, null, 1200, 6, null),
  ('balloons_title_rookie', 'level', 5, null, null, 1, null),
  ('balloons_title_ace', 'level', 15, null, null, 1, null),
  ('balloons_title_king', 'achievement', null, 'balloons_wins_50', null, 1, null),
  ('balloons_badge_winner', 'achievement', null, 'balloons_first_win', null, 1, null),
  ('balloons_badge_streak', 'achievement', null, 'balloons_streak_5', null, 1, null),
  ('balloons_badge_collector', 'collection', null, null, null, 1, '{balloons_balloon_foil,balloons_gun_gold,balloons_burst_coins}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('balloons_balloon_stripes', false, 100),
  ('balloons_balloon_dots', false, 101),
  ('balloons_balloon_chevron', false, 102),
  ('balloons_balloon_stars', false, 103),
  ('balloons_balloon_hearts', false, 104),
  ('balloons_balloon_swirl', false, 105),
  ('balloons_balloon_foil', true, 106),
  ('balloons_gun_mint', false, 120),
  ('balloons_gun_cherry', false, 121),
  ('balloons_gun_ocean', false, 122),
  ('balloons_gun_royal', false, 123),
  ('balloons_gun_gold', true, 124),
  ('balloons_sky_morning', false, 140),
  ('balloons_sky_sunset', false, 141),
  ('balloons_sky_candy', false, 142),
  ('balloons_sky_night', false, 143),
  ('balloons_burst_confetti', false, 160),
  ('balloons_burst_snow', false, 161),
  ('balloons_burst_petals', false, 162),
  ('balloons_burst_coins', true, 163),
  ('balloons_trail_breeze', false, 180),
  ('balloons_trail_bubbles', false, 181),
  ('balloons_trail_stardust', false, 182),
  ('balloons_trail_rainbow', true, 183),
  ('balloons_victory_balloons', false, 200),
  ('balloons_victory_pops', false, 201),
  ('balloons_victory_airship', true, 202),
  ('balloons_title_rookie', false, 300),
  ('balloons_title_ace', false, 301),
  ('balloons_title_king', true, 302),
  ('balloons_badge_winner', false, 310),
  ('balloons_badge_streak', false, 311),
  ('balloons_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
