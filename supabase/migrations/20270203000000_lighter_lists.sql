-- Lighter lists: long lists in pages, and after a change only what changed (docs/DATA-USE.md).
--
-- Only new functions next to the old ones; no table, no data and no policy changes. The app uses the old functions until these exist, and
-- an app from before keeps working. Every function checks the caller itself (auth.uid()) and returns nothing the old one would not have.
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20270203000000_lighter_lists.down.sql.

-- ---------------------------------------------------------------------------
-- 1. Chats
-- ---------------------------------------------------------------------------

-- The rows of list_conversations (20270123000000) for some of my chats. Internal: the caller has chosen the chats, membership is checked again here.
create or replace function public._conversation_rows(me uuid, ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(q)::jsonb order by q.is_pinned desc, q.sort_at desc, q.id desc), '[]'::jsonb) from (
    select c.id, c.type,
           case when c.type = 'direct' then coalesce(o.display_name, o.username) else c.title end as title,
           case when c.type = 'direct' then o.avatar_url else null end as other_avatar_url,
           c.avatar_path, c.max_members,
           o.id as other_user_id, o.username as other_username,
           (select count(*) from public.conversation_members x where x.conversation_id = c.id and x.left_at is null) as member_count,
           c.last_message_id, c.last_message_seq, c.last_message_at, c.last_message_type, c.last_message_preview, c.last_message_sender,
           case when c.type = 'group' then (select coalesce(p.display_name, p.username) from public.profiles p where p.id = c.last_message_sender) end as last_message_sender_name,
           coalesce(s.unread_count, 0) as unread_count, coalesce(s.is_muted, false) as is_muted, coalesce(s.is_pinned, false) as is_pinned,
           s.archived_at, s.last_read_seq,
           (c.type = 'direct' and public.is_blocked_between(me, o.id)) as blocked,
           (select pr.last_seen_at from public.user_presence pr where pr.user_id = o.id and public.can_see_presence(o.id)) as other_last_seen,
           mm.role as my_role,
           coalesce(c.last_message_at, c.created_at) as sort_at
      from public.conversation_members mm
      join public.conversations c on c.id = mm.conversation_id
      left join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
      left join lateral (select p.id, p.username, p.display_name, p.avatar_url
                           from public.conversation_members om join public.profiles p on p.id = om.user_id
                          where c.type = 'direct' and om.conversation_id = c.id and om.user_id <> me limit 1) o on true
     where mm.user_id = me and mm.left_at is null and c.closed_at is null and c.type in ('direct', 'group') and c.id = any (ids)) q;
$$;

-- One page of my chats, the pinned ones first, then the newest. `filter`: all, unread, direct, groups (these four without the archived ones)
-- or archived. `search` looks in the name and the last message. The cursor is the last row shown (pinned, sort_at, id).
create or replace function public.conversation_page(filter text default 'all', search text default null, lim integer default 30,
                                                    after_pinned boolean default null, after_at timestamptz default null, after_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  term text := nullif(lower(btrim(left(coalesce(search, ''), 60))), '');
  size integer := greatest(1, least(coalesce(lim, 30), 60));
  ids uuid[];
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if filter is null or filter not in ('all', 'unread', 'direct', 'groups', 'archived') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select coalesce(array_agg(x.id), '{}') into ids from (
    select c.id
      from public.conversation_members mm
      join public.conversations c on c.id = mm.conversation_id
      left join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
     where mm.user_id = me and mm.left_at is null and c.closed_at is null and c.type in ('direct', 'group')
       and (filter = 'archived') = (s.archived_at is not null)
       and (filter in ('all', 'archived') or (filter = 'unread' and s.unread_count > 0) or (filter = 'direct' and c.type = 'direct') or (filter = 'groups' and c.type = 'group'))
       and (after_id is null or (coalesce(s.is_pinned, false), coalesce(c.last_message_at, c.created_at), c.id) < (coalesce(after_pinned, false), after_at, after_id))
       and (term is null
            or position(term in lower(coalesce(c.last_message_preview, ''))) > 0
            or (c.type = 'group' and position(term in lower(c.title)) > 0)
            or (c.type = 'direct' and exists (select 1 from public.conversation_members om join public.profiles p on p.id = om.user_id
                                               where om.conversation_id = c.id and om.user_id <> me
                                                 and (position(term in lower(coalesce(p.display_name, ''))) > 0 or position(term in p.username) > 0))))
     order by coalesce(s.is_pinned, false) desc, coalesce(c.last_message_at, c.created_at) desc, c.id desc
     limit size + 1) x;
  -- one more than asked for says whether there is a next page
  return jsonb_build_object('at', now(), 'more', cardinality(ids) > size,
    'items', (select coalesce(jsonb_agg(e.v order by e.n), '[]'::jsonb) from jsonb_array_elements(public._conversation_rows(me, ids)) with ordinality e(v, n) where e.n <= size));
end;
$$;

-- Only these chats, or only the ones that changed since a moment (after the phone was away). `gone`: chats I am no longer in.
create or replace function public.conversation_changes(ids uuid[] default null, since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  wanted uuid[];
  found_rows jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if ids is null and since is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if ids is not null then
    wanted := ids[1:60];
  else
    select coalesce(array_agg(x.id), '{}') into wanted from (
      select c.id
        from public.conversation_members mm
        join public.conversations c on c.id = mm.conversation_id and c.type in ('direct', 'group')
        left join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
       where mm.user_id = me and greatest(c.updated_at, s.updated_at, mm.joined_at, mm.left_at, c.closed_at) > since
       order by greatest(c.updated_at, s.updated_at, mm.joined_at, mm.left_at, c.closed_at) desc
       limit 61) x;
  end if;
  -- more than a page changed: the list is read from the start instead
  if cardinality(wanted) > 60 then return jsonb_build_object('at', now(), 'too_many', true, 'items', '[]'::jsonb, 'gone', '[]'::jsonb); end if;
  found_rows := public._conversation_rows(me, wanted);
  return jsonb_build_object('at', now(), 'too_many', false, 'items', found_rows,
    'gone', (select coalesce(jsonb_agg(w), '[]'::jsonb) from unnest(wanted) w where not exists (select 1 from jsonb_array_elements(found_rows) e where (e ->> 'id')::uuid = w)));
end;
$$;

-- get_receipts for some people only: after a "read" hint only that person's pointers are asked for. Same privacy rules.
create or replace function public.get_receipts_of(cid uuid, people uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mine boolean;
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  mine := coalesce((select s.show_read_receipts from public.user_privacy_settings s where s.user_id = me), true);
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id,
            'last_delivered_seq', s.last_delivered_seq,
            'last_read_seq', case when mine and coalesce(p.show_read_receipts, true) then s.last_read_seq end))
       from public.conversation_user_state s
       join public.conversation_members m on m.conversation_id = s.conversation_id and m.user_id = s.user_id and m.left_at is null
       left join public.user_privacy_settings p on p.user_id = s.user_id
      where s.conversation_id = cid and s.user_id <> me and s.user_id = any (people[1:100])), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. "Only if it changed": the phone says which answer it has (a hash the server gave it), and the same answer is not sent again
-- ---------------------------------------------------------------------------

create or replace function public._if_changed(answer jsonb, seen text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when h = seen then '{"same": true}'::jsonb else jsonb_build_object('hash', h, 'value', answer) end
    from (select md5(coalesce(answer, 'null'::jsonb)::text) as h) x;
$$;

-- The map: what is open and taken (land_map).
create or replace function public.land_map_seen(seen text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._if_changed(public.land_map(), seen);
$$;

-- One building (building_get), without the small models of the homes: its sheet does not draw them.
create or replace function public.building_get_seen(building uuid, seen text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._if_changed(b || jsonb_build_object('flats', (select coalesce(jsonb_agg(f.v - 'mini' order by f.n), '[]'::jsonb) from jsonb_array_elements(b -> 'flats') with ordinality f(v, n))), seen)
    from (select public.building_get(building) as b) x;
$$;

-- The houses of a neighbourhood (land_area), only those that changed. `known`: {"<plot>:<floor or ->": "<hash of the row>.<hash of its small
-- model>"} as the last answers said. A row whose model is the same comes without it (`mini_same`); `gone`: places that are empty now.
create or replace function public.land_area_seen(area text, known jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  had jsonb := case when jsonb_typeof(known) = 'object' and pg_column_size(known) < 65536 then known else '{}'::jsonb end;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.land_areas a where a.id = area) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return (
    with rows as materialized (
      select c.no, c.floor, c.no::text || ':' || coalesce(c.floor::text, '-') as k, public._land_person(c, me) as r from public.land_claims c where c.area_id = area
    ), marked as materialized (
      select no, floor, k, r, left(md5((r - 'mini')::text), 12) as v, case when coalesce(r -> 'mini', 'null'::jsonb) = 'null'::jsonb then '' else left(md5((r -> 'mini')::text), 12) end as m from rows where r is not null
    )
    select jsonb_build_object(
      'items', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v || '.' || m)
                  || case when m <> '' and split_part(coalesce(had ->> k, ''), '.', 2) = m then jsonb_build_object('mini_same', true, 'row', r - 'mini') else jsonb_build_object('row', r) end
                  order by no, floor), '[]'::jsonb) from marked where had ->> k is distinct from v || '.' || m),
      'gone', (select coalesce(jsonb_agg(h.k), '[]'::jsonb) from jsonb_object_keys(had) h(k) where not exists (select 1 from marked x where x.k = h.k))));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Venue rooms and events
-- ---------------------------------------------------------------------------

-- The open rooms of a venue I may see, the newest first; what list_rooms gives, in parts. `total` and `inside` count all of them, whatever
-- is searched. `only`: null, friends (for friends, or a friend is inside) or mine. `room`: just this one (the card of an invitation).
create or replace function public.room_page(venue text, lim integer default 20, search text default null, only_ text default null, room uuid default null, seen text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  term text := nullif(lower(btrim(left(coalesce(search, ''), 60))), '');
  size integer := greatest(1, least(coalesce(lim, 20), 200));
  rr   record;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or (only_ is not null and only_ not in ('friends', 'mine')) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- as in list_rooms: who has been away too long is taken out first
  for rr in
    select distinct p.room_id as id from public.room_participants p join public.virtual_rooms r on r.id = p.room_id
     where p.left_at is null and p.last_seen_at <= now() - public.room_stale_after() and r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room)
     limit 200
  loop
    perform public._reconcile_room(rr.id);
  end loop;
  return public._if_changed((
    with seen_rooms as materialized (
      select r.*, (select count(*)::integer from public.room_participants p where p.room_id = r.id and p.left_at is null) as people
        from public.virtual_rooms r
       where r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room) and public.can_see_room(r.id)
    ), wanted as materialized (
      select r.* from seen_rooms r
       where (term is null or position(term in lower(r.name)) > 0)
         and (only_ is null or (only_ = 'mine' and r.host_id = me)
              or (only_ = 'friends' and (r.access = 'friends' or exists (
                    select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(p.user_id, me) and not public.is_blocked_between(p.user_id, me)))))
       order by r.created_at desc, r.id limit size + 1
    )
    select jsonb_build_object(
      'total', (select count(*) from seen_rooms), 'inside', (select coalesce(sum(people), 0) from seen_rooms), 'more', (select count(*) from wanted) > size,
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'venue_id', w.venue_id, 'name', w.name, 'host_id', w.host_id, 'max_capacity', w.max_capacity,
                  'participant_count', w.people, 'access', w.access, 'status', w.status, 'event_id', w.event_id, 'created_at', w.created_at) order by w.created_at desc, w.id), '[]'::jsonb)
                  from (select * from wanted order by created_at desc, id limit size) w))), seen);
end;
$$;

-- Faces in the rooms that are on the screen, not in every room of the venue.
create or replace function public.room_faces_seen(venue text, rooms uuid[], seen text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._if_changed((select coalesce(jsonb_agg(jsonb_build_object('room_id', f.room_id, 'people', f.people) order by f.room_id), '[]'::jsonb)
                               from public.venue_room_faces(venue) f where f.room_id = any (rooms[1:200])), seen);
$$;

create or replace function public.list_events_seen(only_mine boolean default false, seen text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._if_changed((select coalesce(jsonb_agg(to_jsonb(e.*) order by e.n), '[]'::jsonb) from (select l.*, row_number() over () as n from public.list_events(only_mine) l) e), seen);
$$;

-- ---------------------------------------------------------------------------
-- 4. Games and rewards
-- ---------------------------------------------------------------------------

-- The catalogue without the manifests, which the app does not read (it has its own).
create or replace function public.game_catalog_seen(seen text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._if_changed((select coalesce(jsonb_agg(g.v - 'manifest' order by g.n), '[]'::jsonb) from jsonb_array_elements(public.game_catalog()) with ordinality g(v, n)), seen);
$$;

-- mission_list, achievement_list and economy_items, only if they changed.
create or replace function public.economy_seen(what text, scope text default null, seen text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if what = 'missions' then return public._if_changed(public.mission_list(scope), seen); end if;
  if what = 'achievements' then return public._if_changed(public.achievement_list(scope), seen); end if;
  if what = 'items' then return public._if_changed(public.economy_items(scope), seen); end if;
  raise exception 'invalid_input' using errcode = 'P0001';
end;
$$;

-- In which games finished missions wait to be taken: [game, how many]. Daily ones count only as far as today's limit goes, in the order of
-- mission_list. The whole list of every mission of every game was read for this before.
create or replace function public.missions_waiting() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  left_ integer := greatest(0, public._setting('daily_mission_claims') - public._daily_missions_claimed(me));
begin
  return coalesce((select jsonb_agg(jsonb_build_array(g.game_id, g.n) order by g.game_id) from (
    select x.game_id, count(*) as n from (
      select m.game_id, m.period, row_number() over (partition by m.period order by m.sort_order, m.id) as place
        from public.user_mission_progress p join public.missions m on m.id = p.mission_id
       where p.user_id = me and p.completed_at is not null and p.claimed_at is null and p.period_key = public._mission_key(m.period) and m.is_active
         and (m.starts_at is null or m.starts_at <= now()) and (m.ends_at is null or m.ends_at > now())) x
     where x.period <> 'daily' or x.place <= left_
     group by x.game_id) g), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Friends, requests, blocked and muted people
-- ---------------------------------------------------------------------------

-- What somebody typed, made safe for LIKE: null when nothing was typed.
create or replace function public._like_term(search text) returns text
language sql immutable set search_path = '' as $$
  select '%' || replace(replace(replace(nullif(lower(btrim(left(coalesce(search, ''), 60))), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
$$;

-- My friends as list_friends gives them, some of them only: internal, for the three functions below.
create or replace function public._friend_rows(me uuid)
returns table (user_id uuid, username text, display_name text, avatar_url text, since timestamptz, last_seen_at timestamptz, online boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url, f.responded_at,
         case when s.show_online_status then pr.last_seen_at end,
         coalesce(s.show_online_status and pr.last_seen_at > now() - interval '2 minutes', false)
    from public.friendships f
    join public.profiles p on p.id = case when f.requester_id = me then f.addressee_id else f.requester_id end
    left join public.user_privacy_settings s on s.user_id = p.id
    left join public.user_presence pr on pr.user_id = p.id
   where f.status = 'accepted' and me in (f.requester_id, f.addressee_id) and not public.is_blocked_between(p.id, me);
$$;

-- One page of my friends: online ones first, then who was seen last.
create or replace function public.friends_page(search text default null, lim integer default 30, off integer default 0)
returns table (user_id uuid, username text, display_name text, avatar_url text, since timestamptz, last_seen_at timestamptz, online boolean)
language sql stable security definer set search_path = '' as $$
  select r.* from public._friend_rows((select auth.uid())) r
   where public._like_term(search) is null
      or lower(coalesce(r.display_name, '')) like public._like_term(search) escape '\' or lower(r.username) like public._like_term(search) escape '\'
   order by r.online desc, r.last_seen_at desc nulls last, lower(coalesce(r.display_name, r.username)), r.user_id
   limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0);
$$;

-- Which of these people are my friends, and whether they are online: for a chat's header and the faces of a venue.
create or replace function public.friends_among(people uuid[])
returns table (user_id uuid, username text, display_name text, avatar_url text, since timestamptz, last_seen_at timestamptz, online boolean)
language sql stable security definer set search_path = '' as $$
  select r.* from public._friend_rows((select auth.uid())) r where r.user_id = any (people[1:60]);
$$;

-- The numbers alone, for the profile and the settings, which read the whole lists for them before.
create or replace function public.friends_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return (select jsonb_build_object('friends', count(*), 'online', count(*) filter (where r.online)) from public._friend_rows(me) r)
      || jsonb_build_object(
           'incoming', (select count(*) from public.friendships f where f.status = 'pending' and f.addressee_id = me and not public.is_blocked_between(f.requester_id, me)),
           'blocked', (select count(*) from public.user_blocks b where b.blocker_id = me),
           'muted', (select count(*) from public.user_mutes u where u.muter_id = me and (u.expires_at is null or u.expires_at > now())));
end;
$$;

-- list_friend_requests in pages. `people`: only the requests with these (the buttons on a notification).
create or replace function public.friend_requests_page(direction text, lim integer default 30, off integer default 0, people uuid[] default null)
returns table (id uuid, user_id uuid, username text, display_name text, avatar_url text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, p.id, p.username, p.display_name, p.avatar_url, f.created_at
    from public.friendships f
    join public.profiles p on p.id = case when direction = 'incoming' then f.requester_id else f.addressee_id end
   where f.status = 'pending'
     and ((direction = 'incoming' and f.addressee_id = (select auth.uid())) or (direction = 'outgoing' and f.requester_id = (select auth.uid())))
     and (people is null or p.id = any (people[1:60]))
     and not public.is_blocked_between(p.id, (select auth.uid()))
   order by f.created_at desc, f.id
   limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0);
$$;

create or replace function public.blocked_users_page(lim integer default 30, off integer default 0)
returns table (user_id uuid, username text, display_name text, avatar_url text, blocked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url, b.created_at
    from public.user_blocks b join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = (select auth.uid())
   order by b.created_at desc, p.id
   limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0);
$$;

create or replace function public.muted_people_page(lim integer default 30, off integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._person_json(u.muted_id) || jsonb_build_object('muted_at', u.created_at, 'expires_at', u.expires_at) order by u.created_at desc, u.muted_id), '[]'::jsonb)
    from (select * from public.user_mutes x where x.muter_id = (select auth.uid()) and (x.expires_at is null or x.expires_at > now())
           order by x.created_at desc, x.muted_id
           limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0)) u;
$$;

-- ---------------------------------------------------------------------------
-- 6. Groups and communities
-- ---------------------------------------------------------------------------

create or replace function public.group_invites_page(cid uuid, lim integer default 30, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_group(cid, (select auth.uid()), 'manage_invites');
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'expires_at', i.expires_at, 'max_uses', i.max_uses, 'use_count', i.use_count,
                    'revoked_at', i.revoked_at, 'created_at', i.created_at) order by i.created_at desc, i.id)
                     from (select * from public.group_invites x where x.conversation_id = cid order by x.created_at desc, x.id
                            limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0)) i), '[]'::jsonb);
end;
$$;

-- list_community_members with a search and a fixed order: who runs it first, then who has been here longest, banned people last.
create or replace function public.community_members_page(cid uuid, search text default null, lim integer default 30, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  term text := public._like_term(search);
begin
  perform public._assert_cm(cid, me, null);
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'status', m.status, 'joined_at', m.joined_at, 'muted_until', m.muted_until,
            'username', m.username, 'display_name', m.display_name, 'avatar_url', m.avatar_url) order by m.place)
     from (select x.user_id, x.role, x.status, x.joined_at, x.muted_until, p.username, p.display_name, p.avatar_url,
                  row_number() over (order by (x.status = 'banned'), public._role_rank(x.role) desc, x.joined_at, x.user_id) as place
             from public.community_members x join public.profiles p on p.id = x.user_id
            where x.community_id = cid and (x.status = 'active' or public._cm_can(cid, me, 'manage_members'))
              and (term is null or lower(coalesce(p.display_name, '')) like term escape '\' or lower(p.username) like term escape '\')
            order by place limit greatest(1, least(coalesce(lim, 30), 100)) offset greatest(0, coalesce(off, 0))) m), '[]'::jsonb);
end;
$$;

create or replace function public.join_requests_page(cid uuid, lim integer default 30, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_cm(cid, (select auth.uid()), 'review_requests');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'user_id', r.user_id, 'message', r.message, 'created_at', r.created_at,
            'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) order by r.created_at, r.id)
     from (select * from public.community_join_requests x where x.community_id = cid and x.status = 'pending' order by x.created_at, x.id
            limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(0, coalesce(off, 0))) r
     join public.profiles p on p.id = r.user_id), '[]'::jsonb);
end;
$$;

create or replace function public.community_invites_page(cid uuid, lim integer default 30, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_cm(cid, (select auth.uid()), 'manage_invites');
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'expires_at', i.expires_at, 'max_uses', i.max_uses, 'use_count', i.use_count, 'revoked_at', i.revoked_at,
            'created_at', i.created_at, 'created_by', i.created_by) order by i.created_at desc, i.id)
     from (select * from public.community_invites x where x.community_id = cid order by x.created_at desc, x.id
            limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(0, coalesce(off, 0))) i), '[]'::jsonb);
end;
$$;

-- Open reports, the newest first.
create or replace function public.community_reports_page(cid uuid, lim integer default 30, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._assert_cm(cid, (select auth.uid()), 'view_reports');
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'reason', x.reason, 'details', x.details, 'status', x.status, 'created_at', x.created_at,
            'channel_name', x.channel_name, 'message', public._message_json(m),
            'reporter_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = x.reporter_id)) order by x.created_at desc, x.id)
     from (select r.*, ch.name as channel_name
             from public.chat_reports r
             join public.community_channels ch on ch.conversation_id = r.conversation_id
            where ch.community_id = cid and r.status = 'open' and r.message_id is not null
            order by r.created_at desc, r.id
            limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(0, coalesce(off, 0))) x
     join public.messages m on m.id = x.message_id), '[]'::jsonb);
end;
$$;

-- How many requests and reports wait; null for what I may not see.
create or replace function public.community_waiting(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, null);
  return jsonb_build_object(
    'requests', case when public._cm_can(cid, me, 'review_requests') then (select count(*) from public.community_join_requests r where r.community_id = cid and r.status = 'pending') end,
    'reports', case when public._cm_can(cid, me, 'view_reports') then (select count(*) from public.chat_reports r join public.community_channels ch on ch.conversation_id = r.conversation_id
                                                                          where ch.community_id = cid and r.status = 'open' and r.message_id is not null) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Events
-- ---------------------------------------------------------------------------

-- discover_events in pages (its `event_id` form is still used for one event).
create or replace function public.events_page(
  tab text default 'upcoming', event_category text default null, search text default null, lim integer default 30, off integer default 0
)
returns table (
  id uuid, title text, description text, category text, event_type text, venue_id text, starts_at timestamptz, ends_at timestamptz,
  timezone text, max_participants integer, access text, join_mode text, status text, room_id uuid, owner_id uuid, owner_username text,
  owner_display_name text, cover_image text, tags text[], rules text, community_id uuid, going_count integer, waitlist_count integer,
  my_status text, my_role text, updated_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  pat text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if tab not in ('featured', 'upcoming', 'live', 'friends', 'community', 'joined', 'created', 'invited', 'past') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if event_category is not null and event_category not in
     ('concert', 'dj_party', 'music', 'gaming', 'social', 'community_meeting', 'voice_chat', 'movie_night', 'education', 'sports', 'special') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  pat := public._like_term(search);
  return query
    select e.id, e.title, e.description, e.category, e.event_type, e.venue_id, e.starts_at, e.ends_at, e.timezone, e.max_participants, e.access,
           e.join_mode, e.status, e.room_id, e.owner_id, pr.username, pr.display_name, e.cover_image, e.tags, e.rules, e.community_id,
           e.going_count,
           (select count(*)::integer from public.world_event_participants w where w.event_id = e.id and w.status = 'waitlisted'),
           mp.status, mp.role, e.updated_at
      from public.world_events e
      join public.profiles pr on pr.id = e.owner_id
      left join public.world_event_participants mp on mp.event_id = e.id and mp.user_id = me
     where public.can_see_event(e.id)
       and (event_category is null or e.category = event_category)
         and (pat is null or e.title ilike pat escape '\' or exists (select 1 from unnest(e.tags) t where t ilike pat escape '\'))
         and case tab
               when 'upcoming' then e.status in ('scheduled', 'preparing') and e.ends_at > now() and e.access <> 'invite'
               when 'featured' then e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now() and e.access = 'public'
               when 'live' then e.status in ('live', 'paused', 'ending')
               when 'friends' then e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now() and e.owner_id <> me and public.are_friends(e.owner_id, me)
               when 'community' then e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now() and e.community_id is not null and public.is_community_member(e.community_id)
               when 'joined' then mp.status = 'going' and e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now()
               when 'created' then e.owner_id = me and e.status <> 'cancelled'
               when 'invited' then mp.status = 'invited' and e.status in ('scheduled', 'preparing', 'live', 'paused') and e.ends_at > now()
               else (e.status = 'ended' or (e.status in ('scheduled', 'cancelled') and e.ends_at <= now())) and (e.owner_id = me or mp.status in ('going', 'left'))
             end
     order by case when tab = 'past' then null else (e.status in ('live', 'paused', 'ending')) end desc nulls last,
              case when tab = 'featured' then e.going_count end desc nulls last,
              case when tab = 'past' then e.starts_at end desc nulls last,
              e.starts_at, e.id
     limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0);
end;
$$;

-- The people of an event in pages. `view`: going (and, for whoever runs it, first the requests, then the waiting list and the removed), or invited
-- (only for whoever runs it).
create or replace function public.event_people_page(eid uuid, view text default 'going', search text default null, lim integer default 30, off integer default 0)
returns table (user_id uuid, username text, display_name text, avatar_url text, role text, status text, since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  staff boolean;
  term text := public._like_term(search);
  wanted text[];
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if view is null or view not in ('going', 'invited') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  staff := public._event_staff(eid, me) is not null;
  wanted := case when view = 'invited' then case when staff then array['invited'] else array[]::text[] end
                 when staff then array['requested', 'going', 'waitlisted', 'removed', 'blocked'] else array['going'] end;
  return query
    select p.user_id, pr.username, pr.display_name, pr.avatar_url, p.role, p.status, p.updated_at
      from public.world_event_participants p
      join public.profiles pr on pr.id = p.user_id
     where p.event_id = eid and p.status = any (wanted)
       and (p.user_id = me or not public.is_blocked_between(me, p.user_id))
       and (term is null or lower(coalesce(pr.display_name, '')) like term escape '\' or lower(pr.username) like term escape '\')
     order by array_position(wanted, p.status), (p.role = 'co_host') desc, (p.role <> 'audience') desc, p.updated_at, p.user_id
     limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0);
end;
$$;

-- event_people_meta for the people on the screen only.
create or replace function public.event_people_meta_of(eid uuid, people uuid[])
returns table (user_id uuid, friend boolean, requested boolean, mutual integer, new_member boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  staff boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  staff := public._event_staff(eid, me) is not null;
  return query
    with mine as materialized (select case when a.user_low = me then a.user_high else a.user_low end as id from public.friendships a where a.status = 'accepted' and me in (a.user_low, a.user_high))
    select w.user_id,
           exists (select 1 from mine where mine.id = w.user_id),
           exists (select 1 from public.friendships f where f.user_low = least(me, w.user_id) and f.user_high = greatest(me, w.user_id) and f.status = 'pending'),
           (select count(*)::integer from mine
             where mine.id <> w.user_id
               and exists (select 1 from public.friendships b where b.user_low = least(mine.id, w.user_id) and b.user_high = greatest(mine.id, w.user_id) and b.status = 'accepted')),
           p.created_at > now() - interval '30 days'
      from public.world_event_participants w
      join public.profiles p on p.id = w.user_id
     where w.event_id = eid and w.user_id = any (people[1:60]) and (w.status = 'going' or staff)
       and (w.user_id = me or not public.is_blocked_between(me, w.user_id));
end;
$$;

-- For whoever runs the event: how many are invited, and which of my friends have no part in it yet.
create or replace function public.event_invited_count(eid uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public._event_staff(eid, me) is null then return null; end if;
  return (select count(*) from public.world_event_participants p where p.event_id = eid and p.status = 'invited' and not public.is_blocked_between(me, p.user_id));
end;
$$;

create or replace function public.event_friends_to_invite(eid uuid, search text default null, lim integer default 30, off integer default 0)
returns table (user_id uuid, username text, display_name text, avatar_url text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  term text := public._like_term(search);
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public._event_staff(eid, me) is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return query
    select r.user_id, r.username, r.display_name, r.avatar_url from public._friend_rows(me) r
     where not exists (select 1 from public.world_event_participants p where p.event_id = eid and p.user_id = r.user_id)
       and (term is null or lower(coalesce(r.display_name, '')) like term escape '\' or lower(r.username) like term escape '\')
     order by r.online desc, r.last_seen_at desc nulls last, lower(coalesce(r.display_name, r.username)), r.user_id
     limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(coalesce(off, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Who may call them: signed-in people, and nobody the internal ones
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public._conversation_rows(uuid, uuid[])',
    'public.conversation_page(text, text, integer, boolean, timestamptz, uuid)',
    'public.conversation_changes(uuid[], timestamptz)',
    'public.get_receipts_of(uuid, uuid[])',
    'public._if_changed(jsonb, text)',
    'public.land_map_seen(text)',
    'public.building_get_seen(uuid, text)',
    'public.land_area_seen(text, jsonb)',
    'public.room_page(text, integer, text, text, uuid, text)',
    'public.room_faces_seen(text, uuid[], text)',
    'public.list_events_seen(boolean, text)',
    'public.game_catalog_seen(text)',
    'public.economy_seen(text, text, text)',
    'public.missions_waiting()',
    'public._like_term(text)',
    'public._friend_rows(uuid)',
    'public.friends_page(text, integer, integer)',
    'public.friends_among(uuid[])',
    'public.friends_summary()',
    'public.friend_requests_page(text, integer, integer, uuid[])',
    'public.blocked_users_page(integer, integer)',
    'public.muted_people_page(integer, integer)',
    'public.group_invites_page(uuid, integer, integer)',
    'public.community_members_page(uuid, text, integer, integer)',
    'public.join_requests_page(uuid, integer, integer)',
    'public.community_invites_page(uuid, integer, integer)',
    'public.community_reports_page(uuid, integer, integer)',
    'public.community_waiting(uuid)',
    'public.events_page(text, text, text, integer, integer)',
    'public.event_people_page(uuid, text, text, integer, integer)',
    'public.event_people_meta_of(uuid, uuid[])',
    'public.event_invited_count(uuid)',
    'public.event_friends_to_invite(uuid, text, integer, integer)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array array[
    'public.conversation_page(text, text, integer, boolean, timestamptz, uuid)',
    'public.conversation_changes(uuid[], timestamptz)',
    'public.get_receipts_of(uuid, uuid[])',
    'public.land_map_seen(text)',
    'public.building_get_seen(uuid, text)',
    'public.land_area_seen(text, jsonb)',
    'public.room_page(text, integer, text, text, uuid, text)',
    'public.room_faces_seen(text, uuid[], text)',
    'public.list_events_seen(boolean, text)',
    'public.game_catalog_seen(text)',
    'public.economy_seen(text, text, text)',
    'public.missions_waiting()',
    'public.friends_page(text, integer, integer)',
    'public.friends_among(uuid[])',
    'public.friends_summary()',
    'public.friend_requests_page(text, integer, integer, uuid[])',
    'public.blocked_users_page(integer, integer)',
    'public.muted_people_page(integer, integer)',
    'public.group_invites_page(uuid, integer, integer)',
    'public.community_members_page(uuid, text, integer, integer)',
    'public.join_requests_page(uuid, integer, integer)',
    'public.community_invites_page(uuid, integer, integer)',
    'public.community_reports_page(uuid, integer, integer)',
    'public.community_waiting(uuid)',
    'public.events_page(text, text, text, integer, integer)',
    'public.event_people_page(uuid, text, text, integer, integer)',
    'public.event_people_meta_of(uuid, uuid[])',
    'public.event_invited_count(uuid)',
    'public.event_friends_to_invite(uuid, text, integer, integer)'] loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
end $$;
