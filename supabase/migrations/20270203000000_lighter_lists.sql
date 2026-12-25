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
