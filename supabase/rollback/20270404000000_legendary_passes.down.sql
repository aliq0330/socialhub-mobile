-- Takes 20270404000000_legendary_passes.sql back: rooms of the game choose no passage (rooms that did keep the word; the app of this state does not read it), and the
-- twelve looks leave the store. The items stay, because inventories and ledgers point to them and nobody loses what they bought.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "minutes", "kind": "choice", "options": [3, 4, 5, 6], "default": 4},
                  {"key": "rows", "kind": "choice", "options": [10, 12, 15], "default": 12},
                  {"key": "renew", "kind": "choice", "options": [20, 30, 45], "default": 30},
                  {"key": "temper", "kind": "choice", "options": ["calm", "normal", "wild"], "default": "normal"},
                  {"key": "prints", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "company", "kind": "choice", "options": [4, 5, 6, 7, 8], "default": 8},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'dragon';

update public.game_store_products set is_active = false where item_id in ('dragon_kraken_moss', 'dragon_kraken_abyss', 'dragon_kraken_ghost', 'dragon_kraken_ember', 'dragon_owl_copper', 'dragon_owl_silver', 'dragon_owl_verdigris', 'dragon_owl_obsidian', 'dragon_snake_lapis', 'dragon_snake_sunstone', 'dragon_snake_marble', 'dragon_snake_garnet');
