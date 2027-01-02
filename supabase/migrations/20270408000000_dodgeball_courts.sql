-- Yakan Top (game id `dodgeball`): four courts (sports hall, beach, rooftop, ice rink) as the room setting `map`, balls with a trick as the setting `special`, and new goods in its store:
-- four balls, four lights of a catch and four colours of the shirt number (docs/DODGEBALL.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Courts and special
-- balls are free for everybody; a good is a look and changes no result. The rows follow games/dodgeball/definition.ts and games/shop/catalog.ts (their tests keep them equal). Safe to run twice.
-- Rollback: supabase/rollback/20270408000000_dodgeball_courts.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "gym", "beach", "roof", "ice"], "default": "surprise"},
                  {"key": "size", "kind": "choice", "options": [2, 3, 4], "default": 4},
                  {"key": "sides", "kind": "choice", "options": ["versus", "together"], "default": "versus"},
                  {"key": "wins", "kind": "choice", "options": [1, 2, 3], "default": 2},
                  {"key": "seconds", "kind": "choice", "options": [60, 90, 120], "default": 90},
                  {"key": "balls", "kind": "choice", "options": [3, 5, 6], "default": 5},
                  {"key": "catch", "kind": "choice", "options": ["easy", "normal", "hard"], "default": "normal"},
                  {"key": "rescue", "kind": "choice", "options": ["off", "on"], "default": "off"},
                  {"key": "special", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'dodgeball';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('dodgeball_glove', 'dodgeball', 'glove', null, 200),
  ('dodgeball_number', 'dodgeball', 'number', null, 201)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('dodgeball_ball_melon', 'dodgeball', 'dodgeball_ball', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"melon"}', 230),
  ('dodgeball_ball_bee', 'dodgeball', 'dodgeball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"bee"}', 231),
  ('dodgeball_ball_frost', 'dodgeball', 'dodgeball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"frost"}', 232),
  ('dodgeball_ball_planet', 'dodgeball', 'dodgeball_ball', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"planet"}', 233),
  ('dodgeball_glove_mint', 'dodgeball', 'dodgeball_glove', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 234),
  ('dodgeball_glove_rose', 'dodgeball', 'dodgeball_glove', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 235),
  ('dodgeball_glove_violet', 'dodgeball', 'dodgeball_glove', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 236),
  ('dodgeball_glove_sun', 'dodgeball', 'dodgeball_glove', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"sun"}', 237),
  ('dodgeball_number_ice', 'dodgeball', 'dodgeball_number', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 238),
  ('dodgeball_number_lime', 'dodgeball', 'dodgeball_number', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 239),
  ('dodgeball_number_flame', 'dodgeball', 'dodgeball_number', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"flame"}', 240),
  ('dodgeball_number_gold', 'dodgeball', 'dodgeball_number', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 241)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('dodgeball_ball_melon', 'coin', null, null, 100, 1, null),
  ('dodgeball_ball_bee', 'coin', null, null, 240, 1, null),
  ('dodgeball_ball_frost', 'coin', null, null, 520, 3, null),
  ('dodgeball_ball_planet', 'coin', null, null, 1200, 6, null),
  ('dodgeball_glove_mint', 'coin', null, null, 100, 1, null),
  ('dodgeball_glove_rose', 'coin', null, null, 240, 1, null),
  ('dodgeball_glove_violet', 'coin', null, null, 520, 3, null),
  ('dodgeball_glove_sun', 'coin', null, null, 1200, 6, null),
  ('dodgeball_number_ice', 'coin', null, null, 100, 1, null),
  ('dodgeball_number_lime', 'coin', null, null, 240, 1, null),
  ('dodgeball_number_flame', 'coin', null, null, 520, 3, null),
  ('dodgeball_number_gold', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('dodgeball_ball_melon', false, 230),
  ('dodgeball_ball_bee', false, 231),
  ('dodgeball_ball_frost', false, 232),
  ('dodgeball_ball_planet', true, 233),
  ('dodgeball_glove_mint', false, 234),
  ('dodgeball_glove_rose', false, 235),
  ('dodgeball_glove_violet', false, 236),
  ('dodgeball_glove_sun', true, 237),
  ('dodgeball_number_ice', false, 238),
  ('dodgeball_number_lime', false, 239),
  ('dodgeball_number_flame', false, 240),
  ('dodgeball_number_gold', true, 241)
on conflict (item_id) do update set is_active = true;
