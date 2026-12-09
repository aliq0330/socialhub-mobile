-- Reverts 20260301000000_phase3_avatar_social.sql. DESTRUCTIVE: drops avatars, saved looks,
-- favourites, friendships, blocks and presence. Remove Storage objects through the Storage API
-- or dashboard before dropping the buckets. Phase 2 tables are left untouched.

drop function if exists public.friend_count(uuid);
drop function if exists public.get_relationship(uuid);
drop function if exists public.search_users(text, integer);
drop function if exists public.list_blocked_users();
drop function if exists public.list_friend_requests(text);
drop function if exists public.list_friends();
drop function if exists public.touch_presence();
drop function if exists public.unblock_user(uuid);
drop function if exists public.block_user(uuid);
drop function if exists public.remove_friend(uuid);
drop function if exists public.cancel_friend_request(uuid);
drop function if exists public.respond_friend_request(uuid, boolean);
drop function if exists public.send_friend_request(uuid);

drop policy if exists avatar_thumbnails_select_own on storage.objects;
drop policy if exists avatar_thumbnails_insert_own on storage.objects;
drop policy if exists avatar_thumbnails_update_own on storage.objects;
drop policy if exists "avatar-thumbnails_select_own" on storage.objects;
drop policy if exists "avatar-thumbnails_insert_own" on storage.objects;
drop policy if exists "avatar-thumbnails_update_own" on storage.objects;
drop policy if exists "avatar-thumbnails_delete_own" on storage.objects;

drop table if exists public.avatar_assets;
drop table if exists public.user_favorites;
drop table if exists public.avatar_saved_looks;
drop table if exists public.avatars;
drop table if exists public.user_presence;
drop table if exists public.friendships;

drop function if exists public.limit_favorites();
drop function if exists public.limit_saved_looks();

-- Back to the Phase 2 rule: yourself, or a profile its owner made public.
-- (can_view_profile is referenced by the profiles policy, so it is replaced, not dropped.)
create or replace function public.can_view_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target = (select auth.uid())
      or exists (
        select 1 from public.user_privacy_settings s
        where s.user_id = target and s.profile_visibility = 'public'
      );
$$;

drop function if exists public.can_see_presence(uuid);
drop function if exists public.are_friends(uuid, uuid);
drop function if exists public.is_blocked_between(uuid, uuid);
drop table if exists public.user_blocks;
