-- The mascot's profile frame (the owner's price: 300 coins, no level needed; docs/PHASE-8-ECONOMY.md). Only adds rows. Safe to run twice.
-- Rollback: supabase/rollback/20270103000000_frame_limo.down.sql.
insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('global_frame_limo', 'global', 'global_frame', 'rare', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#C6F02B"}', 11)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, price_coins, min_level) values ('global_frame_limo', 'coin', 300, 1)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values ('global_frame_limo', true, 11)
on conflict (item_id) do update set is_active = true;
