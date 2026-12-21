-- What the "Canlı" screens need that the database did not have (docs/design/canli/).
--   * live_venue_summary(): how many people are in each venue's rooms right now, and which of my friends.
--   * In-app notifications for a friend request, an accepted request, a room invite and a new level.
--   * Following a hashtag, and the three numbers on a hashtag page.
-- Additive only. Rollback: supabase/rollback/20261225000000_canli_design.down.sql

-- ---------------------------------------------------------------------------
-- Who is where
-- ---------------------------------------------------------------------------
-- Counts only rooms the caller may see (can_see_room); names only friends whose presence the caller may see.
create or replace function public.live_venue_summary()
returns table (venue_id text, people integer, friends jsonb)
language sql stable security definer set search_path = '' as $$
  with inside as (
    select r.venue_id, r.id as room_id, p.user_id, p.last_seen_at
      from public.virtual_rooms r
      join public.room_participants p on p.room_id = r.id
     where (select auth.uid()) is not null
       and r.status <> 'closed' and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()
       and public.can_see_room(r.id)
  ),
  counts as (
    select i.venue_id, count(distinct i.user_id)::integer as people from inside i group by i.venue_id
  ),
  latest as (
    select distinct on (i.venue_id, i.user_id) i.* from inside i order by i.venue_id, i.user_id, i.last_seen_at desc
  ),
  mates as (
    select l.venue_id,
           jsonb_agg(jsonb_build_object('user_id', pr.id, 'name', coalesce(pr.display_name, pr.username), 'username', pr.username,
                                        'avatar_url', pr.avatar_url, 'room_id', l.room_id) order by l.last_seen_at desc) as friends
      from latest l join public.profiles pr on pr.id = l.user_id
     where l.user_id <> (select auth.uid()) and public.are_friends((select auth.uid()), l.user_id) and public.can_see_presence(l.user_id)
     group by l.venue_id
  )
  select c.venue_id, c.people, coalesce(m.friends, '[]'::jsonb) from counts c left join mates m on m.venue_id = c.venue_id;
$$;
revoke execute on function public.live_venue_summary() from public, anon;
grant execute on function public.live_venue_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications (notification_events is read only by its owner; these triggers are the only new writers)
-- ---------------------------------------------------------------------------
create or replace function public._shown_name(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(nullif(btrim(p.display_name), ''), p.username) from public.profiles p where p.id = uid), '');
$$;

create or replace function public._notify_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public._notify(new.addressee_id, 'friend_request_received',
      jsonb_build_object('sender_name', public._shown_name(new.requester_id), 'user_id', new.requester_id), 'friendreq:' || new.id::text);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform public._notify(new.requester_id, 'friend_request_accepted',
      jsonb_build_object('friend_name', public._shown_name(new.addressee_id), 'user_id', new.addressee_id), 'friendacc:' || new.id::text);
  end if;
  return null;
end;
$$;
drop trigger if exists friendships_notify on public.friendships;
create trigger friendships_notify after insert or update of status on public.friendships
  for each row execute function public._notify_friendship();

create or replace function public._notify_room_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.virtual_rooms;
begin
  if new.invited_by is null or new.invited_by = new.user_id then return null; end if;
  select * into r from public.virtual_rooms where id = new.room_id;
  if not found then return null; end if;
  perform public._notify(new.user_id, 'venue_invite_received',
    jsonb_build_object('sender_name', public._shown_name(new.invited_by), 'venue_name', r.name, 'venue_id', r.venue_id, 'room_id', r.id),
    'roominv:' || new.room_id::text || ':' || new.invited_by::text);
  return null;
end;
$$;
drop trigger if exists room_invites_notify on public.room_invites;
create trigger room_invites_notify after insert on public.room_invites
  for each row execute function public._notify_room_invite();

create or replace function public._notify_level_up() returns trigger
language plpgsql security definer set search_path = '' as $$
declare was integer := public._reward_level(old.xp); now_at integer := public._reward_level(new.xp);
begin
  if now_at > was then
    perform public._notify(new.user_id, 'level_up', jsonb_build_object('level', now_at), 'level:' || now_at::text);
  end if;
  return null;
end;
$$;
drop trigger if exists reward_profiles_level_notify on public.reward_profiles;
create trigger reward_profiles_level_notify after update of xp on public.reward_profiles
  for each row execute function public._notify_level_up();

-- ---------------------------------------------------------------------------
-- Following a hashtag
-- ---------------------------------------------------------------------------
create table if not exists public.tag_follows (
  user_id    uuid not null references auth.users (id) on delete cascade,
  tag        text not null check (tag ~ '^[a-z0-9_çğıöşü]{2,30}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, tag)
);
create index if not exists tag_follows_tag_idx on public.tag_follows (tag);
comment on table public.tag_follows is 'Hashtags a person follows. Each person reads, adds and removes only their own rows.';
alter table public.tag_follows enable row level security;
revoke all on public.tag_follows from public, anon, authenticated;
grant select, delete on public.tag_follows to authenticated;
grant insert (user_id, tag) on public.tag_follows to authenticated;
drop policy if exists tag_follows_select_own on public.tag_follows;
create policy tag_follows_select_own on public.tag_follows for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists tag_follows_insert_own on public.tag_follows;
create policy tag_follows_insert_own on public.tag_follows for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists tag_follows_delete_own on public.tag_follows;
create policy tag_follows_delete_own on public.tag_follows for delete to authenticated using (user_id = (select auth.uid()));

-- At most one notification per follower, tag and day, however many posts carry the tag.
create or replace function public._notify_tag_followers() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.posts; f record;
begin
  select * into p from public.posts where id = new.post_id;
  if not found or p.visibility <> 'public' or p.deleted_at is not null then return null; end if;
  for f in
    select t.user_id from public.tag_follows t
     where t.tag = new.tag and t.user_id <> p.author_id and not public.is_blocked_between(t.user_id, p.author_id)
       and not exists (select 1 from public.user_mutes u where u.muter_id = t.user_id and u.muted_id = p.author_id)
     limit 500
  loop
    perform public._notify(f.user_id, 'followed_tag_post',
      jsonb_build_object('sender_name', public._shown_name(p.author_id), 'tag', new.tag, 'post_id', p.id),
      'tag:' || new.tag || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD'));
  end loop;
  return null;
end;
$$;
drop trigger if exists post_hashtags_notify on public.post_hashtags;
create trigger post_hashtags_notify after insert on public.post_hashtags
  for each row execute function public._notify_tag_followers();

-- The numbers on a hashtag page: posts, different people, posts of the last 24 hours (only posts the caller may see).
create or replace function public.tag_stats(p_tag text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); tg text := lower(translate(coalesce(p_tag, ''), 'ÇĞİÖŞÜ', 'çğiöşü'));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if tg !~ '^[a-z0-9_çğıöşü]{2,30}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  return (
    select jsonb_build_object(
      'posts', count(*)::integer,
      'people', count(distinct p.author_id)::integer,
      'today', (count(*) filter (where p.created_at > now() - interval '24 hours'))::integer,
      'following', exists (select 1 from public.tag_follows t where t.user_id = me and t.tag = tg))
      from public.post_hashtags h join public.posts p on p.id = h.post_id
     where h.tag = tg and public._post_visible(p, me)
       and not exists (select 1 from public.user_mutes u where u.muter_id = me and u.muted_id = p.author_id));
end;
$$;
revoke execute on function public.tag_stats(text) from public, anon;
grant execute on function public.tag_stats(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Where a post was written ("12 dk · Plaj"): an optional venue type on the post
-- ---------------------------------------------------------------------------
alter table public.posts add column if not exists venue_id text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'posts_venue_id_ck') then
    alter table public.posts add constraint posts_venue_id_ck check (venue_id is null or venue_id ~ '^[a-z0-9][a-z0-9-]{1,63}$');
  end if;
end $$;

-- Only the author, only on a post that still exists. `create_post` keeps its signature; the app calls this right after it.
create or replace function public.set_post_venue(p_id uuid, p_venue text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); v text := nullif(btrim(coalesce(p_venue, '')), '');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if v is not null and v !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.posts set venue_id = v where id = p_id and author_id = me and deleted_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._post_json(p_id, me);
end;
$$;
revoke execute on function public.set_post_venue(uuid, text) from public, anon;
grant execute on function public.set_post_venue(uuid, text) to authenticated;

create or replace function public._post_json(pid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'author', public._person_json(p.author_id),
    'venue_id', p.venue_id,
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

revoke execute on function public._shown_name(uuid), public._notify_friendship(), public._notify_room_invite(),
  public._notify_level_up(), public._notify_tag_followers() from public, anon, authenticated;
