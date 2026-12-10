-- Rollback of 20260710000000_room_creator_avatars.sql: removes the read function only (no data is touched).
-- Apps that call it then draw everyone with the default 3D avatar (they treat "function not found" as "no avatar").
drop function if exists public.list_room_creator_avatars(uuid);
