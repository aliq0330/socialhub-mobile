-- Okey: three new table themes for its store (docs/OKEY-TABLE.md, docs/GAME-STORE.md). The purple table of Catpa is everybody's and is no good.
-- Data only: no table, no function and no grant changes. A theme is a look and changes no result of a game. What was bought before stays with its
-- owner. The rows follow src/features/games/shop/catalog.ts (its test keeps the two equal). Safe to run twice.
-- Rollback: supabase/rollback/20270328000000_okey_themes.down.sql.

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('okey_cloth_turquoise', 'okey', 'okey_cloth', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"turquoise"}', 137),
  ('okey_cloth_midnight', 'okey', 'okey_cloth', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"midnight"}', 138),
  ('okey_cloth_emerald', 'okey', 'okey_cloth', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"emerald"}', 139)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('okey_cloth_turquoise', 'coin', null, null, 240, 1, null),
  ('okey_cloth_midnight', 'coin', null, null, 520, 1, null),
  ('okey_cloth_emerald', 'coin', null, null, 520, 1, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('okey_cloth_turquoise', false, 137),
  ('okey_cloth_midnight', false, 138),
  ('okey_cloth_emerald', true, 139)
on conflict (item_id) do update set is_active = true;
