-- The inbox, finished: notifications arrive live, follow what was read in the chats, obey every switch in Settings and can be cleared.
--
-- Before this migration:
--   * nothing told an open app about a new notification, so the bell changed only after a manual refresh;
--   * every chat message was one row of the list (50 rows at most), so a busy group pushed friend requests out of it;
--   * reading a conversation left its notifications unread;
--   * the master switch "Notifications" was asked only for some kinds: likes, comments, gifts, game and event invitations came anyway;
--   * a notification knew the name of the person, not who it was (no picture, no way to the profile), and none could be removed.
--
-- Additive: no function changes its signature, the old app keeps working. Rollback: supabase/rollback/20270121000000_inbox.down.sql.

-- ---------------------------------------------------------------------------
-- Removing a notification hides it. The row stays: its dedupe key keeps the same event from being announced again.
-- ---------------------------------------------------------------------------
alter table public.notification_events add column if not exists hidden_at timestamptz;

-- ---------------------------------------------------------------------------
-- One gate for every writer, old and new: the switches of the person, and who did it.
-- Runs before the other two before-insert triggers (they fire in the order of their names).
-- ---------------------------------------------------------------------------
create or replace function public._notification_kind(typ text) returns text
language sql immutable set search_path = '' as $$
  -- the key in user_settings.notification_preferences; '' = only the master switch decides; null = always delivered (it is about the account itself)
  select case
    when typ in ('account_restricted', 'restriction_lifted', 'content_removed', 'report_update', 'appeal_decided') then null
    when typ in ('post_like', 'comment_like', 'post_comment', 'comment_reply', 'followed_tag_post') then 'posts'
    when typ in ('mention', 'post_mention') then 'mentions'
    when typ = 'game_invite' then 'game_invites'
    when typ in ('gift_received', 'level_up') then 'rewards'
    when typ in ('community_announcement', 'community_invite', 'community_join_request') then 'communities'
    when typ = 'event_starting_soon' then 'event_reminders'
    when typ = 'friend_request_received' then 'friend_requests'
    else ''
  end;
$$;

create or replace function public._notification_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare kind text := public._notification_kind(new.type); actor uuid := (select auth.uid());
begin
  if kind is not null and not public._notification_wanted(new.user_id, kind) then return null; end if;
  -- "X did this": X is whoever is calling. Rows of a scheduled job have no caller, and rows without a name are not about a person.
  if actor is not null and actor <> new.user_id and not (new.params ? 'user_id')
     and coalesce(new.params ->> 'sender_name', new.params ->> 'friend_name', '') <> '' then
    new.params := new.params || jsonb_build_object('user_id', actor);
  end if;
  return new;
end;
$$;
drop trigger if exists notification_events_gate on public.notification_events;
create trigger notification_events_gate before insert on public.notification_events
  for each row execute function public._notification_gate();

-- ---------------------------------------------------------------------------
-- Live: my private inbox topic says that something new is there (never what it is; the app then asks).
-- Direct and group messages are left out: `conversation_updated` already announces each of them.
-- ---------------------------------------------------------------------------
create or replace function public._notification_announce() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- a mention starts as a group message and becomes a mention in the same call, hence "update of type"
  if new.type not in ('direct_message', 'group_message') and (tg_op = 'INSERT' or old.type is distinct from new.type) then
    perform public._emit('inbox:' || new.user_id::text, 'notification_created', jsonb_build_object('id', new.id, 'type', new.type));
  end if;
  return null;
end;
$$;
drop trigger if exists notification_events_announce on public.notification_events;
create trigger notification_events_announce after insert or update of type on public.notification_events
  for each row execute function public._notification_announce();

-- ---------------------------------------------------------------------------
-- Reading a conversation reads what was announced about it. Same function as before, plus the last statement.
-- ---------------------------------------------------------------------------
create or replace function public.mark_read(cid uuid, up_to_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  upto bigint;
  newly boolean := false;
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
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
  end if;
  update public.notification_events e set read_at = now()
   where e.conversation_id = cid and e.user_id = me and e.read_at is null
     and (e.message_id is null or exists (select 1 from public.messages m where m.id = e.message_id and m.seq <= upto));
  if newly then
    perform public._emit('chat:' || cid::text, 'receipt', jsonb_build_object('user_id', me));
    perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid, 'seq', upto));
  end if;
end;
$$;

-- What was already read in a chat before this migration is read in the list too.
update public.notification_events e set read_at = now()
  from public.messages m, public.conversation_user_state s
 where e.read_at is null and m.id = e.message_id and s.conversation_id = m.conversation_id and s.user_id = e.user_id and m.seq <= s.last_read_seq;

-- ---------------------------------------------------------------------------
-- Reading the inbox
-- ---------------------------------------------------------------------------
create or replace function public.list_notifications(unread_only boolean default false, lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(to_jsonb(n) - 'user_id' - 'pushed_at' - 'dedupe_key' - 'hidden_at' order by n.created_at desc)
    from (select * from public.notification_events e where e.user_id = me and e.hidden_at is null and (not unread_only or e.read_at is null)
           order by e.created_at desc limit greatest(1, least(coalesce(lim, 50), 100))) n), '[]'::jsonb);
end;
$$;

-- The bell: everything except direct and group messages (they have the Messages tab and its badge), newest first, in pages, with the person
-- behind it. Nothing from somebody either side has blocked.
create or replace function public.notification_inbox(before_at timestamptz default null, lim integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(q.item order by q.created_at desc, q.id desc) from (
    select e.id, e.created_at,
           jsonb_build_object('id', e.id, 'type', e.type, 'params', e.params, 'conversation_id', e.conversation_id, 'created_at', e.created_at, 'read_at', e.read_at,
             'actor', case when p.id is null then null else jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) end) as item
      from public.notification_events e
      left join public.profiles p on p.id = public._uuid_or_null(e.params ->> 'user_id')
     where e.user_id = me and e.hidden_at is null and e.type not in ('direct_message', 'group_message')
       and (before_at is null or e.created_at < before_at)
       and (p.id is null or not public.is_blocked_between(me, p.id))
     order by e.created_at desc, e.id desc
     limit greatest(1, least(coalesce(lim, 30), 100))) q), '[]'::jsonb);
end;
$$;

create or replace function public._uuid_or_null(value text) returns uuid
language sql immutable set search_path = '' as $$
  select case when value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then value::uuid end;
$$;

-- The numbers on the tab bar and the bell, in one small call.
create or replace function public.inbox_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'conversations', (select count(*) from public.conversation_members mm
                        join public.conversations c on c.id = mm.conversation_id and c.type in ('direct', 'group') and c.closed_at is null
                        join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
                       where mm.user_id = me and mm.left_at is null and s.unread_count > 0 and not s.is_muted and s.archived_at is null),
    'notifications', (select count(*) from public.notification_events e
                       where e.user_id = me and e.read_at is null and e.hidden_at is null and e.type not in ('direct_message', 'group_message')
                         and not coalesce(public.is_blocked_between(me, public._uuid_or_null(e.params ->> 'user_id')), false)),
    'friend_requests', (select count(*) from public.friendships f where f.addressee_id = me and f.status = 'pending'));
end;
$$;

-- Removes the given notifications from my list; null removes the ones I have read.
create or replace function public.hide_notifications(ids uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  update public.notification_events e set hidden_at = now(), read_at = coalesce(e.read_at, now())
   where e.user_id = me and e.hidden_at is null
     and case when ids is null then e.read_at is not null and e.type not in ('direct_message', 'group_message') else e.id = any (ids) end;
end;
$$;

-- ---------------------------------------------------------------------------
-- The list of chats: same function as before, plus the name of whoever wrote last in a group.
-- ---------------------------------------------------------------------------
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
           c.last_message_id, c.last_message_seq, c.last_message_at, c.last_message_type, c.last_message_preview, c.last_message_sender,
           -- a group row says who wrote; a direct one needs no name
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
     where mm.user_id = me and mm.left_at is null and c.closed_at is null
       and (include_archived or s.archived_at is null)
       and (filter = 'all' or (filter = 'unread' and coalesce(s.unread_count, 0) > 0) or (filter = 'direct' and c.type = 'direct') or (filter = 'groups' and c.type = 'group'))
     order by coalesce(s.is_pinned, false) desc, coalesce(c.last_message_at, c.created_at) desc
     limit 200) q), '[]'::jsonb);
end;
$$;

revoke execute on function public._notification_kind(text), public._notification_gate(), public._notification_announce(), public._uuid_or_null(text)
  from public, anon, authenticated;
revoke execute on function public.notification_inbox(timestamptz, integer), public.inbox_counts(), public.hide_notifications(uuid[]) from public, anon;
grant execute on function public.notification_inbox(timestamptz, integer), public.inbox_counts(), public.hide_notifications(uuid[]) to authenticated;
