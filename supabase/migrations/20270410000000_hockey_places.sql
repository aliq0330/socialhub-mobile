-- Hava Hokeyi (game id `hockey`): four places (neon hall, frozen lake, orbit, sea floor) as the room setting `map`, and new goods in its store:
-- four pucks, four trails, four goal lights and three mallet shapes (docs/HOCKEY.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Places and the four
-- mallets one plays with are free for everybody; a good is a look and changes no result. The rows follow games/hockey/definition.ts and games/shop/catalog.ts (their tests keep them
-- equal). Safe to run twice.
-- Rollback: supabase/rollback/20270410000000_hockey_places.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "arcade", "lake", "orbit", "deep"], "default": "surprise"},
                  {"key": "goals", "kind": "choice", "options": [5, 7, 10], "default": 7},
                  {"key": "length", "kind": "choice", "options": [90, 150, 240], "default": 150},
                  {"key": "speed", "kind": "choice", "options": ["calm", "normal", "fast"], "default": "normal"},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"}]}'::jsonb
 where id = 'hockey';

-- the game in a chat knows the new settings too
update public.chat_game_kinds set settings = settings || '{"map": "surprise"}'::jsonb where game_id = 'hockey';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('hockey_puck', 'hockey', 'puck', null, 203),
  ('hockey_tail', 'hockey', 'tail', null, 204),
  ('hockey_flash', 'hockey', 'flash', null, 205)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('hockey_puck_record', 'hockey', 'hockey_puck', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"record"}', 250),
  ('hockey_puck_donut', 'hockey', 'hockey_puck', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"donut"}', 251),
  ('hockey_puck_coin', 'hockey', 'hockey_puck', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"coin"}', 252),
  ('hockey_puck_melon', 'hockey', 'hockey_puck', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"melon"}', 253),
  ('hockey_tail_mint', 'hockey', 'hockey_tail', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"mint"}', 254),
  ('hockey_tail_fire', 'hockey', 'hockey_tail', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"fire"}', 255),
  ('hockey_tail_rainbow', 'hockey', 'hockey_tail', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"rainbow"}', 256),
  ('hockey_tail_stars', 'hockey', 'hockey_tail', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"stars"}', 257),
  ('hockey_flash_ice', 'hockey', 'hockey_flash', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 258),
  ('hockey_flash_sun', 'hockey', 'hockey_flash', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sun"}', 259),
  ('hockey_flash_disco', 'hockey', 'hockey_flash', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"disco"}', 260),
  ('hockey_flash_aurora', 'hockey', 'hockey_flash', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"aurora"}', 261),
  ('hockey_mallet_gear', 'hockey', 'hockey_mallet', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"gear"}', 262),
  ('hockey_mallet_ufo', 'hockey', 'hockey_mallet', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"ufo"}', 263),
  ('hockey_mallet_crystal', 'hockey', 'hockey_mallet', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"crystal"}', 264)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('hockey_puck_record', 'coin', null, null, 100, 1, null),
  ('hockey_puck_donut', 'coin', null, null, 240, 1, null),
  ('hockey_puck_coin', 'coin', null, null, 520, 3, null),
  ('hockey_puck_melon', 'coin', null, null, 1200, 6, null),
  ('hockey_tail_mint', 'coin', null, null, 100, 1, null),
  ('hockey_tail_fire', 'coin', null, null, 240, 1, null),
  ('hockey_tail_rainbow', 'coin', null, null, 520, 3, null),
  ('hockey_tail_stars', 'coin', null, null, 1200, 6, null),
  ('hockey_flash_ice', 'coin', null, null, 100, 1, null),
  ('hockey_flash_sun', 'coin', null, null, 240, 1, null),
  ('hockey_flash_disco', 'coin', null, null, 520, 3, null),
  ('hockey_flash_aurora', 'coin', null, null, 1200, 6, null),
  ('hockey_mallet_gear', 'coin', null, null, 240, 1, null),
  ('hockey_mallet_ufo', 'coin', null, null, 520, 3, null),
  ('hockey_mallet_crystal', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('hockey_puck_record', false, 250),
  ('hockey_puck_donut', false, 251),
  ('hockey_puck_coin', false, 252),
  ('hockey_puck_melon', true, 253),
  ('hockey_tail_mint', false, 254),
  ('hockey_tail_fire', false, 255),
  ('hockey_tail_rainbow', false, 256),
  ('hockey_tail_stars', true, 257),
  ('hockey_flash_ice', false, 258),
  ('hockey_flash_sun', false, 259),
  ('hockey_flash_disco', false, 260),
  ('hockey_flash_aurora', true, 261),
  ('hockey_mallet_gear', false, 262),
  ('hockey_mallet_ufo', false, 263),
  ('hockey_mallet_crystal', true, 264)
on conflict (item_id) do update set is_active = true;
