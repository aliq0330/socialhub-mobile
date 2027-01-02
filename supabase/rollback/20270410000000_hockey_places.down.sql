-- Takes 20270410000000_hockey_places.sql back: rooms of the game choose no place (rooms that did keep the word; the app of
-- this state does not read it), and the fifteen goods leave the store.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "goals", "kind": "choice", "options": [5, 7, 10], "default": 7},
                  {"key": "length", "kind": "choice", "options": [90, 150, 240], "default": 150},
                  {"key": "speed", "kind": "choice", "options": ["calm", "normal", "fast"], "default": "normal"},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"}]}'::jsonb
 where id = 'hockey';

update public.chat_game_kinds set settings = settings - '{map}'::text[] where game_id = 'hockey';

-- the goods stay in the tables, because inventories and ledgers point to them and nobody loses what they bought
update public.game_store_products set is_active = false where item_id in ('hockey_puck_record', 'hockey_puck_donut', 'hockey_puck_coin', 'hockey_puck_melon', 'hockey_tail_mint', 'hockey_tail_fire', 'hockey_tail_rainbow', 'hockey_tail_stars', 'hockey_flash_ice', 'hockey_flash_sun', 'hockey_flash_disco', 'hockey_flash_aurora', 'hockey_mallet_gear', 'hockey_mallet_ufo', 'hockey_mallet_crystal');
