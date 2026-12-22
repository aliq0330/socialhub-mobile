-- Referee games, wave 6 (docs/KOREBE.md, docs/ARENA.md): Körebe, two to seven people. The match runs on the arena server; the referee books it.
-- Rollback: supabase/rollback/20270101000000_games_wave6.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('korebe', 'reflex', '1.0.0', 2, 7, false, true, 5, 'eye-off-outline', 200,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "minutes", "kind": "choice", "options": [3, 4, 6, 8], "default": 4},
                  {"key": "pace", "kind": "choice", "options": ["calm", "normal", "fast"], "default": "normal"},
                  {"key": "ears", "kind": "choice", "options": ["faint", "normal", "sharp"], "default": "normal"},
                  {"key": "company", "kind": "choice", "options": [4, 5, 6, 7], "default": 7},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id = 'korebe'
on conflict (game_id, version) do nothing;
