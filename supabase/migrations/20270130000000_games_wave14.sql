-- Dev Top (Giant Ball): the game, its store, missions and achievements (docs/GIANTBALL.md, docs/GAME-STORE.md).
-- Data only: no table, no function and no grant changes; prices, rules and rewards stay on the server. Every item is a look and changes no
-- result of a game. The store rows are generated from src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270130000000_games_wave14.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('giantball', 'reflex', '1.0.0', 2, 8, true, true, 6, 'football-outline', 245,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true,
     "settings": [{"key": "minutes", "kind": "choice", "options": [3, 4, 6], "default": 4},
                  {"key": "goals", "kind": "choice", "options": [3, 5, 7, 99], "default": 99},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "ball", "kind": "choice", "options": ["light", "normal", "heavy"], "default": "normal"},
                  {"key": "orbs", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3), then the coins of the medium games
-- (coin balance, 20270124000000): the full amount from three minutes of play.
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'giantball'
on conflict (game_id, version) do nothing;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'game_reward_configs' and column_name = 'full_play_seconds') then
    update public.game_reward_configs set coin_participation = 14, coin_win = 20, coin_rank = 5, full_play_seconds = 180,
      short_coin_participation = 8, short_coin_win = 12, short_coin_rank = 4, note = 'medium game (coin balance)'
    where game_id = 'giantball' and version = 1 and full_play_seconds = 0;
  end if;
end $$;

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('giantball_ball', 'giantball', 'ball', null, 110),
  ('giantball_rope', 'giantball', 'rope', null, 120),
  ('giantball_glider', 'giantball', 'glider', null, 130),
  ('giantball_sky', 'giantball', 'sky', null, 140),
  ('giantball_boom', 'giantball', 'boom', null, 150),
  ('giantball_victory', 'giantball', 'victory', null, 200),
  ('giantball_title', 'giantball', 'title', 'title', 300),
  ('giantball_badge', 'giantball', 'badge', 'badge', 310)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('giantball_ball_beach', 'giantball', 'giantball_ball', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"beach"}', 100),
  ('giantball_ball_lava', 'giantball', 'giantball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lava"}', 101),
  ('giantball_ball_toxic', 'giantball', 'giantball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"toxic"}', 102),
  ('giantball_ball_mars', 'giantball', 'giantball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"mars"}', 103),
  ('giantball_ball_candy', 'giantball', 'giantball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 104),
  ('giantball_ball_disco', 'giantball', 'giantball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"disco"}', 105),
  ('giantball_ball_planet', 'giantball', 'giantball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"planet"}', 106),
  ('giantball_ball_gold', 'giantball', 'giantball_ball', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 107),
  ('giantball_rope_white', 'giantball', 'giantball_rope', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"white"}', 120),
  ('giantball_rope_acid', 'giantball', 'giantball_rope', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"acid"}', 121),
  ('giantball_rope_ember', 'giantball', 'giantball_rope', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ember"}', 122),
  ('giantball_rope_plasma', 'giantball', 'giantball_rope', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"plasma"}', 123),
  ('giantball_rope_gold', 'giantball', 'giantball_rope', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 124),
  ('giantball_glider_night', 'giantball', 'giantball_glider', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"night"}', 140),
  ('giantball_glider_mint', 'giantball', 'giantball_glider', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 141),
  ('giantball_glider_tiger', 'giantball', 'giantball_glider', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"tiger"}', 142),
  ('giantball_glider_rose', 'giantball', 'giantball_glider', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 143),
  ('giantball_glider_royal', 'giantball', 'giantball_glider', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"royal"}', 144),
  ('giantball_sky_sunset', 'giantball', 'giantball_sky', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sunset"}', 160),
  ('giantball_sky_storm', 'giantball', 'giantball_sky', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"storm"}', 161),
  ('giantball_sky_aurora', 'giantball', 'giantball_sky', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"aurora"}', 162),
  ('giantball_sky_cherry', 'giantball', 'giantball_sky', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"cherry"}', 163),
  ('giantball_boom_ice', 'giantball', 'giantball_boom', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 180),
  ('giantball_boom_gold', 'giantball', 'giantball_boom', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 181),
  ('giantball_boom_neon', 'giantball', 'giantball_boom', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"neon"}', 182),
  ('giantball_boom_rainbow', 'giantball', 'giantball_boom', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"rainbow"}', 183),
  ('giantball_victory_footballs', 'giantball', 'giantball_victory', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"footballs"}', 220),
  ('giantball_victory_fireballs', 'giantball', 'giantball_victory', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"fireballs"}', 221),
  ('giantball_victory_champions', 'giantball', 'giantball_victory', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"champions"}', 222),
  ('giantball_title_rookie', 'giantball', 'giantball_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 300),
  ('giantball_title_striker', 'giantball', 'giantball_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 301),
  ('giantball_title_giant', 'giantball', 'giantball_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 302),
  ('giantball_badge_winner', 'giantball', 'giantball_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 310),
  ('giantball_badge_streak', 'giantball', 'giantball_badge', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 311),
  ('giantball_badge_collector', 'giantball', 'giantball_badge', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"diamond"}', 312)
on conflict (id) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('giantball_first_win', 'giantball', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'giantball_badge_winner', 10),
  ('giantball_games_25', 'giantball', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('giantball_wins_10', 'giantball', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, 'giantball_ball_planet', 30),
  ('giantball_streak_3', 'giantball', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('giantball_streak_5', 'giantball', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'giantball_badge_streak', 50),
  ('giantball_level_10', 'giantball', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('giantball_level_20', 'giantball', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('giantball_games_100', 'giantball', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('giantball_wins_50', 'giantball', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, 'giantball_title_giant', 90),
  ('giantball_shows_3', 'giantball', 'category_owned', 'giantball_victory', 3, 'legendary', 'sparkles-outline', 200, 150, null, 100)
on conflict (id) do update set reward_item = coalesce(public.achievements.reward_item, excluded.reward_item), is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('giantball_daily_3', 'giantball', 'games_played', 'daily', 3, 40, 20, 10),
  ('giantball_daily_win', 'giantball', 'wins', 'daily', 1, 40, 20, 20),
  ('giantball_daily_xp', 'giantball', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('giantball_weekly_10', 'giantball', 'games_played', 'weekly', 10, 120, 80, 40),
  ('giantball_weekly_wins_5', 'giantball', 'wins', 'weekly', 5, 120, 90, 50),
  ('giantball_weekly_friend_3', 'giantball', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('giantball_once_first', 'giantball', 'games_played', 'once', 1, 30, 50, 70),
  ('giantball_once_50', 'giantball', 'games_played', 'once', 50, 200, 200, 80),
  ('giantball_once_wins_25', 'giantball', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('giantball_ball_beach', 'coin', null, null, 100, 1, null),
  ('giantball_ball_lava', 'level', 5, null, null, 1, null),
  ('giantball_ball_toxic', 'coin', null, null, 240, 1, null),
  ('giantball_ball_mars', 'coin', null, null, 240, 1, null),
  ('giantball_ball_candy', 'coin', null, null, 520, 3, null),
  ('giantball_ball_disco', 'coin', null, null, 520, 3, null),
  ('giantball_ball_planet', 'achievement', null, 'giantball_wins_10', null, 1, null),
  ('giantball_ball_gold', 'coin', null, null, 1200, 6, null),
  ('giantball_rope_white', 'coin', null, null, 100, 1, null),
  ('giantball_rope_acid', 'coin', null, null, 100, 1, null),
  ('giantball_rope_ember', 'coin', null, null, 240, 1, null),
  ('giantball_rope_plasma', 'coin', null, null, 520, 3, null),
  ('giantball_rope_gold', 'coin', null, null, 1200, 6, null),
  ('giantball_glider_night', 'coin', null, null, 100, 1, null),
  ('giantball_glider_mint', 'coin', null, null, 100, 1, null),
  ('giantball_glider_tiger', 'coin', null, null, 240, 1, null),
  ('giantball_glider_rose', 'coin', null, null, 240, 1, null),
  ('giantball_glider_royal', 'coin', null, null, 1200, 6, null),
  ('giantball_sky_sunset', 'coin', null, null, 240, 1, null),
  ('giantball_sky_storm', 'coin', null, null, 240, 1, null),
  ('giantball_sky_aurora', 'coin', null, null, 520, 3, null),
  ('giantball_sky_cherry', 'coin', null, null, 520, 3, null),
  ('giantball_boom_ice', 'coin', null, null, 100, 1, null),
  ('giantball_boom_gold', 'coin', null, null, 240, 1, null),
  ('giantball_boom_neon', 'coin', null, null, 520, 3, null),
  ('giantball_boom_rainbow', 'coin', null, null, 1200, 6, null),
  ('giantball_victory_footballs', 'coin', null, null, 240, 1, null),
  ('giantball_victory_fireballs', 'coin', null, null, 520, 3, null),
  ('giantball_victory_champions', 'coin', null, null, 1200, 6, null),
  ('giantball_title_rookie', 'level', 5, null, null, 1, null),
  ('giantball_title_striker', 'level', 15, null, null, 1, null),
  ('giantball_title_giant', 'achievement', null, 'giantball_wins_50', null, 1, null),
  ('giantball_badge_winner', 'achievement', null, 'giantball_first_win', null, 1, null),
  ('giantball_badge_streak', 'achievement', null, 'giantball_streak_5', null, 1, null),
  ('giantball_badge_collector', 'collection', null, null, null, 1, '{giantball_ball_gold,giantball_glider_royal,giantball_boom_rainbow}')
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('giantball_ball_beach', false, 100),
  ('giantball_ball_lava', false, 101),
  ('giantball_ball_toxic', false, 102),
  ('giantball_ball_mars', false, 103),
  ('giantball_ball_candy', false, 104),
  ('giantball_ball_disco', false, 105),
  ('giantball_ball_planet', false, 106),
  ('giantball_ball_gold', true, 107),
  ('giantball_rope_white', false, 120),
  ('giantball_rope_acid', false, 121),
  ('giantball_rope_ember', false, 122),
  ('giantball_rope_plasma', false, 123),
  ('giantball_rope_gold', true, 124),
  ('giantball_glider_night', false, 140),
  ('giantball_glider_mint', false, 141),
  ('giantball_glider_tiger', false, 142),
  ('giantball_glider_rose', false, 143),
  ('giantball_glider_royal', true, 144),
  ('giantball_sky_sunset', false, 160),
  ('giantball_sky_storm', false, 161),
  ('giantball_sky_aurora', false, 162),
  ('giantball_sky_cherry', false, 163),
  ('giantball_boom_ice', false, 180),
  ('giantball_boom_gold', false, 181),
  ('giantball_boom_neon', false, 182),
  ('giantball_boom_rainbow', true, 183),
  ('giantball_victory_footballs', false, 220),
  ('giantball_victory_fireballs', false, 221),
  ('giantball_victory_champions', true, 222),
  ('giantball_title_rookie', false, 300),
  ('giantball_title_striker', false, 301),
  ('giantball_title_giant', true, 302),
  ('giantball_badge_winner', false, 310),
  ('giantball_badge_streak', false, 311),
  ('giantball_badge_collector', true, 312)
on conflict (item_id) do update set is_active = true;
