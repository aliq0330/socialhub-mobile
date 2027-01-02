-- Takes 20270407000000_starship_places.sql back: rooms of the game choose no place (rooms that did keep the word; the app of this state does not
-- read it), and the sixteen goods leave the store.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "company", "kind": "choice", "options": [5, 6, 7, 8], "default": 7},
                  {"key": "traitors", "kind": "choice", "options": [1, 2], "default": 1},
                  {"key": "jobs", "kind": "choice", "options": [4, 6, 8], "default": 6},
                  {"key": "minutes", "kind": "choice", "options": [6, 8, 12], "default": 8},
                  {"key": "cold", "kind": "choice", "options": ["fast", "normal", "slow"], "default": "normal"},
                  {"key": "sight", "kind": "choice", "options": ["near", "normal", "far"], "default": "normal"},
                  {"key": "talk", "kind": "choice", "options": [15, 25, 45, 75], "default": 25},
                  {"key": "reveal", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'starship';

-- the goods stay in the tables, because inventories and ledgers point to them and nobody loses what they bought
update public.game_store_products set is_active = false where item_id in ('starship_trail_ice', 'starship_trail_toxic', 'starship_trail_candy', 'starship_trail_gold', 'starship_holo_mint', 'starship_holo_rose', 'starship_holo_violet', 'starship_holo_gold', 'starship_stamp_hand', 'starship_stamp_bolt', 'starship_stamp_skull', 'starship_stamp_crown', 'starship_table_radar', 'starship_table_flower', 'starship_table_galaxy', 'starship_table_sun');
