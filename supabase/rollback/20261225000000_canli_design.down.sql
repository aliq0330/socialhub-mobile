-- Rollback of 20261225000000_canli_design.sql. Removes only what that migration added; followed hashtags and post venues are lost.
drop trigger if exists friendships_notify on public.friendships;
drop trigger if exists room_invites_notify on public.room_invites;
drop trigger if exists reward_profiles_level_notify on public.reward_profiles;
drop trigger if exists post_hashtags_notify on public.post_hashtags;
drop function if exists public.live_venue_summary();
drop function if exists public.tag_stats(text);
drop function if exists public._notify_friendship();
drop function if exists public._notify_room_invite();
drop function if exists public._notify_level_up();
drop function if exists public._notify_tag_followers();
drop function if exists public._shown_name(uuid);
drop table if exists public.tag_follows;
drop function if exists public.set_post_venue(uuid, text);

-- `_post_json` as 20261224000000_post_staff_flag.sql had it.
create or replace function public._post_json(pid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'author', public._person_json(p.author_id),
    'body', p.body,
    'visibility', p.visibility,
    'community', case when p.community_id is not null then
        (select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug) from public.communities c where c.id = p.community_id) end,
    'media', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'bucket', m.bucket, 'path', m.path, 'mime', m.mime,
                                                           'width', m.width, 'height', m.height, 'duration_ms', m.duration_ms) order by m.position)
                         from public.post_media m where m.post_id = p.id), '[]'::jsonb),
    'like_count', p.like_count,
    'comment_count', p.comment_count,
    'liked_by_me', exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = uid),
    'created_at', p.created_at,
    'edited_at', p.edited_at,
    'mine', p.author_id = uid,
    -- Community staff may remove a post of a lower-ranked member (the same rule `delete_post` enforces).
    'can_moderate', coalesce(p.author_id is distinct from uid and p.deleted_at is null and p.community_id is not null
                             and public._cm_can(p.community_id, uid, 'moderate_messages')
                             and public._cm_rank(p.community_id, uid) > public._cm_rank(p.community_id, p.author_id), false))
  from public.posts p where p.id = pid;
$$;

alter table public.posts drop constraint if exists posts_venue_id_ck;
alter table public.posts drop column if exists venue_id;
