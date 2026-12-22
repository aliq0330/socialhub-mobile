-- Referee games, wave 5 (docs/GAME-REFEREE.md, docs/ARENA.md): Hava Hokeyi and Kafa Topu. The match runs on the arena server; the referee books it.
-- Rollback: supabase/rollback/20261231000000_games_wave5.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('hockey', 'reflex', '1.0.0', 2, 2, false, true, 4, 'disc-outline', 180,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true,
     "settings": [{"key": "goals", "kind": "choice", "options": [5, 7, 10], "default": 7},
                  {"key": "length", "kind": "choice", "options": [90, 150, 240], "default": 150},
                  {"key": "speed", "kind": "choice", "options": ["calm", "normal", "fast"], "default": "normal"},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"}]}'),
  ('headball', 'reflex', '1.0.0', 2, 2, false, true, 3, 'football-outline', 190,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": false, "referee": true,
     "settings": [{"key": "length", "kind": "choice", "options": [60, 90, 150], "default": 90},
                  {"key": "goals", "kind": "choice", "options": [3, 5, 7, 0], "default": 7},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id in ('hockey', 'headball')
on conflict (game_id, version) do nothing;
