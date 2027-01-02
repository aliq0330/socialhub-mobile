-- Takes 20270406010000_hideseek_places.sql back: rooms of the game choose no place (rooms that did keep the word; the app of this state does not
-- read it), and the twelve goods leave the store.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "minutes", "kind": "choice", "options": [2, 3, 4, 5], "default": 3},
                  {"key": "halves", "kind": "choice", "options": [1, 2], "default": 1},
                  {"key": "hide", "kind": "choice", "options": [15, 25, 40], "default": 25},
                  {"key": "things", "kind": "choice", "options": ["few", "normal", "many"], "default": "normal"},
                  {"key": "radar", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'hideseek';

-- the goods stay in the tables, because inventories and ledgers point to them and nobody loses what they bought
update public.game_store_products set is_active = false where item_id in ('hideseek_lamp_mint', 'hideseek_lamp_rose', 'hideseek_lamp_violet', 'hideseek_lamp_gold', 'hideseek_radar_aqua', 'hideseek_radar_lime', 'hideseek_radar_violet', 'hideseek_radar_gold', 'hideseek_stamp_star', 'hideseek_stamp_heart', 'hideseek_stamp_bolt', 'hideseek_stamp_crown');
