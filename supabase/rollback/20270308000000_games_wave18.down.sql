-- Takes 20270308000000_games_wave18.sql back: rooms of Balon Savaşı choose neither a way to play nor an arena. Rooms that did keep their settings; the
-- app that belongs to this state does not read them.

update public.games set manifest = manifest || '{
     "settings": [{"key": "rounds", "kind": "choice", "options": [1, 2, 3], "default": 3},
                  {"key": "time", "kind": "choice", "options": [60, 75, 90], "default": 75},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "wind", "kind": "choice", "options": ["off", "normal", "strong"], "default": "normal"},
                  {"key": "gifts", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'balloons';
