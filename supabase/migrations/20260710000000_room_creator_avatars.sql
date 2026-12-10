-- SocialHub: 3D avatars in the 3D rooms (Phase "everyone's avatar is 3D", step 2).
-- Adds ONE read function: the 3D creator settings (`avatars.creator_config`) of the people in a live room, so every player is
-- drawn with their own 3D avatar. Same door as `list_room_avatars` (Phase 4): only a signed-in member of the same live room may
-- call it, people who left are not listed, and a block in either direction hides that person's avatar.
--
-- Additive: no table, column, policy or data changes. An app that does not know the function never calls it; an app that calls
-- it before this migration is live gets "function not found" and draws everyone with the default 3D avatar.
-- Rollback: supabase/rollback/20260710000000_room_creator_avatars.down.sql. Verification: supabase/verification/local_room_creator_avatars.py.

create or replace function public.list_room_creator_avatars(rid uuid)
returns table (user_id uuid, creator_config jsonb, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.in_room(rid, me) then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  return query
    select a.user_id, a.creator_config, a.updated_at
      from public.avatars a
     where a.creator_config is not null
       and a.user_id in (select p.user_id from public.room_participants p where p.room_id = rid and p.left_at is null)
       and (a.user_id = me or not public.is_blocked_between(a.user_id, me));
end;
$$;

comment on function public.list_room_creator_avatars(uuid) is
  '3D avatar settings (creator_config) of the members of a live room; callable only by a member; blocks hide avatars both ways.';

revoke all on function public.list_room_creator_avatars(uuid) from public, anon;
grant execute on function public.list_room_creator_avatars(uuid) to authenticated;
