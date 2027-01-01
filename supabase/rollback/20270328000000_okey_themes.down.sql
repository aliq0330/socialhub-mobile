-- Rollback of 20270328000000_okey_themes.sql: the three themes leave the store. The items stay, because inventories and ledgers point to them
-- and nobody loses what they bought.
update public.game_store_products set is_active = false where item_id in ('okey_cloth_turquoise', 'okey_cloth_midnight', 'okey_cloth_emerald');
