-- Takes 20270408000000_dodgeball_courts.sql back: rooms of the game choose no court and no special balls (rooms that did keep the words; the app of
-- this state does not read them), and the twelve goods leave the store.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "size", "kind": "choice", "options": [2, 3, 4], "default": 4},
                  {"key": "sides", "kind": "choice", "options": ["versus", "together"], "default": "versus"},
                  {"key": "wins", "kind": "choice", "options": [1, 2, 3], "default": 2},
                  {"key": "seconds", "kind": "choice", "options": [60, 90, 120], "default": 90},
                  {"key": "balls", "kind": "choice", "options": [3, 5, 6], "default": 5},
                  {"key": "catch", "kind": "choice", "options": ["easy", "normal", "hard"], "default": "normal"},
                  {"key": "rescue", "kind": "choice", "options": ["off", "on"], "default": "off"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'dodgeball';

-- the goods stay in the tables, because inventories and ledgers point to them and nobody loses what they bought
update public.game_store_products set is_active = false where item_id in ('dodgeball_ball_melon', 'dodgeball_ball_bee', 'dodgeball_ball_frost', 'dodgeball_ball_planet', 'dodgeball_glove_mint', 'dodgeball_glove_rose', 'dodgeball_glove_violet', 'dodgeball_glove_sun', 'dodgeball_number_ice', 'dodgeball_number_lime', 'dodgeball_number_flame', 'dodgeball_number_gold');
