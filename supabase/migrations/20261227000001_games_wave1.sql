-- Referee games, wave 1 (docs/GAME-REFEREE.md): Battleship, Kızma Birader (ludo) and İsim Şehir (categories). Data only: the rules are the
-- TypeScript engines run by the game-referee Edge Function. Rollback: supabase/rollback/20261227000001_games_wave1.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('battleship', 'strategy', '1.0.0', 2, 2, false, true, 8, 'boat-outline', 60,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": true, "referee": true,
     "settings": [{"key": "mode", "kind": "choice", "options": ["classic", "salvo", "arsenal"], "default": "classic"},
                  {"key": "again", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "seconds", "kind": "number", "min": 15, "max": 60, "default": 30}]}'),
  ('ludo', 'dice', '1.0.0', 2, 4, false, true, 15, 'dice-outline', 70,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": true, "referee": true,
     "settings": [{"key": "pawns", "kind": "choice", "options": [4, 2], "default": 4},
                  {"key": "seconds", "kind": "number", "min": 10, "max": 40, "default": 20}]}'),
  ('categories', 'word', '1.0.0', 2, 8, false, true, 12, 'list-outline', 80,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "lang", "kind": "choice", "options": ["tr", "en"], "default": "tr"},
                  {"key": "sheet", "kind": "choice", "options": ["classic", "world", "full"], "default": "classic"},
                  {"key": "rounds", "kind": "choice", "options": [3, 5, 7], "default": 5},
                  {"key": "seconds", "kind": "number", "min": 45, "max": 120, "default": 75}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id in ('battleship', 'ludo', 'categories')
on conflict (game_id, version) do nothing;
