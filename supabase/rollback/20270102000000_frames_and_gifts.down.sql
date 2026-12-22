-- Rollback of 20270102000000_frames_and_gifts.sql. Frames and gifts people already bought or sent stay in the ledgers; they only stop
-- being offered (an inactive item can be neither bought nor put on).
drop function if exists public.people_frames(uuid[]);
update public.gift_catalog set is_active = false where id in ('gift_cake', 'gift_rocket');
update public.game_store_products set is_active = false where item_id in ('global_frame_flower', 'global_frame_ice', 'global_frame_flame');
delete from public.game_equipped_items where item_id in ('global_frame_flower', 'global_frame_ice', 'global_frame_flame');
update public.game_items set is_active = false where id in ('global_frame_flower', 'global_frame_ice', 'global_frame_flame');
