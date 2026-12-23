-- Rollback of 20270123000000_inbox.sql: the inbox works as before (chat messages in the list, no live hint, no clearing).
-- Kept on purpose: notifications already marked as read, and the `user_id` written into their params.
drop trigger if exists notification_events_hint on public.notification_events;
drop trigger if exists notification_events_announce on public.notification_events;
drop trigger if exists notification_events_gate on public.notification_events;
drop function if exists public._notification_announce();
drop function if exists public._notification_gate();
drop function if exists public._notification_kind(text);
drop function if exists public.notification_inbox(timestamptz, integer);
drop function if exists public.inbox_counts();
drop function if exists public.hide_notifications(uuid[]);
drop function if exists public._uuid_or_null(text);

-- the hint of 20270122000000 speaks again
create trigger notification_events_hint after insert on public.notification_events
  for each row execute function public._hint_notification();

create or replace function public.list_notifications(unread_only boolean default false, lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(to_jsonb(n) - 'user_id' - 'pushed_at' - 'dedupe_key' order by n.created_at desc)
    from (select * from public.notification_events e where e.user_id = me and (not unread_only or e.read_at is null) order by e.created_at desc limit greatest(1, least(coalesce(lim, 50), 100))) n), '[]'::jsonb);
end;
$$;

alter table public.notification_events drop column if exists hidden_at;

-- The list of chats without the writer's name (as in 20260601000000_chat_core.sql).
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

