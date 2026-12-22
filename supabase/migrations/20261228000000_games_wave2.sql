-- Referee games, wave 2 (docs/GAME-REFEREE.md): chess, backgammon (Tavla), Pişti and Batak. Data only: the rules are the TypeScript engines run
-- by the game-referee Edge Function. Rollback: supabase/rollback/20261228000000_games_wave2.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('chess', 'strategy', '1.0.0', 2, 2, false, true, 20, 'trophy-outline', 90,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": true, "referee": true,
     "settings": [{"key": "minutes", "kind": "choice", "options": [3, 5, 10, 20], "default": 10},
                  {"key": "bonus", "kind": "choice", "options": [0, 3, 5, 10], "default": 3}]}'),
  ('backgammon', 'dice', '1.0.0', 2, 2, false, true, 15, 'dice-outline', 100,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": true, "referee": true,
     "settings": [{"key": "points", "kind": "choice", "options": [1, 3, 5, 7], "default": 3},
                  {"key": "cube", "kind": "choice", "options": ["off", "on"], "default": "off"},
                  {"key": "seconds", "kind": "number", "min": 20, "max": 90, "default": 45}]}'),
  ('pisti', 'cards', '1.0.0', 2, 4, false, true, 12, 'copy-outline', 110,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": true, "referee": true,
     "settings": [{"key": "target", "kind": "choice", "options": [51, 101, 151], "default": 101},
                  {"key": "sides", "kind": "choice", "options": ["single", "pairs"], "default": "single"},
                  {"key": "seconds", "kind": "number", "min": 10, "max": 40, "default": 20}]}'),
  ('batak', 'cards', '1.0.0', 2, 4, false, true, 20, 'heart-outline', 120,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": true, "referee": true,
     "settings": [{"key": "rounds", "kind": "choice", "options": [3, 5, 9], "default": 5},
                  {"key": "trump", "kind": "choice", "options": ["choose", "spades"], "default": "choose"},
                  {"key": "sides", "kind": "choice", "options": ["single", "pairs"], "default": "single"},
                  {"key": "seconds", "kind": "number", "min": 10, "max": 45, "default": 20}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id in ('chess', 'backgammon', 'pisti', 'batak')
on conflict (game_id, version) do nothing;
