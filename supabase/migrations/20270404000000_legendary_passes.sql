-- Efsane Geçitler (game id `dragon`, until now "Ejderha Geçidi"): four passages to choose from, and the looks of the three new guardians in its store
-- (docs/DRAGON.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Passages are free for everybody; a good is a look and
-- changes no result. The rows follow games/dragon/definition.ts and games/shop/catalog.ts (their tests keep them equal). Safe to run twice.
-- Rollback: supabase/rollback/20270404000000_legendary_passes.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "dragon", "kraken", "clock", "temple"], "default": "surprise"},
                  {"key": "minutes", "kind": "choice", "options": [3, 4, 5, 6], "default": 4},
                  {"key": "rows", "kind": "choice", "options": [10, 12, 15], "default": 12},
                  {"key": "renew", "kind": "choice", "options": [20, 30, 45], "default": 30},
                  {"key": "temper", "kind": "choice", "options": ["calm", "normal", "wild"], "default": "normal"},
                  {"key": "prints", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "company", "kind": "choice", "options": [4, 5, 6, 7, 8], "default": 8},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'dragon';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('dragon_kraken', 'dragon', 'kraken', null, 165),
  ('dragon_owl', 'dragon', 'owl', null, 166),
  ('dragon_snake', 'dragon', 'snake', null, 167)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('dragon_kraken_moss', 'dragon', 'dragon_kraken', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"moss"}', 170),
  ('dragon_kraken_abyss', 'dragon', 'dragon_kraken', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"abyss"}', 171),
  ('dragon_kraken_ghost', 'dragon', 'dragon_kraken', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"ghost"}', 172),
  ('dragon_kraken_ember', 'dragon', 'dragon_kraken', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"ember"}', 173),
  ('dragon_owl_copper', 'dragon', 'dragon_owl', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"copper"}', 174),
  ('dragon_owl_silver', 'dragon', 'dragon_owl', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"silver"}', 175),
  ('dragon_owl_verdigris', 'dragon', 'dragon_owl', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"verdigris"}', 176),
  ('dragon_owl_obsidian', 'dragon', 'dragon_owl', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"obsidian"}', 177),
  ('dragon_snake_lapis', 'dragon', 'dragon_snake', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"lapis"}', 178),
  ('dragon_snake_sunstone', 'dragon', 'dragon_snake', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"sunstone"}', 179),
  ('dragon_snake_marble', 'dragon', 'dragon_snake', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"marble"}', 180),
  ('dragon_snake_garnet', 'dragon', 'dragon_snake', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"garnet"}', 181)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('dragon_kraken_moss', 'coin', null, null, 100, 1, null),
  ('dragon_kraken_abyss', 'coin', null, null, 240, 1, null),
  ('dragon_kraken_ghost', 'coin', null, null, 520, 3, null),
  ('dragon_kraken_ember', 'coin', null, null, 1200, 6, null),
  ('dragon_owl_copper', 'coin', null, null, 100, 1, null),
  ('dragon_owl_silver', 'coin', null, null, 240, 1, null),
  ('dragon_owl_verdigris', 'coin', null, null, 520, 3, null),
  ('dragon_owl_obsidian', 'coin', null, null, 1200, 6, null),
  ('dragon_snake_lapis', 'coin', null, null, 100, 1, null),
  ('dragon_snake_sunstone', 'coin', null, null, 240, 1, null),
  ('dragon_snake_marble', 'coin', null, null, 520, 3, null),
  ('dragon_snake_garnet', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('dragon_kraken_moss', false, 170),
  ('dragon_kraken_abyss', false, 171),
  ('dragon_kraken_ghost', false, 172),
  ('dragon_kraken_ember', true, 173),
  ('dragon_owl_copper', false, 174),
  ('dragon_owl_silver', false, 175),
  ('dragon_owl_verdigris', false, 176),
  ('dragon_owl_obsidian', true, 177),
  ('dragon_snake_lapis', false, 178),
  ('dragon_snake_sunstone', false, 179),
  ('dragon_snake_marble', false, 180),
  ('dragon_snake_garnet', true, 181)
on conflict (item_id) do update set is_active = true;
