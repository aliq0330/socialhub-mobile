-- Balon Savaşı: five ways to play and four arenas to choose from (docs/BALLOONS.md). Only the list of the room's settings changes: a room that names no
-- way to play and no arena is played as before (Takım Savaşı on Gökyüzü Adaları). No table, no function and no grant changes. Safe to run twice.
-- Rollback: supabase/rollback/20270308000000_games_wave18.down.sql.

update public.games set manifest = manifest || '{
     "settings": [{"key": "mode", "kind": "choice", "options": ["team", "king", "survival", "steal", "giant"], "default": "team"},
                  {"key": "map", "kind": "choice", "options": ["surprise", "isles", "candy", "pirate", "space"], "default": "surprise"},
                  {"key": "rounds", "kind": "choice", "options": [1, 2, 3], "default": 3},
                  {"key": "time", "kind": "choice", "options": [60, 75, 90], "default": 75},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "wind", "kind": "choice", "options": ["off", "normal", "strong"], "default": "normal"},
                  {"key": "gifts", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'balloons';
