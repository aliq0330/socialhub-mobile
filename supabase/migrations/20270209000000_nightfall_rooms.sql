-- NIGHTFALL becomes a game of the shared rooms (docs/NIGHTFALL-SERVER.md): invitations, room chat, lobby, quick match, coins, XP and results like every
-- other game. The match itself runs on its own server (`server/games/`), which the referee asks how it ended. Nobody can watch from outside: a
-- spectator would see both teams.
-- Safe to run twice. Rollback: supabase/rollback/20270209000000_nightfall_rooms.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('nightfall', 'reflex', '1.0.0', 2, 10, true, false, 15, 'shield-half-outline', 325,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "map", "kind": "choice", "options": ["any", "industrial", "bazaar", "glacier"], "default": "any"},
                  {"key": "sides", "kind": "choice", "options": ["versus", "together"], "default": "versus"},
                  {"key": "size", "kind": "choice", "options": [1, 2, 3, 4, 5], "default": 4},
                  {"key": "wins", "kind": "choice", "options": [4, 7], "default": 7},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do update set is_active = true;

-- A long game: the numbers of Batak and the property game, less when it ends within five minutes.
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp, coin_participation, coin_win, coin_rank,
    min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note, full_play_seconds, short_coin_participation, short_coin_win, short_coin_rank)
select 'nightfall', 1, true, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp, coin_participation, coin_win, coin_rank,
    min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note, full_play_seconds, short_coin_participation, short_coin_win, short_coin_rank
from public.game_reward_configs where game_id = 'batak' and is_active
on conflict (game_id, version) do update set is_active = true;

insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('nightfall_first_win', 'nightfall', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, null, 10),
  ('nightfall_games_25', 'nightfall', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('nightfall_wins_10', 'nightfall', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, null, 30),
  ('nightfall_streak_3', 'nightfall', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('nightfall_streak_5', 'nightfall', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, null, 50),
  ('nightfall_level_10', 'nightfall', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('nightfall_level_20', 'nightfall', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('nightfall_games_100', 'nightfall', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('nightfall_wins_50', 'nightfall', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, null, 90)
on conflict (id) do update set is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('nightfall_daily_3', 'nightfall', 'games_played', 'daily', 3, 40, 20, 10),
  ('nightfall_daily_win', 'nightfall', 'wins', 'daily', 1, 40, 20, 20),
  ('nightfall_daily_xp', 'nightfall', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('nightfall_weekly_10', 'nightfall', 'games_played', 'weekly', 10, 120, 80, 40),
  ('nightfall_weekly_wins_5', 'nightfall', 'wins', 'weekly', 5, 120, 90, 50),
  ('nightfall_weekly_friend_3', 'nightfall', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('nightfall_once_first', 'nightfall', 'games_played', 'once', 1, 30, 50, 70),
  ('nightfall_once_50', 'nightfall', 'games_played', 'once', 50, 200, 200, 80),
  ('nightfall_once_wins_25', 'nightfall', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;
