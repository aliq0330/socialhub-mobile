-- Hangisi Sahte? (game id `hideseek`): three places to play in (old school, night museum, toy shop) as the room setting `map`, and three new shelves in its store: torch lights,
-- radar colours and catch stamps (docs/HIDE-SEEK.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Places and tricks are free for everybody; a good is
-- a look and changes no result. The rows follow games/hideseek/definition.ts and games/shop/catalog.ts (their tests keep them equal). Safe to run twice.
-- Rollback: supabase/rollback/20270406010000_hideseek_places.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "school", "museum", "toyshop"], "default": "surprise"},
                  {"key": "minutes", "kind": "choice", "options": [2, 3, 4, 5], "default": 3},
                  {"key": "halves", "kind": "choice", "options": [1, 2], "default": 1},
                  {"key": "hide", "kind": "choice", "options": [15, 25, 40], "default": 25},
                  {"key": "things", "kind": "choice", "options": ["few", "normal", "many"], "default": "normal"},
                  {"key": "radar", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'hideseek';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('hideseek_lamp', 'hideseek', 'lamp', null, 182),
  ('hideseek_radar', 'hideseek', 'radar', null, 183),
  ('hideseek_stamp', 'hideseek', 'stamp', null, 184)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('hideseek_lamp_mint', 'hideseek', 'hideseek_lamp', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 198),
  ('hideseek_lamp_rose', 'hideseek', 'hideseek_lamp', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"rose"}', 199),
  ('hideseek_lamp_violet', 'hideseek', 'hideseek_lamp', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 200),
  ('hideseek_lamp_gold', 'hideseek', 'hideseek_lamp', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 201),
  ('hideseek_radar_aqua', 'hideseek', 'hideseek_radar', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"aqua"}', 202),
  ('hideseek_radar_lime', 'hideseek', 'hideseek_radar', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"lime"}', 203),
  ('hideseek_radar_violet', 'hideseek', 'hideseek_radar', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"violet"}', 204),
  ('hideseek_radar_gold', 'hideseek', 'hideseek_radar', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 205),
  ('hideseek_stamp_star', 'hideseek', 'hideseek_stamp', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"star"}', 206),
  ('hideseek_stamp_heart', 'hideseek', 'hideseek_stamp', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"heart"}', 207),
  ('hideseek_stamp_bolt', 'hideseek', 'hideseek_stamp', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"bolt"}', 208),
  ('hideseek_stamp_crown', 'hideseek', 'hideseek_stamp', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"crown"}', 209)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('hideseek_lamp_mint', 'coin', null, null, 100, 1, null),
  ('hideseek_lamp_rose', 'coin', null, null, 240, 1, null),
  ('hideseek_lamp_violet', 'coin', null, null, 520, 3, null),
  ('hideseek_lamp_gold', 'coin', null, null, 1200, 6, null),
  ('hideseek_radar_aqua', 'coin', null, null, 100, 1, null),
  ('hideseek_radar_lime', 'coin', null, null, 240, 1, null),
  ('hideseek_radar_violet', 'coin', null, null, 520, 3, null),
  ('hideseek_radar_gold', 'coin', null, null, 1200, 6, null),
  ('hideseek_stamp_star', 'coin', null, null, 100, 1, null),
  ('hideseek_stamp_heart', 'coin', null, null, 240, 1, null),
  ('hideseek_stamp_bolt', 'coin', null, null, 520, 3, null),
  ('hideseek_stamp_crown', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('hideseek_lamp_mint', false, 198),
  ('hideseek_lamp_rose', false, 199),
  ('hideseek_lamp_violet', false, 200),
  ('hideseek_lamp_gold', true, 201),
  ('hideseek_radar_aqua', false, 202),
  ('hideseek_radar_lime', false, 203),
  ('hideseek_radar_violet', false, 204),
  ('hideseek_radar_gold', true, 205),
  ('hideseek_stamp_star', false, 206),
  ('hideseek_stamp_heart', false, 207),
  ('hideseek_stamp_bolt', false, 208),
  ('hideseek_stamp_crown', true, 209)
on conflict (item_id) do update set is_active = true;
