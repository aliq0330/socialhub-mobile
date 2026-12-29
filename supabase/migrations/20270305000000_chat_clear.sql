-- Clear a chat, delete a chat, mark a chat as unread (docs/CHAT-ARCHITECTURE.md, "Clearing, deleting and marking as unread").
-- All three are personal: they live in conversation_user_state, the messages stay and the other members see no change.
--   cleared_seq    messages up to here are not shown to me any more
--   hidden_at      the chat was deleted: out of my lists until a message comes that is newer than cleared_seq
--   marked_unread  I put the unread mark on it myself; reading the chat takes it off
-- The functions below are the last versions with only these three taken into account.
alter table public.conversation_user_state add column if not exists cleared_seq bigint not null default 0;
alter table public.conversation_user_state add column if not exists hidden_at timestamptz;
alter table public.conversation_user_state add column if not exists marked_unread boolean not null default false;

create or replace function public.clear_conversation(cid uuid, remove boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  top bigint;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if public._member_role(cid, me) is null or not exists (select 1 from public.conversations c where c.id = cid and c.type in ('direct', 'group')) then
    raise exception 'not_member' using errcode = 'P0001';
  end if;
  perform public._ensure_state(cid, me);
  select coalesce(max(m.seq), 0) into top from public.messages m where m.conversation_id = cid;
  -- last_read_seq stays: throwing a chat away does not tell the others that it was read
  update public.conversation_user_state s
     set cleared_seq = greatest(s.cleared_seq, top), unread_count = 0, marked_unread = false,
         hidden_at = case when remove then now() else s.hidden_at end,
         is_pinned = s.is_pinned and not coalesce(remove, false),
         archived_at = case when remove then null else s.archived_at end,
         updated_at = now()
   where s.conversation_id = cid and s.user_id = me;
  update public.notification_events n set read_at = now()
   where n.user_id = me and n.conversation_id = cid and n.message_id is not null and n.read_at is null;
  perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid));
end;
$$;

create or replace function public.mark_conversation_unread(cid uuid, unread boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if public._member_role(cid, me) is null or not exists (select 1 from public.conversations c where c.id = cid and c.type in ('direct', 'group')) then
    raise exception 'not_member' using errcode = 'P0001';
  end if;
  perform public._ensure_state(cid, me);
  update public.conversation_user_state set marked_unread = coalesce(unread, true), updated_at = now() where conversation_id = cid and user_id = me;
  perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid));
end;
$$;

revoke all on function public.clear_conversation(uuid, boolean), public.mark_conversation_unread(uuid, boolean) from public, anon;
grant execute on function public.clear_conversation(uuid, boolean), public.mark_conversation_unread(uuid, boolean) to authenticated;

create or replace function public.list_messages(cid uuid, before_seq bigint default null, after_seq bigint default null, lim integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  n  integer := greatest(1, least(coalesce(lim, 30), case when after_seq is null then 50 else 200 end));
  items jsonb;
  more boolean;
  floor_seq bigint;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  floor_seq := (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0));
  if after_seq is not null then
    -- catch-up after a reconnect: everything newer than the last message the client has, oldest first
    select coalesce(jsonb_agg(public._message_json(x.m) || jsonb_build_object('reactions', public._reactions_json((x.m).id, me)) order by (x.m).seq), '[]'::jsonb)
      into items from (select m from public.messages m where m.conversation_id = cid and m.seq > greatest(after_seq, floor_seq) order by m.seq limit n) x;
    return jsonb_build_object('items', items, 'has_more', (select count(*) from public.messages m where m.conversation_id = cid and m.seq > greatest(after_seq, floor_seq)) > n);
  end if;
  select coalesce(jsonb_agg(public._message_json(x.m) || jsonb_build_object('reactions', public._reactions_json((x.m).id, me)) order by (x.m).seq desc), '[]'::jsonb)
    into items from (select m from public.messages m where m.conversation_id = cid and m.seq > floor_seq and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x;
  more := exists (select 1 from public.messages m where m.conversation_id = cid and m.seq > floor_seq and m.seq < coalesce((select min((i ->> 'seq')::bigint) from jsonb_array_elements(items) i), 0));
  return jsonb_build_object('items', items, 'has_more', more);
end;
$$;

create or replace function public.search_messages(cid uuid, term text default null, from_user uuid default null,
  since timestamptz default null, until timestamptz default null, media_only boolean default false, before_seq bigint default null, lim integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cleaned text := btrim(coalesce(term, ''));
  tsq tsquery := null;
  pattern text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if char_length(cleaned) > 100 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if cleaned <> '' then
    pattern := replace(replace(replace(cleaned, '\', '\\'), '%', '\%'), '_', '\_');
    begin
      tsq := to_tsquery('simple', (select string_agg(quote_literal(w) || ':*', ' & ') from regexp_split_to_table(regexp_replace(lower(cleaned), '[^[:alnum:]\s]', ' ', 'g'), '\s+') w where w <> ''));
    exception when others then tsq := null; end;
  end if;
  return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc)
    from (select m from public.messages m
           where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.deleted_at is null and m.type <> 'system'
             and (cleaned = '' or (tsq is not null and m.content_tsv @@ tsq) or m.content ilike '%' || pattern || '%' escape '\')
             and (from_user is null or m.sender_id = from_user)
             and (since is null or m.created_at >= since) and (until is null or m.created_at < until)
             and (not coalesce(media_only, false) or m.type in ('image', 'video', 'audio', 'file'))
             and (before_seq is null or m.seq < before_seq)
           order by m.seq desc limit greatest(1, least(coalesce(lim, 30), 50))) x), '[]'::jsonb);
end;
$$;

create or replace function public.list_pinned_messages(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).pinned_at desc)
                     from (select m from public.messages m where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.pinned_at is not null and m.deleted_at is null order by m.pinned_at desc limit 20) x), '[]'::jsonb);
end;
$$;

create or replace function public.list_media(cid uuid, kind text default null, before_seq bigint default null, lim integer default 40) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc)
    from (select m from public.messages m where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.deleted_at is null and m.type in ('image', 'video', 'audio', 'file')
             and (kind is null or m.type = kind) and (before_seq is null or m.seq < before_seq) order by m.seq desc limit greatest(1, least(coalesce(lim, 40), 100))) x), '[]'::jsonb);
end;
$$;

create or replace function public.list_shared(cid uuid, kind text, before_seq bigint default null, lim integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  n  integer := greatest(1, least(coalesce(lim, 30), 60));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  -- One branch per kind, so that each uses its own index.
  if kind = 'media' then
    return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc) from (select m from public.messages m
      where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.deleted_at is null and m.type in ('image', 'video') and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x), '[]'::jsonb);
  elsif kind = 'files' then
    return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc) from (select m from public.messages m
      where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.deleted_at is null and m.type in ('file', 'audio') and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x), '[]'::jsonb);
  elsif kind = 'links' then
    return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc) from (select m from public.messages m
      where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.deleted_at is null and m.type = 'text' and m.content ~* 'https?://' and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x), '[]'::jsonb);
  end if;
  raise exception 'invalid_input' using errcode = 'P0001';
end;
$$;

create or replace function public.conversation_overview(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  other uuid;
  res   jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  select jsonb_build_object(
      'messages', count(*) filter (where m.type <> 'system'),
      'media', count(*) filter (where m.type in ('image', 'video')),
      'files', count(*) filter (where m.type in ('file', 'audio')),
      'first_at', min(m.created_at) filter (where m.type <> 'system'))
    into res from public.messages m where m.conversation_id = cid and m.seq > (select coalesce((select s.cleared_seq from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me), 0)) and m.deleted_at is null;

  select c.user_id into other from public.conversation_members c join public.conversations v on v.id = c.conversation_id
   where c.conversation_id = cid and v.type = 'direct' and c.user_id <> me limit 1;
  -- Only what both of us were part of, and nothing once one of us blocked the other.
  if other is not null and not public.is_blocked_between(me, other) then
    res := res
      || jsonb_build_object('friends_since', (select f.responded_at from public.friendships f
           where f.user_low = least(me, other) and f.user_high = greatest(me, other) and f.status = 'accepted'))
      || (select jsonb_build_object('games', count(*), 'ahead_me', count(*) filter (where v.versus = 'me'), 'ahead_other', count(*) filter (where v.versus = 'other'))
            from (select public._game_versus(a.outcome, a.rank, b.outcome, b.rank) as versus
                    from public.game_results a join public.game_results b on b.session_id = a.session_id and b.user_id = other where a.user_id = me) v);
  end if;
  return res;
end;
$$;

create or replace function public.mark_read(cid uuid, up_to_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  upto bigint;
  newly boolean := false;
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  update public.conversation_user_state set marked_unread = false, updated_at = now() where conversation_id = cid and user_id = me and marked_unread;
  if found then perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid)); end if;
  upto := least(coalesce(up_to_seq, 0), (select last_message_seq from public.conversations where id = cid));
  insert into public.conversation_user_state (conversation_id, user_id, last_read_seq, last_delivered_seq, last_read_at, last_delivered_at)
    values (cid, me, upto, upto, now(), now())
  on conflict (conversation_id, user_id) do update
    set last_read_seq = excluded.last_read_seq, last_read_at = now(),
        last_delivered_seq = greatest(public.conversation_user_state.last_delivered_seq, excluded.last_delivered_seq),
        unread_count = 0, updated_at = now()
    where excluded.last_read_seq > public.conversation_user_state.last_read_seq;
  newly := found;
  if newly then
    -- recount: messages from others that are still newer than the pointer (normally 0)
    update public.conversation_user_state s
       set unread_count = least((select count(*) from public.messages m where m.conversation_id = cid and m.seq > s.last_read_seq
                                  and m.sender_id is distinct from me and m.type <> 'system' and m.deleted_at is null), 999)
     where s.conversation_id = cid and s.user_id = me;
    perform public._emit('chat:' || cid::text, 'receipt', jsonb_build_object('user_id', me));
    perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid, 'seq', upto));
  end if;
end;
$$;

create or replace function public._conversation_rows(me uuid, ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(q)::jsonb order by q.is_pinned desc, q.sort_at desc, q.id desc), '[]'::jsonb) from (
    select c.id, c.type,
           case when c.type = 'direct' then coalesce(o.display_name, o.username) else c.title end as title,
           case when c.type = 'direct' then o.avatar_url else null end as other_avatar_url,
           c.avatar_path, c.max_members,
           o.id as other_user_id, o.username as other_username,
           (select count(*) from public.conversation_members x where x.conversation_id = c.id and x.left_at is null) as member_count,
           c.last_message_seq,
           -- what I cleared is not shown in my list either; the place in the list (sort_at) stays
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_id end as last_message_id,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_at end as last_message_at,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_type end as last_message_type,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_preview end as last_message_preview,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_sender end as last_message_sender,
           case when c.type = 'group' and coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then (select coalesce(p.display_name, p.username) from public.profiles p where p.id = c.last_message_sender) end as last_message_sender_name,
           coalesce(s.unread_count, 0) as unread_count, coalesce(s.marked_unread, false) as marked_unread, coalesce(s.is_muted, false) as is_muted, coalesce(s.is_pinned, false) as is_pinned,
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
     where mm.user_id = me and mm.left_at is null and c.closed_at is null and c.type in ('direct', 'group') and c.id = any (ids)
       and (s.hidden_at is null or coalesce(c.last_message_seq, 0) > s.cleared_seq)) q;
$$;

create or replace function public.list_conversations(filter text default 'all', include_archived boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(row_to_json(q)::jsonb order by q.is_pinned desc, q.sort_at desc nulls last) from (
    select c.id, c.type,
           case when c.type = 'direct' then coalesce(o.display_name, o.username) else c.title end as title,
           case when c.type = 'direct' then o.avatar_url else null end as other_avatar_url,
           c.avatar_path, c.max_members,
           o.id as other_user_id, o.username as other_username,
           (select count(*) from public.conversation_members x where x.conversation_id = c.id and x.left_at is null) as member_count,
           c.last_message_seq,
           -- what I cleared is not shown in my list either; the place in the list (sort_at) stays
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_id end as last_message_id,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_at end as last_message_at,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_type end as last_message_type,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_preview end as last_message_preview,
           case when coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then c.last_message_sender end as last_message_sender,
           -- a group row says who wrote; a direct one needs no name
           case when c.type = 'group' and coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) then (select coalesce(p.display_name, p.username) from public.profiles p where p.id = c.last_message_sender) end as last_message_sender_name,
           coalesce(s.unread_count, 0) as unread_count, coalesce(s.marked_unread, false) as marked_unread, coalesce(s.is_muted, false) as is_muted, coalesce(s.is_pinned, false) as is_pinned,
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
     where mm.user_id = me and mm.left_at is null and c.closed_at is null
       and (s.hidden_at is null or coalesce(c.last_message_seq, 0) > s.cleared_seq)
       and (include_archived or s.archived_at is null)
       and (filter = 'all' or (filter = 'unread' and (coalesce(s.unread_count, 0) > 0 or s.marked_unread)) or (filter = 'direct' and c.type = 'direct') or (filter = 'groups' and c.type = 'group'))
     order by coalesce(s.is_pinned, false) desc, coalesce(c.last_message_at, c.created_at) desc
     limit 200) q), '[]'::jsonb);
end;
$$;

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
       and (s.hidden_at is null or coalesce(c.last_message_seq, 0) > s.cleared_seq)
       and (filter = 'archived') = (s.archived_at is not null)
       and (filter in ('all', 'archived') or (filter = 'unread' and (s.unread_count > 0 or s.marked_unread)) or (filter = 'direct' and c.type = 'direct') or (filter = 'groups' and c.type = 'group'))
       and (after_id is null or (coalesce(s.is_pinned, false), coalesce(c.last_message_at, c.created_at), c.id) < (coalesce(after_pinned, false), after_at, after_id))
       and (term is null
            or (coalesce(c.last_message_seq, 0) > coalesce(s.cleared_seq, 0) and position(term in lower(coalesce(c.last_message_preview, ''))) > 0)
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

create or replace function public.inbox_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'conversations', (select count(*) from public.conversation_members mm
                        join public.conversations c on c.id = mm.conversation_id and c.type in ('direct', 'group') and c.closed_at is null
                        join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
                       where mm.user_id = me and mm.left_at is null and (s.unread_count > 0 or s.marked_unread)
                         and (s.hidden_at is null or coalesce(c.last_message_seq, 0) > s.cleared_seq) and not s.is_muted and s.archived_at is null),
    'notifications', (select count(*) from public.notification_events e
                       where e.user_id = me and e.read_at is null and e.hidden_at is null and e.type not in ('direct_message', 'group_message')
                         and not coalesce(public.is_blocked_between(me, public._uuid_or_null(e.params ->> 'user_id')), false)),
    'friend_requests', (select count(*) from public.friendships f where f.addressee_id = me and f.status = 'pending'));
end;
$$;
