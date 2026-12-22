-- Referee games, wave 4 (docs/GAME-REFEREE.md): Bilardo, Mini Golf and Basket Atışı, three 3D games with physics judged by the referee.
-- Rollback: supabase/rollback/20261230000000_games_wave4.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('pool', 'strategy', '1.0.0', 2, 2, false, true, 10, 'ellipse-outline', 150,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": true, "referee": true,
     "settings": [{"key": "mode", "kind": "choice", "options": ["eight", "nine"], "default": "eight"},
                  {"key": "frames", "kind": "choice", "options": [1, 2, 3], "default": 1},
                  {"key": "guide", "kind": "choice", "options": ["long", "short", "off"], "default": "long"},
                  {"key": "call", "kind": "choice", "options": ["off", "on"], "default": "off"},
                  {"key": "seconds", "kind": "number", "min": 20, "max": 60, "default": 40}]}'),
  ('golf', 'party', '1.0.0', 2, 6, false, true, 8, 'golf-outline', 160,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true,
     "settings": [{"key": "holes", "kind": "choice", "options": [3, 6, 9], "default": 6},
                  {"key": "course", "kind": "choice", "options": ["easy", "mixed", "hard"], "default": "mixed"},
                  {"key": "seconds", "kind": "number", "min": 45, "max": 120, "default": 75}]}'),
  ('hoops', 'reflex', '1.0.0', 2, 6, false, true, 4, 'basketball-outline', 170,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true,
     "settings": [{"key": "racks", "kind": "choice", "options": [3, 5, 7], "default": 5},
                  {"key": "seconds", "kind": "number", "min": 15, "max": 40, "default": 20},
                  {"key": "aid", "kind": "choice", "options": ["easy", "normal", "pro"], "default": "normal"},
                  {"key": "moving", "kind": "choice", "options": ["off", "late", "always"], "default": "late"}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id in ('pool', 'golf', 'hoops')
on conflict (game_id, version) do nothing;
