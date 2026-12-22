-- What the "Canlı" screens need that the database did not have (docs/design/canli/).
--   * live_venue_summary(): how many people are in each venue's rooms right now, and which of my friends.
--   * In-app notifications for a friend request, an accepted request, a room invite and a new level.
--   * Following a hashtag, and the three numbers on a hashtag page.
--   * search_users() also answers how many friends I share with each person.
--   * 3D rooms: a join code per room, a chat switch, the faces inside a room, favourite venues.
--   * Privacy: who may invite me, whether friends see where I am, whether search finds me.
--   * profile_stats(): friends, events, level and shared friends on a profile, and where a friend is now.
--   * A town on the profile (optional, at most 60 characters).
-- Additive only. Rollback: supabase/rollback/20261225000000_canli_design.down.sql

-- ---------------------------------------------------------------------------
-- Privacy: three more choices (the functions below read them)
-- ---------------------------------------------------------------------------
alter table public.user_privacy_settings
  add column if not exists allow_invites text not null default 'friends',
  add column if not exists show_location boolean not null default true,
  add column if not exists searchable boolean not null default true;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_privacy_settings_allow_invites_check') then
    alter table public.user_privacy_settings add constraint user_privacy_settings_allow_invites_check
      check (allow_invites in ('everyone', 'friends', 'nobody'));
  end if;
end $$;
grant insert (allow_invites, show_location, searchable), update (allow_invites, show_location, searchable)
  on public.user_privacy_settings to authenticated;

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
       and coalesce((select s.show_location from public.user_privacy_settings s where s.user_id = l.user_id), true)
     group by l.venue_id
  )
  select c.venue_id, c.people, coalesce(m.friends, '[]'::jsonb) from counts c left join mates m on m.venue_id = c.venue_id;
$$;
revoke execute on function public.live_venue_summary() from public, anon;
grant execute on function public.live_venue_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- Search: how many friends I share with each person found
-- ---------------------------------------------------------------------------
-- The same function as Phase 3 with one more column, so its return type has to be recreated. Older apps ignore the column.
drop function if exists public.search_users(text, integer);
create function public.search_users(term text, max_results integer default 20)
returns table (user_id uuid, username text, display_name text, avatar_url text, relation text, mutual integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  me      uuid := (select auth.uid());
  cleaned text := lower(btrim(regexp_replace(coalesce(term, ''), '^@+', '')));
  pattern text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(cleaned) < 2 or char_length(cleaned) > 40 then return; end if;
  -- Escape LIKE wildcards so "%" or "_" in the search are plain characters.
  pattern := replace(replace(replace(cleaned, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select p.id, p.username, p.display_name, p.avatar_url,
           case
             when f.status = 'accepted' then 'friends'
             when f.status = 'pending' and f.requester_id = me then 'outgoing'
             when f.status = 'pending' then 'incoming'
             else 'none'
           end,
           -- Counted only over my own friend list: how many of my friends are also theirs.
           (select count(*)::integer from public.friendships a
             where a.status = 'accepted' and me in (a.user_low, a.user_high)
               and p.id <> case when a.user_low = me then a.user_high else a.user_low end
               and public.are_friends(case when a.user_low = me then a.user_high else a.user_low end, p.id))
    from public.profiles p
    left join public.user_privacy_settings s on s.user_id = p.id
    left join public.friendships f on f.user_low = least(me, p.id) and f.user_high = greatest(me, p.id)
    where p.id <> me
      and coalesce(s.profile_visibility, 'friends') <> 'private'
      and (coalesce(s.searchable, true) or f.user_low is not null)
      and not public.is_blocked_between(p.id, me)
      and (p.username like pattern || '%' escape '\'
           or lower(coalesce(p.display_name, '')) like '%' || pattern || '%' escape '\')
    order by (p.username = cleaned) desc, p.username
    limit greatest(1, least(coalesce(max_results, 20), 50));
end;
$$;
revoke execute on function public.search_users(text, integer) from public, anon;
grant execute on function public.search_users(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3D rooms: join codes, chat switch, who is inside, favourite venues
-- ---------------------------------------------------------------------------
-- A six character code per room. The column is not granted to clients: members ask room_code().
alter table public.virtual_rooms add column if not exists code text;

create or replace function public._new_room_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   -- no O/0, I/1
  bytes bytea; c text;
begin
  loop
    bytes := extensions.gen_random_bytes(6);
    c := '';
    for i in 0..5 loop c := c || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1); end loop;
    exit when not exists (select 1 from public.virtual_rooms r where r.code = c);
  end loop;
  return c;
end;
$$;

create or replace function public._set_room_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.code := public._new_room_code();
  return new;
end;
$$;
drop trigger if exists virtual_rooms_code on public.virtual_rooms;
create trigger virtual_rooms_code before insert on public.virtual_rooms for each row execute function public._set_room_code();
do $$
declare r record;
begin
  for r in select id from public.virtual_rooms where code is null and status <> 'closed' loop
    update public.virtual_rooms set code = public._new_room_code() where id = r.id;
  end loop;
end $$;
create unique index if not exists virtual_rooms_code_idx on public.virtual_rooms (code);

-- The code is a key to the room. Anyone inside may pass on the code of a public room; the code of a restricted room is
-- for its host and moderators only, so a guest cannot widen who gets in.
create or replace function public.room_code(rid uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid and status <> 'closed';
  if not found or not public.in_room(rid, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.access <> 'public' and not public.is_room_staff(rid, me) then return null; end if;
  return r.code;
end;
$$;

insert into public.chat_limits (action, window_seconds, max_count) values ('join_code', 600, 20)
  on conflict (action) do nothing;

-- Turns a code into an invitation for the caller, then the normal join applies (capacity, bans, locks).
-- A wrong code is answered with null, not an error, so the attempt stays counted by the rate limit.
create or replace function public.redeem_room_code(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.virtual_rooms; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate('join_code');
  if char_length(c) <> 6 then return null; end if;
  select * into r from public.virtual_rooms where code = c and status <> 'closed';
  if not found or (r.host_id is not null and public.is_blocked_between(me, r.host_id)) then return null; end if;
  if exists (select 1 from public.room_bans b where b.room_id = r.id and b.user_id = me and (b.expires_at is null or b.expires_at > now())) then return null; end if;
  insert into public.room_invites (room_id, user_id, invited_by) values (r.id, me, null) on conflict do nothing;
  return r.id;
end;
$$;

-- "Room chat" switched off in a room's settings really stops messages.
create or replace function public._room_chat_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.virtual_rooms r where r.id = new.room_id and r.settings ->> 'chat' = 'false') then
    raise exception 'chat_off' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists room_messages_chat_guard on public.room_messages;
create trigger room_messages_chat_guard before insert on public.room_messages for each row execute function public._room_chat_guard();

-- The faces shown on a room card: up to six people of each room the caller may see, friends first.
create or replace function public.venue_room_faces(p_venue text)
returns table (room_id uuid, people jsonb)
language sql stable security definer set search_path = '' as $$
  with inside as (
    select p.room_id, pr.id, coalesce(pr.display_name, pr.username) as name, pr.avatar_url, p.joined_at,
           public.are_friends((select auth.uid()), pr.id) as friend,
           row_number() over (partition by p.room_id order by public.are_friends((select auth.uid()), pr.id) desc, p.joined_at) as n
      from public.virtual_rooms r
      join public.room_participants p on p.room_id = r.id
      join public.profiles pr on pr.id = p.user_id
     where (select auth.uid()) is not null and r.venue_id = p_venue and r.status <> 'closed'
       and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()
       and public.can_see_room(r.id) and not public.is_blocked_between((select auth.uid()), pr.id)
  )
  select i.room_id,
         jsonb_agg(jsonb_build_object('user_id', i.id, 'name', i.name, 'avatar_url', i.avatar_url, 'friend', i.friend) order by i.n)
    from inside i where i.n <= 6 group by i.room_id;
$$;

create table if not exists public.venue_favorites (
  user_id    uuid not null references auth.users (id) on delete cascade,
  venue_id   text not null check (venue_id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, venue_id)
);
comment on table public.venue_favorites is 'Venues a person marked as favourite. Each person reads, adds and removes only their own rows.';
alter table public.venue_favorites enable row level security;
revoke all on public.venue_favorites from public, anon, authenticated;
grant select, delete on public.venue_favorites to authenticated;
grant insert (user_id, venue_id) on public.venue_favorites to authenticated;
drop policy if exists venue_favorites_select_own on public.venue_favorites;
create policy venue_favorites_select_own on public.venue_favorites for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists venue_favorites_insert_own on public.venue_favorites;
create policy venue_favorites_insert_own on public.venue_favorites for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists venue_favorites_delete_own on public.venue_favorites;
create policy venue_favorites_delete_own on public.venue_favorites for delete to authenticated using (user_id = (select auth.uid()));

revoke execute on function public._new_room_code(), public._set_room_code(), public._room_chat_guard() from public, anon, authenticated;
revoke execute on function public.room_code(uuid), public.redeem_room_code(text), public.venue_room_faces(text) from public, anon;
grant execute on function public.room_code(uuid), public.redeem_room_code(text), public.venue_room_faces(text) to authenticated;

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
  if tg_op = 'INSERT' and new.status = 'pending' and public._notification_wanted(new.addressee_id, 'friend_requests') then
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
  if not public._notification_wanted(new.user_id, 'venue_invites') then return null; end if;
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

-- A tapped notification needs to know what it is about. The older writers put the event or community only in the
-- dedupe key, so it is copied into params here instead of redefining every writer.
create or replace function public._notify_targets() returns trigger
language plpgsql security definer set search_path = '' as $$
declare part text := split_part(new.dedupe_key, ':', 2); ref uuid; cid uuid;
begin
  if part !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return new; end if;
  ref := part::uuid;
  if left(new.type, 6) = 'event_' then
    new.params := new.params || jsonb_build_object('event_id', ref);
  elsif new.type in ('community_invite', 'muted_by_admin') then
    new.params := new.params || jsonb_build_object('community_id', ref);
  elsif new.type in ('community_join_request', 'community_request_approved', 'community_request_rejected') then
    select r.community_id into cid from public.community_join_requests r where r.id = ref;
    if cid is not null then new.params := new.params || jsonb_build_object('community_id', cid); end if;
  end if;
  return new;
end;
$$;
drop trigger if exists notification_events_targets on public.notification_events;
create trigger notification_events_targets before insert on public.notification_events
  for each row execute function public._notify_targets();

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

-- ---------------------------------------------------------------------------
-- A photo on a comment (the comment box has an attach button)
-- ---------------------------------------------------------------------------
alter table public.post_comments add column if not exists image jsonb;
alter table public.post_comments drop constraint if exists post_comments_image_ck;
alter table public.post_comments add constraint post_comments_image_ck check (image is null or jsonb_typeof(image) = 'object');

-- Commenters put a photo into their own folder under a post they can see.
create or replace function public.can_upload_comment_media(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select pid is not null and (select auth.uid()) is not null
     and not public.is_restricted((select auth.uid()), 'social')
     and exists (select 1 from public.posts p where p.id = pid and public._post_visible(p, (select auth.uid())));
$$;
revoke execute on function public.can_upload_comment_media(uuid) from public, anon;
grant execute on function public.can_upload_comment_media(uuid) to authenticated;

drop policy if exists "post-images_comment_insert" on storage.objects;
create policy "post-images_comment_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[2] = (select auth.uid())::text
              and public.can_upload_comment_media(public.try_uuid((storage.foldername(name))[1])));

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
    'image', case when c.deleted_at is null then c.image end,
    'like_count', c.like_count,
    'reply_count', c.reply_count,
    'liked_by_me', exists (select 1 from public.comment_likes l where l.comment_id = c.id and l.user_id = uid),
    'created_at', c.created_at,
    'edited_at', c.edited_at,
    'mine', coalesce(c.author_id = uid, false))
  from public.post_comments c where c.id = cid;
$$;

create or replace function public._comment_snapshot(cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('comment_id', c.id, 'post_id', c.post_id, 'parent_id', c.parent_id, 'author_id', c.author_id,
           'body', left(c.body, 1000), 'image', c.image, 'created_at', c.created_at)
  from public.post_comments c where c.id = cid;
$$;

-- The new argument has a default, so older app versions keep calling it with four.
drop function if exists public.add_comment(uuid, uuid, text, uuid);
create or replace function public.add_comment(p_id uuid, p_post_id uuid, p_body text, p_parent_id uuid default null,
                                              p_image jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me      uuid := (select auth.uid());
  txt     text := btrim(coalesce(p_body, ''));
  p       public.posts;
  ex      public.post_comments;
  parent  public.post_comments;
  answers uuid := null;
  pid     uuid := p_parent_id;
  img     jsonb := null;
  pth     text;
  mime    text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_id is null or p_post_id is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into ex from public.post_comments where id = p_id;
  if found then
    if ex.author_id is distinct from me then raise exception 'conflict' using errcode = 'P0001'; end if;
    return public._comment_json(p_id, me);
  end if;
  if (txt = '' and p_image is null) or char_length(txt) > coalesce(public._limit('post_comment_max_chars'), 1000) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select * into p from public.posts where id = p_post_id for update;
  if not found or not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');

  -- A photo must already be in my own folder under this post (the storage policy put it there).
  if p_image is not null then
    if jsonb_typeof(p_image) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    pth := p_image ->> 'path';
    mime := p_image ->> 'mime';
    if pth is null or pth not like p_post_id::text || '/' || me::text || '/%' or pth like '%..%'
       or coalesce(mime, '') not in ('image/jpeg', 'image/png', 'image/webp')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'post-images' and o.name = pth) then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
    img := jsonb_build_object('bucket', 'post-images', 'path', pth, 'mime', mime,
             'width', case when (p_image ->> 'width') ~ '^[0-9]{1,5}$' then (p_image ->> 'width')::integer end,
             'height', case when (p_image ->> 'height') ~ '^[0-9]{1,5}$' then (p_image ->> 'height')::integer end);
  end if;

  if pid is not null then
    select * into parent from public.post_comments where id = pid and post_id = p_post_id and deleted_at is null;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
    answers := parent.author_id;
    if parent.parent_id is not null then   -- a reply to a reply stays in the same thread
      pid := parent.parent_id;
      select * into parent from public.post_comments where id = pid;
    end if;
  end if;

  insert into public.post_comments (id, post_id, parent_id, author_id, reply_to_user_id, body, image)
  values (p_id, p_post_id, pid, me, answers, txt, img);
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
revoke execute on function public.add_comment(uuid, uuid, text, uuid, jsonb) from public, anon;
grant execute on function public.add_comment(uuid, uuid, text, uuid, jsonb) to authenticated;

create or replace function public.edit_comment(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); txt text := btrim(coalesce(p_body, '')); c public.post_comments;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id for update;
  if not found or c.deleted_at is not null or c.author_id is distinct from me then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  if (txt = '' and c.image is null) or char_length(txt) > coalesce(public._limit('post_comment_max_chars'), 1000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if txt <> c.body then update public.post_comments set body = txt, edited_at = now() where id = p_id; end if;
  return public._comment_json(p_id, me);
end;
$$;

create or replace function public.delete_comment(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.post_comments; p public.posts; allowed boolean; files jsonb := '[]'::jsonb;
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
  -- The author's phone removes the photo; anyone else's removal only hides it (storage lets you delete your own files).
  if c.author_id is not distinct from me and c.image is not null then
    files := jsonb_build_array(jsonb_build_object('bucket', c.image ->> 'bucket', 'path', c.image ->> 'path'));
  end if;
  update public.post_comments set deleted_at = now(), image = null, body = '', removed_by = case when c.author_id is distinct from me then me end where id = p_id;
  update public.posts set comment_count = greatest(0, comment_count - 1) where id = c.post_id;
  if c.parent_id is not null then update public.post_comments set reply_count = greatest(0, reply_count - 1) where id = c.parent_id; end if;
  if c.author_id is distinct from me and c.author_id is not null and p.community_id is not null and public._cm_can(p.community_id, me, 'moderate_messages') then
    perform public._mod_action(me, c.author_id, 'community', p.community_id, 'comment_remove', null, jsonb_build_object('comment_id', p_id, 'post_id', c.post_id));
    perform public._notify(c.author_id, 'content_removed', jsonb_build_object('kind', 'comment'), 'content_removed:comment:' || p_id::text);
  end if;
  return jsonb_build_object('ok', true, 'files', files);
end;
$$;

revoke execute on function public._shown_name(uuid), public._notify_friendship(), public._notify_room_invite(),
  public._notify_level_up(), public._notify_tag_followers(), public._notify_targets() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Events: the reminder bell, the scheduler for reminders, and how I relate to the people who are coming
-- ---------------------------------------------------------------------------
create table if not exists public.event_reminders (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  event_id   uuid not null references public.world_events(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index if not exists event_reminders_event_idx on public.event_reminders (event_id);
alter table public.event_reminders enable row level security;
revoke all on public.event_reminders from public, anon, authenticated;
grant select, insert, delete on public.event_reminders to authenticated;
drop policy if exists event_reminders_select_own on public.event_reminders;
create policy event_reminders_select_own on public.event_reminders for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists event_reminders_insert_own on public.event_reminders;
create policy event_reminders_insert_own on public.event_reminders for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_see_event(event_id));
drop policy if exists event_reminders_delete_own on public.event_reminders;
create policy event_reminders_delete_own on public.event_reminders for delete to authenticated using (user_id = (select auth.uid()));

-- The Phase 6 reminder writer, now also for people who rang the bell. Removed and blocked people get nothing.
create or replace function public.create_event_reminders()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r integer; kind text; lo interval; hi interval;
begin
  for kind, lo, hi in values ('evrem60', interval '15 minutes', interval '60 minutes'), ('evrem15', interval '0', interval '15 minutes') loop
    insert into public.notification_events (user_id, type, params, dedupe_key)
      select w.user_id, 'event_starting_soon',
             jsonb_build_object('event_title', e.title, 'minutes', greatest(1, ceil(extract(epoch from (e.starts_at - now())) / 60)::integer)),
             kind || ':' || e.id::text || ':' || w.user_id::text
        from public.world_events e
        cross join lateral (
          select p.user_id from public.world_event_participants p where p.event_id = e.id and p.status = 'going'
          union
          select m.user_id from public.event_reminders m
           where m.event_id = e.id and not public.is_blocked_between(m.user_id, e.owner_id)
             and not exists (select 1 from public.world_event_participants x where x.event_id = e.id and x.user_id = m.user_id and x.status in ('removed', 'blocked'))
        ) w
       where e.status in ('scheduled', 'preparing') and e.starts_at > now() + lo and e.starts_at <= now() + hi
         and public._notification_wanted(w.user_id, 'event_reminders')
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics r = row_count; n := n + r;
  end loop;
  return n;
end;
$$;
revoke execute on function public.create_event_reminders() from public, anon, authenticated;

-- Runs the writer every five minutes where pg_cron exists (Supabase has it; a plain local Postgres may not).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('socialhub-event-reminders', '*/5 * * * *', 'select public.create_event_reminders()');
  end if;
exception when others then
  raise warning 'event reminders are not scheduled: %', sqlerrm;
end $$;

-- For the list of who is coming: is each person my friend, is a request open, how many friends we share, are they new.
-- Only people that list_event_participants already shows me.
create or replace function public.event_people_meta(eid uuid)
returns table (user_id uuid, friend boolean, requested boolean, mutual integer, new_member boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return query
    select l.user_id,
           public.are_friends(me, l.user_id),
           exists (select 1 from public.friendships f where f.user_low = least(me, l.user_id) and f.user_high = greatest(me, l.user_id) and f.status = 'pending'),
           (select count(*)::integer from public.friendships a
             where a.status = 'accepted' and me in (a.user_low, a.user_high)
               and l.user_id <> case when a.user_low = me then a.user_high else a.user_low end
               and public.are_friends(case when a.user_low = me then a.user_high else a.user_low end, l.user_id)),
           p.created_at > now() - interval '30 days'
      from public.list_event_participants(eid, 200, 0) l
      join public.profiles p on p.id = l.user_id;
end;
$$;
revoke execute on function public.event_people_meta(uuid) from public, anon;
grant execute on function public.event_people_meta(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Friends: "people you may know", friends in common, group invite preview
-- ---------------------------------------------------------------------------
-- How many of MY friends are also friends of each person asked about. Counted over my own friend list only.
create or replace function public.mutual_friends(targets uuid[])
returns table (user_id uuid, mutual integer)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end as friend
      from public.friendships f
     where f.status = 'accepted' and (select auth.uid()) in (f.user_low, f.user_high)
  )
  select t.id, count(m.friend)::integer
    from unnest((targets)[1:100]) as t(id)
    left join mine m on m.friend <> t.id and public.are_friends(m.friend, t.id)
   where (select auth.uid()) is not null and t.id <> (select auth.uid()) and not public.is_blocked_between(t.id, (select auth.uid()))
   group by t.id;
$$;
revoke execute on function public.mutual_friends(uuid[]) from public, anon;
grant execute on function public.mutual_friends(uuid[]) to authenticated;

-- People with a reason to know each other: a friend in common, the same community, or the same room lately. Nobody who is
-- blocked, private, already a friend or asked, or who does not take requests.
create or replace function public.friend_suggestions(max_results integer default 8)
returns table (user_id uuid, username text, display_name text, avatar_url text, mutual integer, same_community boolean, met_venue text)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select case when f.user_low = me.id then f.user_high else f.user_low end as friend
      from public.friendships f, me where f.status = 'accepted' and me.id in (f.user_low, f.user_high)
  ),
  via_friends as (
    select case when f.user_low = m.friend then f.user_high else f.user_low end as id, count(*)::integer as mutual
      from mine m join public.friendships f on f.status = 'accepted' and m.friend in (f.user_low, f.user_high)
     group by 1
  ),
  via_community as (
    select distinct o.user_id as id
      from me
      join public.community_members a on a.user_id = me.id and a.status = 'active'
      join public.community_members o on o.community_id = a.community_id and o.status = 'active' and o.user_id <> me.id
  ),
  via_room as (
    select distinct on (o.user_id) o.user_id as id, r.venue_id
      from me
      join public.room_participants a on a.user_id = me.id and a.joined_at > now() - interval '30 days'
      join public.room_participants o on o.room_id = a.room_id and o.user_id <> me.id
      join public.virtual_rooms r on r.id = a.room_id
     order by o.user_id, a.joined_at desc
  ),
  candidates as (
    select id from via_friends union select id from via_community union select id from via_room
  )
  select p.id, p.username, p.display_name, p.avatar_url, coalesce(v.mutual, 0), c.id is not null, r.venue_id
    from candidates x
    cross join me
    join public.profiles p on p.id = x.id
    left join public.user_privacy_settings s on s.user_id = p.id
    left join via_friends v on v.id = p.id
    left join via_community c on c.id = p.id
    left join via_room r on r.id = p.id
   where me.id is not null and p.id <> me.id
     and coalesce(s.profile_visibility, 'friends') <> 'private'
     and coalesce(s.allow_friend_requests, true)
     and coalesce(s.searchable, true)
     and not public.is_blocked_between(p.id, me.id)
     and not exists (select 1 from public.friendships f where f.user_low = least(me.id, p.id) and f.user_high = greatest(me.id, p.id))
   order by coalesce(v.mutual, 0) desc, (r.venue_id is not null) desc, (c.id is not null) desc, p.username
   limit greatest(1, least(coalesce(max_results, 8), 20));
$$;
revoke execute on function public.friend_suggestions(integer) from public, anon;
grant execute on function public.friend_suggestions(integer) to authenticated;

-- What a group invite leads to, before joining: the name, how many are in it and up to three of them. It answers only a
-- link that would still work, consumes nothing and reads nothing for a blocked inviter.
create or replace function public.preview_group_invite(token text)
returns table (title text, members integer, sample jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); i public.group_invites; c public.conversations;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into i from public.group_invites g where g.token_hash = public._hash_token(coalesce(token, ''));
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if i.revoked_at is not null then raise exception 'invite_revoked' using errcode = 'P0001'; end if;
  if i.expires_at <= now() then raise exception 'invite_expired' using errcode = 'P0001'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'invite_used_up' using errcode = 'P0001'; end if;
  select * into c from public.conversations x where x.id = i.conversation_id;
  if c.closed_at is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  if i.created_by is not null and public.is_blocked_between(me, i.created_by) then raise exception 'blocked' using errcode = 'P0001'; end if;
  return query
    select c.title,
           (select count(*)::integer from public.conversation_members m where m.conversation_id = c.id and m.left_at is null),
           coalesce((select jsonb_agg(jsonb_build_object('user_id', s.id, 'name', s.name, 'avatar_url', s.avatar_url))
                       from (select p.id, coalesce(p.display_name, p.username) as name, p.avatar_url
                               from public.conversation_members m join public.profiles p on p.id = m.user_id
                              where m.conversation_id = c.id and m.left_at is null and not public.is_blocked_between(me, p.id)
                              order by (p.id = i.created_by) desc nulls last, m.joined_at
                              limit 3) s), '[]'::jsonb);
end;
$$;
revoke execute on function public.preview_group_invite(text) from public, anon;
grant execute on function public.preview_group_invite(text) to authenticated;

-- What each channel of a community shows in its list: the last message and how much of it I have not read. Only the
-- channels I may open are returned, and nothing from somebody I blocked (or who blocked me).
create or replace function public.community_channel_previews(cid uuid)
returns table (channel_id uuid, sender_name text, content text, message_type text, unread integer, images integer)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, null);
  return query
    select ch.id, coalesce(p.display_name, p.username), left(l.content, 120), l.type,
           (select count(*)::integer from (select 1 from public.messages m
                                            where m.conversation_id = ch.conversation_id and m.seq > coalesce(s.last_read_seq, 0)
                                              and m.deleted_at is null and m.type <> 'system' and m.sender_id is distinct from me
                                              and (m.sender_id is null or not public.is_blocked_between(me, m.sender_id))
                                            limit 99) u),
           (select count(*)::integer from (select 1 from public.messages m
                                            where m.conversation_id = ch.conversation_id and m.seq > coalesce(s.last_read_seq, 0)
                                              and m.deleted_at is null and m.type = 'image' and m.sender_id is distinct from me
                                              and (m.sender_id is null or not public.is_blocked_between(me, m.sender_id))
                                            limit 99) i)
      from public.community_channels ch
      left join public.conversation_user_state s on s.conversation_id = ch.conversation_id and s.user_id = me
      left join lateral (select m.sender_id, m.content, m.type from public.messages m
                          where m.conversation_id = ch.conversation_id and m.deleted_at is null and m.type <> 'system'
                            and (m.sender_id is null or not public.is_blocked_between(me, m.sender_id))
                          order by m.seq desc limit 1) l on true
      left join public.profiles p on p.id = l.sender_id
     where ch.community_id = cid and public._can_access_channel(ch.id, me);
end;
$$;
revoke execute on function public.community_channel_previews(uuid) from public, anon;
grant execute on function public.community_channel_previews(uuid) to authenticated;

-- ============================================================ games: room chat, Okey ranking, quick-match waiting time

-- A short chat that lives with a game room (lobby and match). Text only, no files. Clients have no table access: they read and
-- write through the two functions below, which only answer people who are joined to the room right now.
create table if not exists public.game_room_messages (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references public.game_rooms (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 300),
  client_id  uuid not null,
  created_at timestamptz not null default now(),
  unique (room_id, user_id, client_id)
);
create index if not exists game_room_messages_room_idx on public.game_room_messages (room_id, id);
alter table public.game_room_messages enable row level security;
revoke all on public.game_room_messages from anon, authenticated;

insert into public.chat_limits (action, max_count, window_seconds, note)
values ('game_chat', 20, 60, 'messages in a game room chat per user per minute')
on conflict (action) do nothing;

-- The same restriction guard as every other place a person writes (Phase 9).
drop trigger if exists game_room_messages_p9_enforce on public.game_room_messages;
create trigger game_room_messages_p9_enforce before insert on public.game_room_messages
  for each row execute function public._enforce_restriction('chat', '', 'user_id');

create or replace function public.game_room_chat(room uuid, after_id bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'user', public._game_profile(x.user_id), 'user_id', x.user_id,
                                                       'body', x.body, 'created_at', x.created_at, 'mine', x.user_id = me) order by x.id), '[]'::jsonb)
    from (select m.* from public.game_room_messages m
           where m.room_id = room and m.id > coalesce(after_id, 0)
             and (m.user_id = me or not public.is_blocked_between(me, m.user_id))
           order by m.id desc limit 100) x);
end;
$$;
revoke execute on function public.game_room_chat(uuid, bigint) from public, anon;
grant execute on function public.game_room_chat(uuid, bigint) to authenticated;

create or replace function public.game_room_say(room uuid, body text, client_id uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me  uuid := public._game_me();
  txt text := btrim(coalesce(body, ''));
  mid bigint;
begin
  if client_id is null or char_length(txt) not between 1 and 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select m.id into mid from public.game_room_messages m where m.room_id = room and m.user_id = me and m.client_id = client_id;
  if mid is not null then return mid; end if;
  perform public._check_rate('game_chat');
  insert into public.game_room_messages (room_id, user_id, body, client_id) values (room, me, txt, client_id) returning id into mid;
  perform public._game_emit(room, 'chat');
  return mid;
end;
$$;
revoke execute on function public.game_room_say(uuid, text, uuid) from public, anon;
grant execute on function public.game_room_say(uuid, text, uuid) to authenticated;

-- How long quick match took to seat people, per game, over the last week. Games with no match yet are absent.
create or replace function public.game_match_wait() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.game_id, x.seconds), '{}'::jsonb) from (
    select q.game_id, greatest(1, round(avg(extract(epoch from (q.matched_at - q.queued_at))))::int) as seconds
      from public.game_matchmaking_queue q
     where q.status = 'matched' and q.matched_at is not null and q.queued_at > now() - interval '7 days'
     group by q.game_id) x;
$$;
revoke execute on function public.game_match_wait() from public, anon;
grant execute on function public.game_match_wait() to authenticated;

-- Okey ranking by games won. Only finished tables where all four seats were people count (a table with computer players
-- would let a ranking be farmed). Same row shape as game_leaderboard.
create or replace function public.okey_leaderboard(period text default 'all', scope text default 'global', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz := case period when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
begin
  if period not in ('all', 'week', 'month') or scope not in ('global', 'friends') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', t.rk, 'user', public._game_profile(t.user_id), 'user_id', t.user_id,
                                                       'total_score', t.wins, 'wins', t.wins, 'games', t.games, 'is_me', t.user_id = me) order by t.rk, t.user_id), '[]'::jsonb)
    from (
      select p.user_id, count(*) filter (where p.won)::int as wins, count(*)::int as games,
             rank() over (order by count(*) filter (where p.won) desc, count(*) asc) as rk
        from public.okey_game_players p join public.okey_games g on g.id = p.game_id
       where g.complete and not g.with_bots and p.user_id is not null and g.ended_at >= since
         and (p.user_id = me or not public.is_blocked_between(me, p.user_id))
         and (scope = 'global' or p.user_id = me or public.are_friends(me, p.user_id))
       group by p.user_id
       order by wins desc, games asc
       limit greatest(1, least(coalesce(lim, 50), 100))
    ) t);
end;
$$;
revoke execute on function public.okey_leaderboard(text, text, integer) from public, anon;
grant execute on function public.okey_leaderboard(text, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Notification choices: "push" is the master switch, then one key per kind. A missing key means "yes".
-- ---------------------------------------------------------------------------
create or replace function public._notification_wanted(uid uuid, kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce((s.notification_preferences ->> 'push')::boolean, true)
                      and coalesce((s.notification_preferences ->> kind)::boolean, true)
                     from public.user_settings s where s.user_id = uid), true);
$$;
revoke execute on function public._notification_wanted(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- "Who may invite me": applies to room and event invitations. A blocked invitation is dropped without saying so,
-- so the setting cannot be probed. Joining something myself is not an invitation.
-- ---------------------------------------------------------------------------
create or replace function public._may_invite(inviter uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select inviter is null or inviter = target
      or case coalesce((select s.allow_invites from public.user_privacy_settings s where s.user_id = target), 'friends')
           when 'everyone' then true
           when 'friends' then public.are_friends(inviter, target)
           else false
         end;
$$;

create or replace function public._guard_room_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public._may_invite(new.invited_by, new.user_id) then return new; end if;
  -- Someone who joined the room's event themselves gets the key to its room.
  if exists (select 1 from public.world_event_participants p join public.world_events e on e.id = p.event_id
              where e.room_id = new.room_id and p.user_id = new.user_id and p.status in ('going', 'waitlisted', 'requested')) then
    return new;
  end if;
  return null;
end;
$$;
drop trigger if exists room_invites_privacy on public.room_invites;
create trigger room_invites_privacy before insert on public.room_invites
  for each row execute function public._guard_room_invite();

create or replace function public._guard_event_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'invited' and not public._may_invite(new.invited_by, new.user_id) then return null; end if;
  return new;
end;
$$;
drop trigger if exists world_event_participants_privacy on public.world_event_participants;
create trigger world_event_participants_privacy before insert on public.world_event_participants
  for each row execute function public._guard_event_invite();
revoke execute on function public._may_invite(uuid, uuid), public._guard_room_invite(), public._guard_event_invite()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The numbers on a profile. Null when the caller may not see that profile.
-- ---------------------------------------------------------------------------
create or replace function public.profile_stats(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); here_venue text; here_room uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.can_view_profile(target) then return null; end if;
  if target <> me and public.are_friends(me, target) and public.can_see_presence(target)
     and coalesce((select s.show_location from public.user_privacy_settings s where s.user_id = target), true) then
    select r.venue_id, r.id into here_venue, here_room
      from public.room_participants p join public.virtual_rooms r on r.id = p.room_id
     where p.user_id = target and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()
       and r.status <> 'closed' and public.can_see_room(r.id)
     order by p.last_seen_at desc limit 1;
  end if;
  return jsonb_build_object(
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and target in (f.user_low, f.user_high)),
    'events', (select count(*) from public.world_event_participants p join public.world_events e on e.id = p.event_id
                where p.user_id = target and p.status = 'going' and e.status not in ('draft', 'cancelled')),
    'level', public._reward_level(coalesce((select w.xp from public.reward_profiles w where w.user_id = target), 0)),
    'mutual', case when target = me then 0 else
       (select count(*) from public.friendships a
         where a.status = 'accepted' and me in (a.user_low, a.user_high)
           and target <> case when a.user_low = me then a.user_high else a.user_low end
           and public.are_friends(case when a.user_low = me then a.user_high else a.user_low end, target)) end,
    'venue_id', here_venue,
    'room_id', here_room);
end;
$$;
revoke execute on function public.profile_stats(uuid) from public, anon;
grant execute on function public.profile_stats(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profile: an optional town. Seen by whoever may see the profile (the same row policy), written only by its owner.
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists city text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_city_length') then
    alter table public.profiles add constraint profiles_city_length check (city is null or char_length(city) between 1 and 60);
  end if;
end $$;
grant insert (city), update (city) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Rewards: the wallet names who a gift went to, and a received gift can be accepted one at a time.
-- ---------------------------------------------------------------------------
create or replace function public.wallet_history(lim integer default 30, before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 30), 100));
  rows jsonb;
  w public.wallets;
begin
  select * into w from public.wallets where user_id = me;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'amount', t.amount, 'balance_after', t.balance_after, 'type', t.type,
                                               'game_id', t.source_game_id,
                                               'detail', case when t.type = 'gift' and t.detail ? 'to' then
                                                 t.detail || jsonb_build_object('to_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = (t.detail->>'to')::uuid))
                                                 else t.detail end, 'created_at', t.created_at) order by t.id desc), '[]'::jsonb)
    into rows
  from (select * from public.wallet_transactions x where x.user_id = me and (before is null or x.id < before) order by x.id desc limit n) t;
  return jsonb_build_object('balance', coalesce(w.balance, 0), 'total_earned', coalesce(w.total_earned, 0), 'total_spent', coalesce(w.total_spent, 0),
                            'entries', rows,
                            'next_before', case when jsonb_array_length(rows) = n then (rows->(n - 1)->>'id')::bigint end);
end;
$$;

-- Accept one received gift (it was already paid for by the sender): it stops being "waiting". Only its recipient can.
create or replace function public.gift_accept(sender uuid, gift_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.user_gifts g set seen_at = now()
   where g.sender_id = gift_accept.sender and g.id = gift_accept.gift_request and g.recipient_id = public._game_me() and g.seen_at is null;
end;
$$;
revoke all on function public.gift_accept(uuid, uuid) from public, anon;
grant execute on function public.gift_accept(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Safety: a mute can end by itself. Expired mutes are cleared every five minutes (pg_cron), so everything that reads
-- user_mutes keeps working unchanged; the two answers to the muter skip an expired one straight away.
-- ---------------------------------------------------------------------------
alter table public.user_mutes add column if not exists expires_at timestamptz;

drop function if exists public.mute_person(uuid);
create or replace function public.mute_person(target uuid, days integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if target is null or target = me or not exists (select 1 from public.profiles p where p.id = target) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if days is not null and days not between 1 and 365 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('mute_person');
  insert into public.user_mutes (muter_id, muted_id, expires_at) values (me, target, now() + make_interval(days => days))
  on conflict (muter_id, muted_id) do update set expires_at = excluded.expires_at, created_at = now();
end;
$$;
revoke execute on function public.mute_person(uuid, integer) from public, anon;
grant execute on function public.mute_person(uuid, integer) to authenticated;

create or replace function public.list_muted_people() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._person_json(u.muted_id) || jsonb_build_object('muted_at', u.created_at, 'expires_at', u.expires_at) order by u.created_at desc), '[]'::jsonb)
    from public.user_mutes u where u.muter_id = (select auth.uid()) and (u.expires_at is null or u.expires_at > now());
$$;

create or replace function public.is_muted_by_me(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_mutes u where u.muter_id = (select auth.uid()) and u.muted_id = target and (u.expires_at is null or u.expires_at > now()));
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('socialhub-expired-mutes', '*/5 * * * *', 'delete from public.user_mutes where expires_at < now()');
  end if;
exception when others then
  raise warning 'expired mutes are not cleared on a schedule: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- Staff panel: a third, read-mostly role "support" (below moderator: sees the dashboard, accounts, reports and the team, and
-- may leave a note on a report; it can never act), and the numbers the new panel shows.
-- The functions below are the Phase 9 ones; only the gate and the added fields differ.
-- ---------------------------------------------------------------------------
alter table public.platform_staff drop constraint if exists platform_staff_role_check;
alter table public.platform_staff add constraint platform_staff_role_check check (role in ('admin', 'moderator', 'support'));

create or replace function public._staff_rank(r text) returns integer
language sql immutable set search_path = '' as $$
  select case r when 'admin' then 3 when 'moderator' then 2 when 'support' then 1 else 0 end;
$$;

create or replace function public.admin_dashboard() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('support');
begin
  if role is null then return public._deny('admin_dashboard', 'support'); end if;
  perform public._security_scan(false);
  return jsonb_build_object(
    'role', role,
    'users_inside', (select count(distinct p.user_id) from public.room_participants p where p.left_at is null),
    'users_total', (select count(*) from public.profiles),
    'users_active_24h', (select count(*) from public.user_presence p where p.last_seen_at > now() - interval '1 day'),
    'users_new_7d', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
    'users_suspended', (select count(distinct r.user_id) from public.user_restrictions r where r.kind = 'suspended' and r.revoked_at is null
                          and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())),
    'users_restricted', (select count(distinct r.user_id) from public.user_restrictions r where r.kind <> 'suspended' and r.revoked_at is null
                          and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())),
    'reports_pending', (select count(*) from public.user_reports r where r.status = 'pending'),
    'reports_in_review', (select count(*) from public.user_reports r where r.status = 'under_review'),
    'reports_escalated', (select count(*) from public.user_reports r where r.status = 'escalated'),
    'appeals_pending', (select count(*) from public.moderation_appeals a where a.status = 'pending'),
    'communities_active', (select count(*) from public.communities c where c.closed_at is null),
    'rooms_active', (select count(*) from public.virtual_rooms r where r.status <> 'closed'
                       and exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null)),
    'events_active', (select count(*) from public.world_events e where e.status = 'live'),
    'security_open', (select count(*) from public.security_events s where s.status in ('open', 'investigating')),
    'security_high', (select count(*) from public.security_events s where s.status in ('open', 'investigating') and s.severity in ('high', 'critical')),
    'actions_24h', (select count(*) from public.moderation_actions a where a.created_at > now() - interval '1 day'),
    'generated_at', now());
end;
$$;

create or replace function public.admin_search_users(q text default null, status_filter text default null, lim integer default 30,
                                                     before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('support'); term text := lower(btrim(coalesce(q, '')));
begin
  if role is null then return public._deny('admin_search_users', 'support'); end if;
  if char_length(term) > 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select public._person_json(p.id) || jsonb_build_object('created_at', p.created_at, 'status', public._user_status(p.id),
             'staff_role', public._staff_role(p.id),
             'open_reports', (select count(*) from public.user_reports r where r.target_user_id = p.id and r.status in ('pending', 'under_review', 'escalated'))) as x
      from public.profiles p
     where (term = '' or strpos(lower(p.username), term) > 0 or strpos(lower(coalesce(p.display_name, '')), term) > 0 or p.id::text = term
            -- a whole e-mail address finds its account (never a part of one, and the address is not returned)
            or (strpos(term, '@') > 1 and exists (select 1 from auth.users u where u.id = p.id and lower(u.email) = term)))
       and (before_created is null or p.created_at < before_created)
       and (status_filter is null or public._user_status(p.id) = status_filter)
     order by p.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_user_detail(uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('support');
begin
  if role is null then return public._deny('admin_user_detail', 'support'); end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._audit(me, 'user_view', 'user', uid::text);
  return jsonb_build_object(
    'person', public._person_json(uid),
    'bio', (select p.bio from public.profiles p where p.id = uid),
    'created_at', (select p.created_at from public.profiles p where p.id = uid),
    'last_seen_at', (select pr.last_seen_at from public.user_presence pr where pr.user_id = uid),
    'status', public._user_status(uid),
    'staff_role', public._staff_role(uid),
    'restrictions', coalesce((select jsonb_agg(public._restriction_json(r, true) order by r.created_at desc) from public.user_restrictions r where r.user_id = uid), '[]'::jsonb),
    'reports_against', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
        select jsonb_build_object('id', r.id, 'target_kind', r.target_kind, 'reason_id', r.reason_id, 'status', r.status, 'priority', r.priority, 'created_at', r.created_at) x
          from public.user_reports r where r.target_user_id = uid order by r.created_at desc limit 50) s), '[]'::jsonb),
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and uid in (f.user_low, f.user_high)),
    'reports_by', (select count(*) from public.user_reports r where r.reporter_id = uid),
    'actions', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', a.id, 'scope', a.scope, 'scope_id', a.scope_id, 'action', a.action, 'reason', a.reason, 'actor', public._person_json(a.actor_id), 'created_at', a.created_at) x
          from public.moderation_actions a where a.target_user_id = uid order by a.id desc limit 50) s), '[]'::jsonb),
    'security_events', (select count(*) from public.security_events s where s.user_id = uid),
    'wallet', case when to_regclass('public.wallets') is not null then
        (select to_jsonb(w) - 'user_id' from public.wallets w where w.user_id = uid) end);
end;
$$;

create or replace function public.admin_list_reports(status_filter text default 'open', kind_filter text default null, assigned text default 'any',
                                                     lim integer default 30, before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('support');
begin
  if role is null then return public._deny('admin_list_reports', 'support'); end if;
  return coalesce((select jsonb_agg(x order by o) from (
    select public._report_row_json(r) as x, row_number() over (order by r.created_at desc) as o
      from public.user_reports r
     where (case coalesce(status_filter, 'open')
              when 'open' then r.status in ('pending', 'under_review', 'escalated')
              when 'all' then true
              else r.status = status_filter end)
       and (kind_filter is null or r.target_kind = kind_filter)
       and (case coalesce(assigned, 'any') when 'me' then r.assigned_to = me when 'none' then r.assigned_to is null else true end)
       and (before_created is null or r.created_at < before_created)
     order by r.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_report_detail(report_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('support'); r public.user_reports;
begin
  if role is null then return public._deny('admin_report_detail', 'support'); end if;
  select * into r from public.user_reports x where x.id = report_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._audit(me, 'report_view', 'report', r.id::text);
  return public._report_row_json(r) || jsonb_build_object(
    'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'ref_id', e.ref_id, 'snapshot', e.snapshot, 'created_at', e.created_at) order by e.created_at)
                            from public.report_evidence e where e.report_id = r.id), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'author', public._person_json(n.author_id), 'body', n.body, 'created_at', n.created_at) order by n.created_at)
                         from public.report_notes n where n.report_id = r.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'actor', public._person_json(l.actor_id), 'detail', l.detail, 'created_at', l.created_at) order by l.id)
                           from public.admin_audit_log l where l.resource_kind = 'report' and l.resource_id = r.id::text and l.action <> 'report_view'), '[]'::jsonb),
    'target_status', case when r.target_user_id is not null then public._user_status(r.target_user_id) end);
end;
$$;

create or replace function public.admin_add_report_note(report_id uuid, body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('support'); nid uuid; b text := btrim(coalesce(body, ''));
begin
  if role is null then return public._deny('admin_add_report_note', 'support'); end if;
  if char_length(b) not between 1 and 2000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.user_reports r where r.id = report_id) then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.report_notes (report_id, author_id, body) values (report_id, me, b) returning id into nid;
  update public.user_reports set updated_at = now() where id = report_id;
  perform public._audit(me, 'report_note', 'report', report_id::text, jsonb_build_object('note_id', nid));
  return jsonb_build_object('id', nid);
end;
$$;

create or replace function public.admin_list_staff() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('support');
begin
  if role is null then return public._deny('admin_list_staff', 'support'); end if;
  return coalesce((select jsonb_agg(public._person_json(s.user_id) || jsonb_build_object('role', s.role, 'since', s.created_at) order by s.role, s.created_at)
                     from public.platform_staff s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_staff_role(uid uuid, new_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('admin'); old text;
begin
  if role is null then return public._deny('admin_set_staff_role', 'admin'); end if;
  if uid = me then return public._deny('admin_set_staff_role:self', 'other_user'); end if;
  if new_role is not null and new_role not in ('admin', 'moderator', 'support') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if new_role is not null and public.is_restricted(uid, 'suspended') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  old := public._staff_role(uid);
  if new_role is null then delete from public.platform_staff where user_id = uid;
  else
    insert into public.platform_staff (user_id, role, granted_by) values (uid, new_role, me)
    on conflict (user_id) do update set role = excluded.role, granted_by = me, updated_at = now();
  end if;
  perform public._audit(me, 'staff_role', 'user', uid::text, jsonb_build_object('from', old, 'to', new_role));
  perform public._security_event('role_change', 'medium', uid, 'user', uid::text, jsonb_build_object('from', old, 'to', new_role, 'actor', me));
  return jsonb_build_object('ok', true, 'role', new_role);
end;
$$;

create or replace function public.admin_economy_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_economy_overview', 'moderator'); end if;
  if to_regclass('public.wallets') is null then return jsonb_build_object('available', false); end if;
  return jsonb_build_object('available', true,
    'coins_in_circulation', (select coalesce(sum(w.balance), 0) from public.wallets w),
    'wallets', (select count(*) from public.wallets),
    'items', (select count(*) from public.game_items i where i.is_active),
    'tx_24h', (select count(*) from public.wallet_transactions t where t.created_at > now() - interval '1 day'),
    'earned_24h', (select coalesce(sum(t.amount), 0) from public.wallet_transactions t where t.amount > 0 and t.created_at > now() - interval '1 day'),
    'spent_24h', (select coalesce(-sum(t.amount), 0) from public.wallet_transactions t where t.amount < 0 and t.created_at > now() - interval '1 day'),
    'gifts_24h', (select count(*) from public.user_gifts g where g.created_at > now() - interval '1 day'),
    'admin_adjustments_30d', (select count(*) from public.wallet_transactions t where t.type = 'admin_adjustment' and t.created_at > now() - interval '30 days'),
    'flags_7d', (select count(*) from public.economy_flags f where f.created_at > now() - interval '7 days'),
    'top_earners_24h', coalesce((select jsonb_agg(x order by (x ->> 'earned')::bigint desc) from (
        select public._person_json(t.user_id) || jsonb_build_object('earned', sum(t.amount)) as x
          from public.wallet_transactions t where t.amount > 0 and t.created_at > now() - interval '1 day' and t.type <> 'admin_adjustment'
         group by t.user_id order by sum(t.amount) desc limit 10) s), '[]'::jsonb),
    'recent_flags', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', f.id, 'kind', f.kind, 'game_id', f.game_id, 'day', f.day, 'detail', f.detail, 'user', public._person_json(f.user_id)) as x
          from public.economy_flags f order by f.id desc limit 20) s), '[]'::jsonb));
end;
$$;

create or replace function public.admin_list_audit(action_filter text default null, actor uuid default null, lim integer default 50, before_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
begin
  if role is null then return public._deny('admin_list_audit', 'admin'); end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', l.id, 'action', l.action, 'actor', public._person_json(l.actor_id), 'resource_kind', l.resource_kind,
                              'resource_id', l.resource_id, 'detail', l.detail,
                              'target', case when l.resource_kind = 'user' and l.resource_id ~ '^[0-9a-f-]{36}$' then public._person_json(l.resource_id::uuid) end, 'created_at', l.created_at) as x
      from public.admin_audit_log l
     where (action_filter is null or left(l.action, char_length(action_filter)) = action_filter) and (actor is null or l.actor_id = actor)
       and (before_id is null or l.id < before_id)
     order by l.id desc limit least(greatest(coalesce(lim, 50), 1), 100)) s), '[]'::jsonb);
end;
$$;

-- What each game pays, as it is set now. Read-only: a change is a new version row in a migration.
create or replace function public.admin_list_reward_configs() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_reward_configs', 'moderator'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('game_id', c.game_id, 'version', c.version, 'eligible', c.eligible,
             'participation_xp', c.participation_xp, 'win_xp', c.win_xp, 'coin_participation', c.coin_participation, 'coin_win', c.coin_win,
             'daily_coin_cap', c.daily_coin_cap) order by c.game_id)
           from public.game_reward_configs c where c.is_active), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_list_reward_configs() from public, anon;
grant execute on function public.admin_list_reward_configs() to authenticated;

