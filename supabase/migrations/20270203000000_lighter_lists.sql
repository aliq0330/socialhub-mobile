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
