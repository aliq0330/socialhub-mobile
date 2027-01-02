-- Gemideki Hain (game id `starship`): three places to play in (spaceship, polar station, submarine) as the room setting `map`, and four new shelves in its store:
-- trails of the pod, holograms, vote stamps and the hologram of the table (docs/STARSHIP.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Places, abilities
-- and tricks are free for everybody; a good is a look and changes no result. The rows follow games/starship/definition.ts and games/shop/catalog.ts (their tests keep them equal). Safe to run twice.
-- Rollback: supabase/rollback/20270407000000_starship_places.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "ship", "polar", "submarine"], "default": "surprise"},
                  {"key": "company", "kind": "choice", "options": [5, 6, 7, 8], "default": 7},
                  {"key": "traitors", "kind": "choice", "options": [1, 2], "default": 1},
                  {"key": "jobs", "kind": "choice", "options": [4, 6, 8], "default": 6},
                  {"key": "minutes", "kind": "choice", "options": [6, 8, 12], "default": 8},
                  {"key": "cold", "kind": "choice", "options": ["fast", "normal", "slow"], "default": "normal"},
                  {"key": "sight", "kind": "choice", "options": ["near", "normal", "far"], "default": "normal"},
                  {"key": "talk", "kind": "choice", "options": [15, 25, 45, 75], "default": 25},
                  {"key": "reveal", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'starship';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('starship_trail', 'starship', 'trail', null, 190),
  ('starship_holo', 'starship', 'holo', null, 191),
  ('starship_stamp', 'starship', 'stamp', null, 192),
  ('starship_table', 'starship', 'table', null, 193)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('starship_trail_ice', 'starship', 'starship_trail', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 210),
  ('starship_trail_toxic', 'starship', 'starship_trail', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"toxic"}', 211),
  ('starship_trail_candy', 'starship', 'starship_trail', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 212),
  ('starship_trail_gold', 'starship', 'starship_trail', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 213),
  ('starship_holo_mint', 'starship', 'starship_holo', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 214),
  ('starship_holo_rose', 'starship', 'starship_holo', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 215),
  ('starship_holo_violet', 'starship', 'starship_holo', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 216),
  ('starship_holo_gold', 'starship', 'starship_holo', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 217),
  ('starship_stamp_hand', 'starship', 'starship_stamp', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"hand"}', 218),
  ('starship_stamp_bolt', 'starship', 'starship_stamp', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"bolt"}', 219),
  ('starship_stamp_skull', 'starship', 'starship_stamp', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"skull"}', 220),
  ('starship_stamp_crown', 'starship', 'starship_stamp', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"crown"}', 221),
  ('starship_table_radar', 'starship', 'starship_table', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"radar"}', 222),
  ('starship_table_flower', 'starship', 'starship_table', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"flower"}', 223),
  ('starship_table_galaxy', 'starship', 'starship_table', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"galaxy"}', 224),
  ('starship_table_sun', 'starship', 'starship_table', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"sun"}', 225)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('starship_trail_ice', 'coin', null, null, 100, 1, null),
  ('starship_trail_toxic', 'coin', null, null, 240, 1, null),
  ('starship_trail_candy', 'coin', null, null, 520, 3, null),
  ('starship_trail_gold', 'coin', null, null, 1200, 6, null),
  ('starship_holo_mint', 'coin', null, null, 100, 1, null),
  ('starship_holo_rose', 'coin', null, null, 240, 1, null),
  ('starship_holo_violet', 'coin', null, null, 520, 3, null),
  ('starship_holo_gold', 'coin', null, null, 1200, 6, null),
  ('starship_stamp_hand', 'coin', null, null, 100, 1, null),
  ('starship_stamp_bolt', 'coin', null, null, 240, 1, null),
  ('starship_stamp_skull', 'coin', null, null, 520, 3, null),
  ('starship_stamp_crown', 'coin', null, null, 1200, 6, null),
  ('starship_table_radar', 'coin', null, null, 100, 1, null),
  ('starship_table_flower', 'coin', null, null, 240, 1, null),
  ('starship_table_galaxy', 'coin', null, null, 520, 3, null),
  ('starship_table_sun', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('starship_trail_ice', false, 210),
  ('starship_trail_toxic', false, 211),
  ('starship_trail_candy', false, 212),
  ('starship_trail_gold', true, 213),
  ('starship_holo_mint', false, 214),
  ('starship_holo_rose', false, 215),
  ('starship_holo_violet', false, 216),
  ('starship_holo_gold', true, 217),
  ('starship_stamp_hand', false, 218),
  ('starship_stamp_bolt', false, 219),
  ('starship_stamp_skull', false, 220),
  ('starship_stamp_crown', true, 221),
  ('starship_table_radar', false, 222),
  ('starship_table_flower', false, 223),
  ('starship_table_galaxy', false, 224),
  ('starship_table_sun', true, 225)
on conflict (item_id) do update set is_active = true;
