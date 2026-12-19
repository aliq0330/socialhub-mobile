-- Rollback of 20261224000000_post_staff_flag.sql: restores the two JSON builders of 20261223000000_social_posts.sql (no `can_moderate`).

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
    'mine', p.author_id = uid)
  from public.posts p where p.id = pid;
$$;

create or replace function public._comment_json(cid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'post_id', c.post_id,
    'parent_id', c.parent_id,
    'author', public._person_json(c.author_id),
    'reply_to', public._person_json(c.reply_to_user_id),
    'body', case when c.deleted_at is null then c.body else '' end,
    'deleted', c.deleted_at is not null,
    'like_count', c.like_count,
    'reply_count', c.reply_count,
    'liked_by_me', exists (select 1 from public.comment_likes l where l.comment_id = c.id and l.user_id = uid),
    'created_at', c.created_at,
    'edited_at', c.edited_at,
    'mine', coalesce(c.author_id = uid, false))
  from public.post_comments c where c.id = cid;
$$;
