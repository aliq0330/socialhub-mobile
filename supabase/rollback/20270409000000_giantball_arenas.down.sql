-- Takes 20270409000000_giantball_arenas.sql back: rooms of the game choose no arena (rooms that did keep the word; the app of
-- this state does not read it), and the twelve goods leave the store.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "minutes", "kind": "choice", "options": [3, 4, 6], "default": 4},
                  {"key": "goals", "kind": "choice", "options": [3, 5, 7, 99], "default": 99},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "ball", "kind": "choice", "options": ["light", "normal", "heavy"], "default": "normal"},
                  {"key": "orbs", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'giantball';

-- the goods stay in the tables, because inventories and ledgers point to them and nobody loses what they bought
update public.game_store_products set is_active = false where item_id in ('giantball_ball_snow', 'giantball_ball_neon', 'giantball_ball_tiger', 'giantball_ball_moon', 'giantball_claw_anchor', 'giantball_claw_star', 'giantball_claw_hand', 'giantball_claw_dragon', 'giantball_glider_check', 'giantball_glider_feather', 'giantball_glider_flame', 'giantball_glider_stars');
