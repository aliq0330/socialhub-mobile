-- SocialHub social posts: posts, photos/video, comments with replies, likes, hashtags, trends, reports.
--
-- Apply AFTER 20261222000000_okey_multiplier_up_to_8.sql. Idempotent. To undo: supabase/rollback/20261223000000_social_posts.down.sql
--
-- Design (the same rules as chat, RULES.md I, and trust & safety, RULES.md N):
--   * Clients never read or write the tables. Every read and write is a SECURITY DEFINER function with `set search_path = ''`,
--     `auth.uid()`, validation and stable error codes (`not_signed_in`, `not_found`, `forbidden`, `invalid_input`, `empty_post`, ...).
--     The tables have RLS on and no policy and no grant: a direct REST call sees nothing.
--   * A post is visible to its author, and otherwise only when nobody blocked the other, and: `public` = any signed-in person,
--     `friends` = accepted friends of the author, `community` = active members of the community (anyone for a public community).
--   * Ids of posts and comments are made by the client (idempotency): sending the same id again returns the stored row.
--   * Files live in two PRIVATE buckets (`post-images`, `post-videos`) under `<post id>/<uploader id>/<uuid>.<ext>`, are shown through
--     signed URLs, and `create_post` re-checks path, type, size and that the object exists. One video, or up to four photos.
--   * Counters (likes, comments, replies) change inside the same functions under a row lock, so concurrent taps cannot drift.
--   * Restrictions (Phase 9) are enforced by `_enforce_restriction` triggers on every table a person writes to, with rate limits in
--     `chat_limits`. Reports use the one report queue: new target kinds `post` and `comment`; staff remove content with
--     `admin_remove_post` / `admin_remove_comment`, which write `moderation_actions` and `admin_audit_log`.
--   * An account deletion tombstones the person's posts/comments and takes their likes back (counters stay right) and the file list of
--     `account_delete_begin` now includes the two post buckets.

-- ---------------------------------------------------------------------------
-- Limits (data, not code)
-- ---------------------------------------------------------------------------
insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('post_create',    20, 3600, 'posts per user per hour'),
  ('comment_create', 60, 3600, 'comments and replies per user per hour'),
  ('post_like',     120,   60, 'like and unlike changes per user per minute (posts and comments together)'),
  ('post_photos_max', 4,    0, 'photos in one post'),
  ('post_comment_max_chars', 1000, 0, 'characters in one comment'),
  ('post_body_max_chars', 2000, 0, 'characters in one post')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.posts (
  id             uuid primary key,
  author_id      uuid not null references auth.users (id) on delete cascade,
  body           text not null default '' check (char_length(body) <= 2000),
  visibility     text not null check (visibility in ('public', 'friends', 'community')),
  community_id   uuid references public.communities (id) on delete cascade,
  like_count     integer not null default 0 check (like_count >= 0),
  comment_count  integer not null default 0 check (comment_count >= 0),
  created_at     timestamptz not null default now(),
  edited_at      timestamptz,
  deleted_at     timestamptz,
  removed_by     uuid references auth.users (id) on delete set null,
  removal_reason text check (removal_reason is null or char_length(removal_reason) <= 500),
  constraint posts_community_ck check ((visibility = 'community') = (community_id is not null))
);
comment on table public.posts is 'Posts. Read and written only through the post functions (RLS on, no policies, no grants). A deleted post keeps its row with an empty body.';
create index if not exists posts_author_idx    on public.posts (author_id, created_at desc, id desc) where deleted_at is null;
create index if not exists posts_public_idx    on public.posts (created_at desc, id desc) where deleted_at is null and visibility = 'public';
create index if not exists posts_recent_idx    on public.posts (created_at desc, id desc) where deleted_at is null;
create index if not exists posts_community_idx on public.posts (community_id, created_at desc, id desc) where deleted_at is null and community_id is not null;

create table if not exists public.post_media (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  position    smallint not null check (position between 0 and 3),
  kind        text not null check (kind in ('image', 'video')),
  bucket      text not null check (bucket in ('post-images', 'post-videos')),
  path        text not null check (char_length(path) between 10 and 300),
  mime        text not null check (char_length(mime) <= 100),
  size_bytes  bigint not null check (size_bytes > 0),
  width       integer check (width is null or width between 1 and 20000),
  height      integer check (height is null or height between 1 and 20000),
  duration_ms integer check (duration_ms is null or duration_ms between 0 and 3600000),
  unique (post_id, position),
  unique (bucket, path)
);

create table if not exists public.post_likes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_likes_user_idx on public.post_likes (user_id, created_at desc);

-- A comment's author is set to null when the account is deleted (the row stays as an empty tombstone so replies keep their place).
create table if not exists public.post_comments (
  id               uuid primary key,
  post_id          uuid not null references public.posts (id) on delete cascade,
  parent_id        uuid references public.post_comments (id) on delete cascade,
  author_id        uuid references auth.users (id) on delete set null,
  reply_to_user_id uuid references auth.users (id) on delete set null,
  body             text not null default '' check (char_length(body) <= 1000),
  like_count       integer not null default 0 check (like_count >= 0),
  reply_count      integer not null default 0 check (reply_count >= 0),
  created_at       timestamptz not null default now(),
  edited_at        timestamptz,
  deleted_at       timestamptz,
  removed_by       uuid references auth.users (id) on delete set null
);
create index if not exists post_comments_root_idx  on public.post_comments (post_id, created_at, id) where parent_id is null;
create index if not exists post_comments_reply_idx on public.post_comments (parent_id, created_at, id) where parent_id is not null;
create index if not exists post_comments_author_idx on public.post_comments (author_id) where author_id is not null;

create table if not exists public.comment_likes (
  comment_id uuid not null references public.post_comments (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_likes_user_idx on public.comment_likes (user_id);

create table if not exists public.post_hashtags (
  post_id    uuid not null references public.posts (id) on delete cascade,
  tag        text not null check (tag ~ '^[a-z0-9_çğıöşü]{2,30}$'),
  created_at timestamptz not null default now(),
  primary key (post_id, tag)
);
create index if not exists post_hashtags_tag_idx on public.post_hashtags (tag, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['posts', 'post_media', 'post_likes', 'post_comments', 'comment_likes', 'post_hashtags'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Pure helpers
-- ---------------------------------------------------------------------------
-- Hashtags of a text: `#word` not preceded by a letter, digit, `_`, `/`, `&` or `#`; letters a-z, digits, `_` and the Turkish
-- letters; 2 to 30 characters (a longer word is no tag at all), not only digits; lower-cased (Turkish capitals first, so the result does not depend on the database
-- locale); at most 10, in order of appearance. `src/features/social/domain/text.ts` mirrors this and a test compares them.
create or replace function public._post_tags(body text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(b.t order by b.ord), '{}'::text[]) from (
    select a.t, min(a.ord) as ord from (
      select lower(translate(r.m[2], 'ÇĞİÖŞÜ', 'çğiöşü')) as t, r.o as ord
        from regexp_matches(coalesce(body, ''), '(^|[^A-Za-z0-9_ÇĞİıÖŞÜçğöşü/&#])#([A-Za-z0-9_ÇĞİıÖŞÜçğöşü]{2,30})(?![A-Za-z0-9_ÇĞİıÖŞÜçğöşü])', 'g') with ordinality as r(m, o)
    ) a
    where a.t !~ '^[0-9_]+$'
    group by a.t order by min(a.ord) limit 10
  ) b;
$$;

-- `@username` mentions (3 to 20 letters, digits, `_`), lower-cased, at most 5, in order of appearance.
create or replace function public._post_mentions(body text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(b.u order by b.ord), '{}'::text[]) from (
    select a.u, min(a.ord) as ord from (
      select lower(r.m[2]) as u, r.o as ord
        from regexp_matches(coalesce(body, ''), '(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])', 'g') with ordinality as r(m, o)
    ) a group by a.u order by min(a.ord) limit 5
  ) b;
$$;

-- ---------------------------------------------------------------------------
-- Visibility and JSON
-- ---------------------------------------------------------------------------
create or replace function public._post_visible(p public.posts, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and p.deleted_at is null and (
    p.author_id = uid
    or (not public.is_blocked_between(p.author_id, uid) and (
          p.visibility = 'public'
          or (p.visibility = 'friends' and public.are_friends(p.author_id, uid))
          or (p.visibility = 'community' and (
                public._cm_role(p.community_id, uid) is not null
                or exists (select 1 from public.communities c where c.id = p.community_id and c.visibility = 'public' and c.closed_at is null)))))
  );
$$;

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

-- Evidence copies for reports (kept even when the post is deleted afterwards).
create or replace function public._post_snapshot(pid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('post_id', p.id, 'author_id', p.author_id, 'body', left(p.body, 1500), 'visibility', p.visibility,
           'community_id', p.community_id, 'created_at', p.created_at,
           'media', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'bucket', m.bucket, 'path', m.path) order by m.position)
                                from public.post_media m where m.post_id = p.id), '[]'::jsonb))
  from public.posts p where p.id = pid;
$$;

create or replace function public._comment_snapshot(cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('comment_id', c.id, 'post_id', c.post_id, 'parent_id', c.parent_id, 'author_id', c.author_id,
           'body', left(c.body, 1000), 'created_at', c.created_at)
  from public.post_comments c where c.id = cid;
$$;

-- Notification for post activity. Nothing for yourself, for a block either way, or for someone who muted the actor.
create or replace function public._post_notify(recipient uuid, actor uuid, typ text, pid uuid, cid uuid, dedupe text) returns void
language plpgsql security definer set search_path = '' as $$
declare nm text;
begin
  if recipient is null or actor is null or recipient = actor then return; end if;
  if public.is_blocked_between(recipient, actor) then return; end if;
  if exists (select 1 from public.user_mutes u where u.muter_id = recipient and u.muted_id = actor) then return; end if;
  select coalesce(p.display_name, p.username) into nm from public.profiles p where p.id = actor;
  perform public._notify(recipient, typ,
    jsonb_build_object('post_id', pid, 'sender_name', coalesce(nm, '')) || case when cid is null then '{}'::jsonb else jsonb_build_object('comment_id', cid) end,
    dedupe);
end;
$$;

create or replace function public._sync_post_tags(pid uuid, txt text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.post_hashtags where post_id = pid;
  insert into public.post_hashtags (post_id, tag) select pid, t from unnest(public._post_tags(txt)) as t on conflict do nothing;
end;
$$;

-- Notify the people mentioned in a text, when they may see the post.
create or replace function public._notify_mentions(txt text, actor uuid, pid uuid, cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; p public.posts;
begin
  select * into p from public.posts where id = pid;
  for r in select pr.id from public.profiles pr where pr.username = any (public._post_mentions(txt)) loop
    if r.id <> actor and public._post_visible(p, r.id) then
      perform public._post_notify(r.id, actor, 'post_mention', pid, cid, 'post_mention:' || coalesce(cid, pid)::text || ':' || r.id::text);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage: two private buckets; reading follows the post's visibility (staff may read for review); writing only into your own folder
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('post-images', 'post-images', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('post-videos', 'post-videos', false, 52428800, array['video/mp4', 'video/quicktime'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_post_media(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select pid is not null and (
    exists (select 1 from public.posts p where p.id = pid and public._post_visible(p, (select auth.uid())))
    or public._staff_role((select auth.uid())) is not null);
$$;

create or replace function public.can_upload_post_media(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select pid is not null and (select auth.uid()) is not null
     and not public.is_restricted((select auth.uid()), 'social')
     and not exists (select 1 from public.posts p where p.id = pid and p.author_id <> (select auth.uid()));
$$;

do $$
declare b text;
begin
  foreach b in array array['post-images', 'post-videos'] loop
    execute format('drop policy if exists %I on storage.objects', b || '_select');
    execute format('drop policy if exists %I on storage.objects', b || '_insert');
    execute format('drop policy if exists %I on storage.objects', b || '_delete');
    execute format('create policy %I on storage.objects for select to authenticated
       using (bucket_id = %L and public.can_read_post_media(public.try_uuid((storage.foldername(name))[1])))', b || '_select', b);
    execute format('create policy %I on storage.objects for insert to authenticated
       with check (bucket_id = %L and (storage.foldername(name))[2] = (select auth.uid())::text
                   and public.can_upload_post_media(public.try_uuid((storage.foldername(name))[1])))', b || '_insert', b);
    execute format('create policy %I on storage.objects for delete to authenticated
       using (bucket_id = %L and (storage.foldername(name))[2] = (select auth.uid())::text)', b || '_delete', b);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Writing: posts
-- ---------------------------------------------------------------------------
create or replace function public.create_post(p_id uuid, p_body text, p_visibility text, p_community_id uuid default null,
                                              p_media jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := (select auth.uid());
  txt    text := btrim(coalesce(p_body, ''));
  ex     public.posts;
  item   jsonb;
  n      integer;
  i      integer := 0;
  kind   text;
  bkt    text;
  pth    text;
  mime   text;
  sz     bigint;
  obj    boolean;
  vids   integer := 0;
  imgs   integer := 0;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_id is null or p_visibility is null or p_visibility not in ('public', 'friends', 'community') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if char_length(txt) > coalesce(public._limit('post_body_max_chars'), 2000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if p_media is null or jsonb_typeof(p_media) <> 'array' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  n := jsonb_array_length(p_media);

  -- Same id again: the stored post (a retry after a lost answer); somebody else's id is a conflict.
  select * into ex from public.posts where id = p_id;
  if found then
    if ex.author_id <> me then raise exception 'conflict' using errcode = 'P0001'; end if;
    return public._post_json(p_id, me);
  end if;

  perform public._assert_not_restricted('social');
  if (p_visibility = 'community') is distinct from (p_community_id is not null) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if p_community_id is not null and not exists (
       select 1 from public.community_members m join public.communities c on c.id = m.community_id
        where m.community_id = p_community_id and m.user_id = me and m.status = 'active' and c.closed_at is null
          and (m.muted_until is null or m.muted_until < now())) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if n > coalesce(public._limit('post_photos_max'), 4) then raise exception 'too_many_files' using errcode = 'P0001'; end if;
  if txt = '' and n = 0 then raise exception 'empty_post' using errcode = 'P0001'; end if;

  -- Every file: in the buckets of posts, inside <post id>/<me>/, really uploaded, with an allowed type.
  for item in select * from jsonb_array_elements(p_media) loop
    bkt := item ->> 'bucket'; pth := item ->> 'path';
    if bkt not in ('post-images', 'post-videos') or pth is null or pth not like p_id::text || '/' || me::text || '/%' or pth like '%..%' then
      raise exception 'invalid_file' using errcode = 'P0001';
    end if;
    kind := case when bkt = 'post-images' then 'image' else 'video' end;
    mime := coalesce(item ->> 'mime', '');
    if (kind = 'image' and mime not in ('image/jpeg', 'image/png', 'image/webp')) or (kind = 'video' and mime not in ('video/mp4', 'video/quicktime')) then
      raise exception 'unsupported_type' using errcode = 'P0001';
    end if;
    select true, coalesce((o.metadata ->> 'size')::bigint, nullif(item ->> 'size', '')::bigint)
      into obj, sz from storage.objects o where o.bucket_id = bkt and o.name = pth;
    if obj is not true then raise exception 'invalid_file' using errcode = 'P0001'; end if;
    if sz is null or sz <= 0 then raise exception 'invalid_file' using errcode = 'P0001'; end if;
    if (kind = 'image' and sz > 10485760) or (kind = 'video' and sz > 52428800) then raise exception 'file_too_large' using errcode = 'P0001'; end if;
    if kind = 'video' then vids := vids + 1; else imgs := imgs + 1; end if;
  end loop;
  -- One video, or photos; never both.
  if vids > 1 or (vids = 1 and imgs > 0) then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  insert into public.posts (id, author_id, body, visibility, community_id) values (p_id, me, txt, p_visibility, p_community_id);

  i := 0;
  for item in select * from jsonb_array_elements(p_media) loop
    bkt := item ->> 'bucket'; pth := item ->> 'path';
    kind := case when bkt = 'post-images' then 'image' else 'video' end;
    select coalesce((o.metadata ->> 'size')::bigint, nullif(item ->> 'size', '')::bigint) into sz from storage.objects o where o.bucket_id = bkt and o.name = pth;
    insert into public.post_media (post_id, position, kind, bucket, path, mime, size_bytes, width, height, duration_ms)
    values (p_id, i, kind, bkt, pth, item ->> 'mime', sz,
            nullif(item ->> 'width', '')::integer, nullif(item ->> 'height', '')::integer, nullif(item ->> 'duration_ms', '')::integer);
    i := i + 1;
  end loop;

  perform public._sync_post_tags(p_id, txt);
  perform public._notify_mentions(txt, me, p_id, null);
  return public._post_json(p_id, me);
end;
$$;

create or replace function public.edit_post(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); txt text := btrim(coalesce(p_body, '')); p public.posts;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_id for update;
  if not found or p.deleted_at is not null or p.author_id <> me then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  if char_length(txt) > coalesce(public._limit('post_body_max_chars'), 2000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if txt = '' and not exists (select 1 from public.post_media m where m.post_id = p_id) then raise exception 'empty_post' using errcode = 'P0001'; end if;
  if txt <> p.body then
    update public.posts set body = txt, edited_at = now() where id = p_id;
    perform public._sync_post_tags(p_id, txt);
  end if;
  return public._post_json(p_id, me);
end;
$$;

-- The author deletes (files are listed so the phone can remove them); community staff with a higher rank remove a community post.
create or replace function public.delete_post(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.posts; files jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p.deleted_at is not null then
    if p.author_id = me then return jsonb_build_object('ok', true, 'files', '[]'::jsonb); end if;
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if p.author_id = me then
    select coalesce(jsonb_agg(jsonb_build_object('bucket', m.bucket, 'path', m.path)), '[]'::jsonb) into files from public.post_media m where m.post_id = p_id;
    delete from public.post_media where post_id = p_id;
    delete from public.post_hashtags where post_id = p_id;
    update public.posts set deleted_at = now(), body = '' where id = p_id;
    return jsonb_build_object('ok', true, 'files', files);
  end if;
  if p.community_id is not null and public._cm_can(p.community_id, me, 'moderate_messages')
     and public._cm_rank(p.community_id, me) > public._cm_rank(p.community_id, p.author_id) then
    delete from public.post_hashtags where post_id = p_id;
    update public.posts set deleted_at = now(), body = '', removed_by = me, removal_reason = 'community_moderation' where id = p_id;
    perform public._mod_action(me, p.author_id, 'community', p.community_id, 'post_remove', null, jsonb_build_object('post_id', p_id));
    perform public._notify(p.author_id, 'content_removed', jsonb_build_object('kind', 'post'), 'content_removed:post:' || p_id::text);
    return jsonb_build_object('ok', true, 'files', '[]'::jsonb);
  end if;
  raise exception 'forbidden' using errcode = 'P0001';
end;
$$;

create or replace function public.set_post_like(p_id uuid, p_liked boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.posts; changed integer; cnt integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_liked is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_id;
  if not found or not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_liked then
    perform public._assert_not_restricted('social');
    insert into public.post_likes (post_id, user_id) values (p_id, me) on conflict do nothing;
    get diagnostics changed = row_count;
    if changed > 0 then
      update public.posts set like_count = like_count + 1 where id = p_id;
      perform public._post_notify(p.author_id, me, 'post_like', p_id, null, 'post_like:' || p_id::text || ':' || me::text);
    end if;
  else
    delete from public.post_likes where post_id = p_id and user_id = me;
    get diagnostics changed = row_count;
    if changed > 0 then update public.posts set like_count = greatest(0, like_count - 1) where id = p_id; end if;
  end if;
  select like_count into cnt from public.posts where id = p_id;
  return jsonb_build_object('liked', p_liked, 'like_count', cnt);
end;
$$;

-- ---------------------------------------------------------------------------
-- Writing: comments and replies (one level: a reply to a reply is attached to the same top comment and remembers who it answers)
-- ---------------------------------------------------------------------------
create or replace function public.add_comment(p_id uuid, p_post_id uuid, p_body text, p_parent_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me      uuid := (select auth.uid());
  txt     text := btrim(coalesce(p_body, ''));
  p       public.posts;
  ex      public.post_comments;
  parent  public.post_comments;
  answers uuid := null;
  pid     uuid := p_parent_id;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_id is null or p_post_id is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into ex from public.post_comments where id = p_id;
  if found then
    if ex.author_id is distinct from me then raise exception 'conflict' using errcode = 'P0001'; end if;
    return public._comment_json(p_id, me);
  end if;
  if txt = '' or char_length(txt) > coalesce(public._limit('post_comment_max_chars'), 1000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_post_id for update;
  if not found or not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');

  if pid is not null then
    select * into parent from public.post_comments where id = pid and post_id = p_post_id and deleted_at is null;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
    answers := parent.author_id;
    if parent.parent_id is not null then   -- a reply to a reply stays in the same thread
      pid := parent.parent_id;
      select * into parent from public.post_comments where id = pid;
    end if;
  end if;

  insert into public.post_comments (id, post_id, parent_id, author_id, reply_to_user_id, body)
  values (p_id, p_post_id, pid, me, answers, txt);
  update public.posts set comment_count = comment_count + 1 where id = p_post_id;
  if pid is not null then update public.post_comments set reply_count = reply_count + 1 where id = pid; end if;

  if pid is null then
    perform public._post_notify(p.author_id, me, 'post_comment', p_post_id, p_id, 'post_comment:' || p_id::text);
  else
    perform public._post_notify(answers, me, 'comment_reply', p_post_id, p_id, 'comment_reply:' || p_id::text);
    if p.author_id is distinct from answers then
      perform public._post_notify(p.author_id, me, 'post_comment', p_post_id, p_id, 'post_comment:' || p_id::text);
    end if;
  end if;
  perform public._notify_mentions(txt, me, p_post_id, p_id);
  return public._comment_json(p_id, me);
end;
$$;

create or replace function public.edit_comment(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); txt text := btrim(coalesce(p_body, '')); c public.post_comments;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id for update;
  if not found or c.deleted_at is not null or c.author_id is distinct from me then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  if txt = '' or char_length(txt) > coalesce(public._limit('post_comment_max_chars'), 1000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if txt <> c.body then update public.post_comments set body = txt, edited_at = now() where id = p_id; end if;
  return public._comment_json(p_id, me);
end;
$$;

-- Who may delete a comment: its author, the author of the post, and community staff of a higher rank than the comment's author.
create or replace function public.delete_comment(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.post_comments; p public.posts; allowed boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = c.post_id for update;   -- lock order everywhere: the post first, then its comments
  select * into c from public.post_comments where id = p_id for update;
  if c.deleted_at is not null then
    if c.author_id is not distinct from me then return jsonb_build_object('ok', true); end if;
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  allowed := c.author_id is not distinct from me or p.author_id = me
          or (p.community_id is not null and public._cm_can(p.community_id, me, 'moderate_messages')
              and public._cm_rank(p.community_id, me) > public._cm_rank(p.community_id, c.author_id));
  if not allowed then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.post_comments set deleted_at = now(), body = '', removed_by = case when c.author_id is distinct from me then me end where id = p_id;
  update public.posts set comment_count = greatest(0, comment_count - 1) where id = c.post_id;
  if c.parent_id is not null then update public.post_comments set reply_count = greatest(0, reply_count - 1) where id = c.parent_id; end if;
  if c.author_id is distinct from me and c.author_id is not null and p.community_id is not null and public._cm_can(p.community_id, me, 'moderate_messages') then
    perform public._mod_action(me, c.author_id, 'community', p.community_id, 'comment_remove', null, jsonb_build_object('comment_id', p_id, 'post_id', c.post_id));
    perform public._notify(c.author_id, 'content_removed', jsonb_build_object('kind', 'comment'), 'content_removed:comment:' || p_id::text);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.set_comment_like(p_id uuid, p_liked boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.post_comments; p public.posts; changed integer; cnt integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_liked is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id;
  if not found or c.deleted_at is not null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = c.post_id;
  if not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_liked then
    perform public._assert_not_restricted('social');
    insert into public.comment_likes (comment_id, user_id) values (p_id, me) on conflict do nothing;
    get diagnostics changed = row_count;
    if changed > 0 then
      update public.post_comments set like_count = like_count + 1 where id = p_id;
      perform public._post_notify(c.author_id, me, 'comment_like', c.post_id, p_id, 'comment_like:' || p_id::text || ':' || me::text);
    end if;
  else
    delete from public.comment_likes where comment_id = p_id and user_id = me;
    get diagnostics changed = row_count;
    if changed > 0 then update public.post_comments set like_count = greatest(0, like_count - 1) where id = p_id; end if;
  end if;
  select like_count into cnt from public.post_comments where id = p_id;
  return jsonb_build_object('liked', p_liked, 'like_count', cnt);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
create or replace function public.get_post(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.posts;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_id;
  if not found or not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._post_json(p_id, me);
end;
$$;

-- scope: all (everything I may see), friends (me and my friends), public, communities (communities I am in).
create or replace function public.feed_page(p_scope text default 'all', p_before_ts timestamptz default null, p_before_id uuid default null,
                                            p_lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); sc text := coalesce(p_scope, 'all');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if sc not in ('all', 'friends', 'public', 'communities') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._post_json(q.id, me) order by q.created_at desc, q.id desc) from (
    select p.id, p.created_at from public.posts p
     where p.deleted_at is null
       and (p_before_ts is null or (p.created_at, p.id) < (p_before_ts, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
       and (sc = 'all'
            or (sc = 'public' and p.visibility = 'public')
            or (sc = 'communities' and p.visibility = 'community')
            or (sc = 'friends' and (p.author_id = me or public.are_friends(p.author_id, me))))
       and (p.visibility <> 'community' or public._cm_role(p.community_id, me) is not null)
       and public._post_visible(p, me)
       and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = p.author_id)
     order by p.created_at desc, p.id desc
     limit least(greatest(coalesce(p_lim, 20), 1), 50)) q), '[]'::jsonb);
end;
$$;

create or replace function public.user_posts(p_user uuid, p_before_ts timestamptz default null, p_before_id uuid default null,
                                             p_lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._post_json(q.id, me) order by q.created_at desc, q.id desc) from (
    select p.id, p.created_at from public.posts p
     where p.author_id = p_user and p.deleted_at is null
       and (p_before_ts is null or (p.created_at, p.id) < (p_before_ts, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
       and public._post_visible(p, me)
     order by p.created_at desc, p.id desc
     limit least(greatest(coalesce(p_lim, 20), 1), 50)) q), '[]'::jsonb);
end;
$$;

create or replace function public.tag_posts(p_tag text, p_before_ts timestamptz default null, p_before_id uuid default null,
                                            p_lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); tg text := lower(translate(coalesce(p_tag, ''), 'ÇĞİÖŞÜ', 'çğiöşü'));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if tg !~ '^[a-z0-9_çğıöşü]{2,30}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._post_json(q.id, me) order by q.created_at desc, q.id desc) from (
    select p.id, p.created_at from public.post_hashtags h join public.posts p on p.id = h.post_id
     where h.tag = tg and p.deleted_at is null
       and (p_before_ts is null or (p.created_at, p.id) < (p_before_ts, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
       and public._post_visible(p, me)
       and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = p.author_id)
     order by p.created_at desc, p.id desc
     limit least(greatest(coalesce(p_lim, 20), 1), 50)) q), '[]'::jsonb);
end;
$$;

create or replace function public.community_posts(p_community uuid, p_before_ts timestamptz default null, p_before_id uuid default null,
                                                  p_lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.can_view_community(p_community) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._post_json(q.id, me) order by q.created_at desc, q.id desc) from (
    select p.id, p.created_at from public.posts p
     where p.community_id = p_community and p.deleted_at is null
       and (p_before_ts is null or (p.created_at, p.id) < (p_before_ts, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
       and public._post_visible(p, me)
       and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = p.author_id)
     order by p.created_at desc, p.id desc
     limit least(greatest(coalesce(p_lim, 20), 1), 50)) q), '[]'::jsonb);
end;
$$;

-- Communities where the caller may post right now.
create or replace function public.my_post_communities() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug) order by lower(c.name))
                     from public.community_members m join public.communities c on c.id = m.community_id
                    where m.user_id = me and m.status = 'active' and c.closed_at is null and (m.muted_until is null or m.muted_until < now())), '[]'::jsonb);
end;
$$;

-- sort: popular (most liked first), newest, oldest. Top-level comments only; replies come from list_replies.
-- An emptied top-level comment is listed only while it still has replies.
create or replace function public.list_comments(p_post_id uuid, p_sort text default 'popular', p_offset integer default 0, p_lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.posts; s text := coalesce(p_sort, 'popular');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if s not in ('popular', 'newest', 'oldest') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_post_id;
  if not found or not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._comment_json(q.id, me) order by q.rn) from (
    select c.id, row_number() over (order by
             case when s = 'popular' then c.like_count end desc nulls last,
             case when s = 'oldest' then c.created_at end asc nulls last,
             case when s <> 'oldest' then c.created_at end desc nulls last, c.id) as rn
      from public.post_comments c
     where c.post_id = p_post_id and c.parent_id is null
       and (c.deleted_at is null or c.reply_count > 0)
       and (c.deleted_at is not null or (c.author_id is not null and not public.is_blocked_between(c.author_id, me)
            and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = c.author_id)))
     offset greatest(coalesce(p_offset, 0), 0)) q
   where q.rn <= greatest(coalesce(p_offset, 0), 0) + least(greatest(coalesce(p_lim, 20), 1), 50)), '[]'::jsonb);
end;
$$;

create or replace function public.list_replies(p_comment_id uuid, p_offset integer default 0, p_lim integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.post_comments; p public.posts;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_comment_id and parent_id is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = c.post_id;
  if not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._comment_json(q.id, me) order by q.created_at, q.id) from (
    select r.id, r.created_at from public.post_comments r
     where r.parent_id = p_comment_id and r.deleted_at is null and r.author_id is not null
       and not public.is_blocked_between(r.author_id, me)
       and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = r.author_id)
     order by r.created_at, r.id
     offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_lim, 20), 1), 50)) q), '[]'::jsonb);
end;
$$;

-- Trending tags: public, undeleted posts of the last 7 days; ranked by how many different people used the tag, then by posts.
create or replace function public.trending_tags(p_lim integer default 10) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('tag', x.tag, 'post_count', x.posts, 'author_count', x.authors) order by x.authors desc, x.posts desc, x.tag) from (
    select h.tag, count(*)::int as posts, count(distinct p.author_id)::int as authors
      from public.post_hashtags h join public.posts p on p.id = h.post_id
     where p.deleted_at is null and p.visibility = 'public' and p.created_at > now() - interval '7 days'
       and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = p.author_id)
       and not public.is_blocked_between(p.author_id, me)
     group by h.tag
     order by count(distinct p.author_id) desc, count(*) desc, h.tag
     limit least(greatest(coalesce(p_lim, 10), 1), 30)) x), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Enforcement (Phase 9): a restricted or suspended person cannot write; rates come from chat_limits
-- ---------------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select * from (values
      ('posts',         'social', 'post_create',    'author_id'),
      ('post_comments', 'social', 'comment_create', 'author_id'),
      ('post_likes',    'social', 'post_like',      'user_id'),
      ('comment_likes', 'social', 'post_like',      'user_id')
    ) as v(tbl, kind, rate, col)
  loop
    execute format('drop trigger if exists %I on public.%I', t.tbl || '_p9_enforce', t.tbl);
    execute format('create trigger %I before insert on public.%I for each row execute function public._enforce_restriction(%L, %L, %L)',
                   t.tbl || '_p9_enforce', t.tbl, t.kind, t.rate, t.col);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Reports: new target kinds `post` and `comment` in the one report queue
-- ---------------------------------------------------------------------------
do $$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.report_reasons'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%cardinality%';
  if c is not null then execute format('alter table public.report_reasons drop constraint %I', c); end if;
  alter table public.report_reasons add constraint report_reasons_target_kinds_check check (cardinality(target_kinds) between 1 and 16);

  select conname into c from pg_constraint where conrelid = 'public.user_reports'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%target_kind = ANY%';
  if c is not null then execute format('alter table public.user_reports drop constraint %I', c); end if;
  alter table public.user_reports add constraint user_reports_target_kind_check check (target_kind in ('user', 'profile', 'message', 'conversation', 'community',
    'community_member', 'room', 'room_participant', 'event', 'game_room', 'economy', 'post', 'comment'));

  select conname into c from pg_constraint where conrelid = 'public.report_evidence'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind = ANY%';
  if c is not null then execute format('alter table public.report_evidence drop constraint %I', c); end if;
  alter table public.report_evidence add constraint report_evidence_kind_check check (kind in ('message', 'profile', 'room', 'community', 'event', 'game_room',
    'conversation', 'post', 'comment'));
end $$;

update public.report_reasons
   set target_kinds = target_kinds || array['post', 'comment']
 where id in ('spam', 'harassment', 'hate', 'violence', 'sexual', 'self_harm', 'scam', 'inappropriate_content', 'impersonation', 'other')
   and not ('post' = any (target_kinds));

-- submit_report: the Phase 9 function with two more target kinds, `post` and `comment` (the reporter must be able to see them; the owner is
-- found by the server; evidence is a copy). Everything else is unchanged.
create or replace function public.submit_report(target_kind text, target_id uuid, reason_id text, description text default null,
                                                context_id uuid default null, evidence_ids uuid[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me       uuid := (select auth.uid());
  k        text := submit_report.target_kind;
  tid      uuid := submit_report.target_id;
  ctx      uuid := submit_report.context_id;
  reason   public.report_reasons;
  tuser    uuid;
  existing uuid;
  rid      uuid;
  snap     jsonb;
  ekind    text;
  m        public.messages;
  pst      public.posts;
  cmt      public.post_comments;
  e        uuid;
  recent   integer;
  against  integer;
  prio     integer;
  descr    text := nullif(btrim(coalesce(description, '')), '');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('report');
  if k is null or tid is null or reason_id is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into reason from public.report_reasons r where r.id = submit_report.reason_id and r.active;
  if not found or not (k = any (reason.target_kinds)) then raise exception 'invalid_reason' using errcode = 'P0001'; end if;
  if descr is not null and char_length(descr) > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if evidence_ids is not null and cardinality(evidence_ids) > 5 then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  -- The target must exist and the reporter must be able to see it. The target's owner/author is found here, never sent by the client.
  if k in ('user', 'profile', 'economy') then
    if tid = me or not exists (select 1 from public.profiles p where p.id = tid) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := tid; ekind := 'profile';
    snap := (select jsonb_build_object('username', p.username, 'display_name', p.display_name, 'bio', p.bio, 'avatar_url', p.avatar_url)
               from public.profiles p where p.id = tid);
  elsif k = 'message' then
    select * into m from public.messages x where x.id = tid;
    if not found or m.type = 'system' or m.sender_id = me or not public._can_read(m.conversation_id, me) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := m.sender_id; ctx := m.conversation_id; ekind := 'message'; snap := public._message_snapshot(tid);
  elsif k = 'conversation' then
    if not public._can_read(tid, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
    ctx := tid; ekind := 'conversation';
    snap := (select jsonb_build_object('type', c.type, 'title', c.title, 'created_by', c.created_by) from public.conversations c where c.id = tid);
  elsif k = 'community' then
    if not exists (select 1 from public.communities c where c.id = tid) or not public.can_view_community(tid) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := (select c.owner_id from public.communities c where c.id = tid); ekind := 'community';
    snap := (select jsonb_build_object('name', c.name, 'description', c.description, 'rules', left(c.rules, 500)) from public.communities c where c.id = tid);
  elsif k = 'community_member' then
    if ctx is null or tid = me
       or not exists (select 1 from public.community_members cm where cm.community_id = ctx and cm.user_id = tid)
       or not exists (select 1 from public.community_members cm where cm.community_id = ctx and cm.user_id = me and cm.status = 'active') then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := tid; ekind := 'profile';
  elsif k = 'room' then
    if not exists (select 1 from public.virtual_rooms r where r.id = tid)
       or not (public.can_see_room(tid) or exists (select 1 from public.room_participants p where p.room_id = tid and p.user_id = me)) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := (select r.host_id from public.virtual_rooms r where r.id = tid); ekind := 'room'; ctx := tid;
    snap := (select jsonb_build_object('name', r.name, 'venue_id', r.venue_id, 'host_id', r.host_id, 'status', r.status) from public.virtual_rooms r where r.id = tid);
  elsif k = 'room_participant' then
    if ctx is null or tid = me
       or not exists (select 1 from public.room_participants p where p.room_id = ctx and p.user_id = tid)
       or not exists (select 1 from public.room_participants p where p.room_id = ctx and p.user_id = me) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := tid; ekind := 'room';
    snap := (select jsonb_build_object('name', r.name, 'venue_id', r.venue_id) from public.virtual_rooms r where r.id = ctx);
  elsif k = 'event' then
    if not exists (select 1 from public.world_events ev where ev.id = tid) or not public.can_see_event(tid) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := (select ev.owner_id from public.world_events ev where ev.id = tid); ekind := 'event';
    snap := (select jsonb_build_object('title', ev.title, 'description', ev.description, 'starts_at', ev.starts_at) from public.world_events ev where ev.id = tid);
  elsif k = 'game_room' then
    if not exists (select 1 from public.game_rooms g where g.id = tid and (g.visibility = 'public' or g.host_id = me
                     or exists (select 1 from public.game_room_participants gp where gp.room_id = g.id and gp.user_id = me))) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := (select g.host_id from public.game_rooms g where g.id = tid); ekind := 'game_room';
    snap := (select jsonb_build_object('name', g.name, 'game_id', g.game_id, 'status', g.status) from public.game_rooms g where g.id = tid);
  elsif k = 'post' then
    select * into pst from public.posts x where x.id = tid;
    if not found or pst.author_id = me or not public._post_visible(pst, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := pst.author_id; ekind := 'post'; ctx := pst.community_id; snap := public._post_snapshot(tid);
  elsif k = 'comment' then
    select * into cmt from public.post_comments x where x.id = tid;
    if not found or cmt.deleted_at is not null or cmt.author_id is null or cmt.author_id = me
       or not exists (select 1 from public.posts pp where pp.id = cmt.post_id and public._post_visible(pp, me)) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := cmt.author_id; ekind := 'comment'; ctx := cmt.post_id; snap := public._comment_snapshot(tid);
  else
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if tuser = me and k not in ('room', 'community', 'event', 'game_room', 'conversation') then raise exception 'not_found' using errcode = 'P0001'; end if;

  -- Duplicate: the open report is returned, nothing new is written and the limiter is not charged.
  select r.id into existing from public.user_reports r
   where r.reporter_id = me and r.target_kind = k and r.target_id = tid and r.status in ('pending', 'under_review', 'escalated');
  if existing is not null then return jsonb_build_object('id', existing, 'duplicate', true); end if;

  perform public._check_rate('report');

  select count(*) into against from (select distinct r.reporter_id from public.user_reports r
     where r.target_user_id = tuser and tuser is not null and r.created_at > now() - interval '1 day') s;
  prio := least(4, reason.severity + case when against >= 2 then 1 else 0 end);

  insert into public.user_reports (reporter_id, target_kind, target_id, target_user_id, context_id, reason_id, description, priority)
  values (me, k, tid, tuser, ctx, reason.id, descr, prio)
  on conflict do nothing
  returning id into rid;
  if rid is null then   -- lost a race with the same report: answer with it
    select r.id into existing from public.user_reports r
     where r.reporter_id = me and r.target_kind = k and r.target_id = tid and r.status in ('pending', 'under_review', 'escalated');
    return jsonb_build_object('id', existing, 'duplicate', true);
  end if;
  if snap is not null then insert into public.report_evidence (report_id, kind, ref_id, snapshot) values (rid, ekind, tid, snap); end if;

  -- Extra messages as evidence: only messages the reporter can read, in the same conversation as the report.
  if evidence_ids is not null then
    foreach e in array evidence_ids loop
      select * into m from public.messages x where x.id = e;
      if found and m.type <> 'system' and public._can_read(m.conversation_id, me) and (ctx is null or m.conversation_id = ctx) and e <> tid then
        insert into public.report_evidence (report_id, kind, ref_id, snapshot) values (rid, 'message', e, public._message_snapshot(e));
      end if;
    end loop;
  end if;

  -- Abuse signals (logged, never blocking a report by themselves).
  select count(*) into recent from public.user_reports r where r.reporter_id = me and r.created_at > now() - interval '1 hour';
  if recent >= coalesce(public._limit('sec_reports_by_user'), 10) then
    perform public._security_event('report_abuse', 'medium', me, 'user', me::text, jsonb_build_object('reports_last_hour', recent),
      'report_abuse:' || me::text || ':' || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'));
  end if;
  if tuser is not null and against + 1 >= coalesce(public._limit('sec_reports_against'), 5) then
    perform public._security_event('mass_reporting', 'high', tuser, k, tid::text, jsonb_build_object('distinct_reporters_24h', against + 1),
      'mass_reporting:' || tuser::text || ':' || to_char(now(), 'YYYYMMDD'));
  end if;
  return jsonb_build_object('id', rid, 'duplicate', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff: remove a post or a comment (reported or not). Every removal is in moderation_actions and admin_audit_log.
-- ---------------------------------------------------------------------------
create or replace function public.admin_remove_post(p_id uuid, p_reason text, p_report_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); why text := btrim(coalesce(p_reason, '')); p public.posts;
begin
  if role is null then return public._deny('admin_remove_post', 'moderator'); end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if p_report_id is not null and not exists (select 1 from public.user_reports r where r.id = p_report_id) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_id for update;
  if not found or p.deleted_at is not null then raise exception 'not_found' using errcode = 'P0001'; end if;
  delete from public.post_hashtags where post_id = p_id;
  update public.posts set deleted_at = now(), body = '', removed_by = me, removal_reason = why where id = p_id;
  perform public._mod_action(me, p.author_id, 'platform', p_id, 'post_remove', why, jsonb_build_object('post_id', p_id, 'visibility', p.visibility), p_report_id);
  perform public._audit(me, 'post_remove', 'post', p_id::text, jsonb_build_object('reason', why, 'excerpt', left(p.body, 300)));
  perform public._notify(p.author_id, 'content_removed', jsonb_build_object('kind', 'post'), 'content_removed:post:' || p_id::text);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_remove_comment(p_id uuid, p_reason text, p_report_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); why text := btrim(coalesce(p_reason, '')); c public.post_comments;
begin
  if role is null then return public._deny('admin_remove_comment', 'moderator'); end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if p_report_id is not null and not exists (select 1 from public.user_reports r where r.id = p_report_id) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id;
  if not found or c.deleted_at is not null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform 1 from public.posts where id = c.post_id for update;
  select * into c from public.post_comments where id = p_id for update;
  if c.deleted_at is not null then raise exception 'not_found' using errcode = 'P0001'; end if;
  update public.post_comments set deleted_at = now(), body = '', removed_by = me where id = p_id;
  update public.posts set comment_count = greatest(0, comment_count - 1) where id = c.post_id;
  if c.parent_id is not null then update public.post_comments set reply_count = greatest(0, reply_count - 1) where id = c.parent_id; end if;
  perform public._mod_action(me, c.author_id, 'platform', p_id, 'comment_remove', why, jsonb_build_object('comment_id', p_id, 'post_id', c.post_id), p_report_id);
  perform public._audit(me, 'comment_remove', 'comment', p_id::text, jsonb_build_object('reason', why, 'excerpt', left(c.body, 300)));
  if c.author_id is not null then
    perform public._notify(c.author_id, 'content_removed', jsonb_build_object('kind', 'comment'), 'content_removed:comment:' || p_id::text);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Account deletion: take back likes (counters stay right), tombstone comments and posts; the file list now includes the post buckets
-- ---------------------------------------------------------------------------
create or replace function public._posts_account_cleanup(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts p set like_count = greatest(0, p.like_count - x.n)
    from (select l.post_id, count(*)::int as n from public.post_likes l where l.user_id = p_user group by l.post_id) x where x.post_id = p.id;
  delete from public.post_likes where user_id = p_user;
  update public.post_comments c set like_count = greatest(0, c.like_count - x.n)
    from (select l.comment_id, count(*)::int as n from public.comment_likes l where l.user_id = p_user group by l.comment_id) x where x.comment_id = c.id;
  delete from public.comment_likes where user_id = p_user;

  update public.posts p set comment_count = greatest(0, p.comment_count - x.n)
    from (select c.post_id, count(*)::int as n from public.post_comments c where c.author_id = p_user and c.deleted_at is null group by c.post_id) x where x.post_id = p.id;
  update public.post_comments c set reply_count = greatest(0, c.reply_count - x.n)
    from (select r.parent_id, count(*)::int as n from public.post_comments r where r.author_id = p_user and r.deleted_at is null and r.parent_id is not null group by r.parent_id) x
   where x.parent_id = c.id;
  update public.post_comments set deleted_at = now(), body = '' where author_id = p_user and deleted_at is null;

  delete from public.post_hashtags where post_id in (select id from public.posts where author_id = p_user);
  delete from public.post_media where post_id in (select id from public.posts where author_id = p_user);
  update public.posts set deleted_at = now(), body = '' where author_id = p_user and deleted_at is null;
end;
$$;

-- account_delete_begin: the Phase 10 function plus the post cleanup and the two post buckets in the file list.
create or replace function public.account_delete_begin(p_user uuid, p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uname text;
  req uuid;
  g record;
  heir uuid;
begin
  if p_user is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select p.username into uname from public.profiles p where p.id = p_user;
  -- The person types their username: a tap alone must never delete an account.
  if uname is null or lower(btrim(coalesce(p_confirm, ''))) <> lower(uname) then
    raise exception 'confirm_mismatch' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('account_delete:' || p_user::text, 0));
  if (select count(*) from public.account_deletions d where d.user_id = p_user and d.requested_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.account_deletions (user_id) values (p_user) returning id into req;

  -- Groups the person owns: the longest-standing admin, else moderator, else member becomes owner; a group with nobody else closes.
  for g in select m.conversation_id from public.conversation_members m join public.conversations c on c.id = m.conversation_id
           where m.user_id = p_user and m.role = 'owner' and m.left_at is null and c.type = 'group' loop
    select m.user_id into heir from public.conversation_members m
      where m.conversation_id = g.conversation_id and m.user_id <> p_user and m.left_at is null
      order by case m.role when 'admin' then 0 when 'moderator' then 1 else 2 end, m.joined_at limit 1;
    if heir is null then
      update public.conversations set closed_at = now(), updated_at = now() where id = g.conversation_id and closed_at is null;
    else
      update public.conversation_members set role = 'owner' where conversation_id = g.conversation_id and user_id = heir;
    end if;
  end loop;

  -- Communities the person owns: same order; a community with nobody else is closed.
  for g in select c.id from public.communities c where c.owner_id = p_user loop
    select m.user_id into heir from public.community_members m
      where m.community_id = g.id and m.user_id <> p_user and m.status = 'active'
      order by case m.role when 'admin' then 0 when 'moderator' then 1 else 2 end, m.joined_at limit 1;
    if heir is null then
      update public.communities set closed_at = coalesce(closed_at, now()), updated_at = now() where id = g.id;
    else
      update public.community_members set role = 'owner' where community_id = g.id and user_id = heir;
      update public.communities set owner_id = heir, updated_at = now() where id = g.id;
    end if;
  end loop;

  -- Rooms the person hosts close (their events are deleted with the account).
  update public.room_participants set left_at = now(), left_reason = 'room_closed'
   where left_at is null and room_id in (select r.id from public.virtual_rooms r where r.host_id = p_user and r.status <> 'closed');
  update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where host_id = p_user and status <> 'closed';

  -- The person's messages are removed for everyone (the rows stay so threads and replies keep their order).
  update public.messages set deleted_at = now(), content = null, metadata = '{}'::jsonb, edited_at = null
   where sender_id = p_user and type <> 'system' and deleted_at is null;

  -- Posts, comments and likes (counters stay right; files are in the list below).
  perform public._posts_account_cleanup(p_user);

  return jsonb_build_object(
    'request_id', req,
    'objects', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name) order by o.bucket_id, o.name)
        from storage.objects o
       where (o.bucket_id in ('avatars', 'profile-covers') and (storage.foldername(o.name))[1] = p_user::text)
          or (o.bucket_id in ('chat-images', 'chat-videos', 'chat-audio', 'chat-files', 'post-images', 'post-videos') and (storage.foldername(o.name))[2] = p_user::text)),
      '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants. Internal helpers are not callable by clients; clients get exactly the list below.
-- ---------------------------------------------------------------------------
do $$
declare
  internal text[] := array[
    'public._post_tags(text)', 'public._post_mentions(text)', 'public._post_visible(public.posts,uuid)', 'public._post_json(uuid,uuid)',
    'public._comment_json(uuid,uuid)', 'public._post_snapshot(uuid)', 'public._comment_snapshot(uuid)',
    'public._post_notify(uuid,uuid,text,uuid,uuid,text)', 'public._sync_post_tags(uuid,text)', 'public._notify_mentions(text,uuid,uuid,uuid)',
    'public._posts_account_cleanup(uuid)'];
  clients text[] := array[
    'public.can_read_post_media(uuid)', 'public.can_upload_post_media(uuid)',
    'public.create_post(uuid,text,text,uuid,jsonb)', 'public.edit_post(uuid,text)', 'public.delete_post(uuid)', 'public.set_post_like(uuid,boolean)',
    'public.add_comment(uuid,uuid,text,uuid)', 'public.edit_comment(uuid,text)', 'public.delete_comment(uuid)', 'public.set_comment_like(uuid,boolean)',
    'public.get_post(uuid)', 'public.feed_page(text,timestamp with time zone,uuid,integer)', 'public.user_posts(uuid,timestamp with time zone,uuid,integer)',
    'public.tag_posts(text,timestamp with time zone,uuid,integer)', 'public.community_posts(uuid,timestamp with time zone,uuid,integer)',
    'public.my_post_communities()', 'public.list_comments(uuid,text,integer,integer)', 'public.list_replies(uuid,integer,integer)',
    'public.trending_tags(integer)', 'public.admin_remove_post(uuid,text,uuid)', 'public.admin_remove_comment(uuid,text,uuid)'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
end $$;
