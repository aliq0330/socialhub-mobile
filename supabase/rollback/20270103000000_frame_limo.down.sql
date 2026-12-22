-- Rollback of 20270103000000_frame_limo.sql. A frame somebody already bought stays in their ledger; it is only no longer offered or worn.
update public.game_store_products set is_active = false where item_id = 'global_frame_limo';
delete from public.game_equipped_items where item_id = 'global_frame_limo';
update public.game_items set is_active = false where id = 'global_frame_limo';
