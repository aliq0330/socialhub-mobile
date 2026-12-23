-- Message notifications, the missing parts (docs/CHAT-ARCHITECTURE.md, "Notifications").
--  1. Somebody reacted to my message: a notification (there was none).
--  2. Somebody answered my message in a group or a community channel: said as an answer, and in a channel said at all.
--  3. Reading a conversation also reads its notifications (the bell stayed lit after the message was read).
--  4. The bell is told at once: a hint on my private inbox topic.
--  5. A notification from a community channel knows its community and channel, so a tap opens the channel.
--  6. The reactions are Limo's fifteen moving stickers (the first seven stay as they were).
-- Additive: triggers, and one more generous list; no table changes. Older app versions show an unknown type as "new activity" and a
-- reaction they have no picture for as its emoji.
-- Rollback: supabase/rollback/20270122000000_message_notifications.down.sql.

-- May this person be told about something in this conversation, done by `actor`?
create or replace function public._message_notify_ok(uid uuid, actor uuid, cid uuid, ctype text) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and actor is not null and uid <> actor
     and public._can_read(cid, uid)
     and not public.is_blocked_between(uid, actor)
     and not exists (select 1 from public.user_mutes u where u.muter_id = uid and u.muted_id = actor)
     and not coalesce((select s.is_muted from public.conversation_user_state s where s.conversation_id = cid and s.user_id = uid), false)
     and public._notification_wanted(uid, case ctype when 'direct' then 'messages' when 'group' then 'groups' else 'communities' end);
$$;

-- 1. One notification per message and person, however often they change their mind.
create or replace function public._notify_message_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.messages; c public.conversations;
begin
  select * into m from public.messages where id = new.message_id;
  if not found or m.sender_id is null or m.deleted_at is not null then return null; end if;
  select * into c from public.conversations where id = m.conversation_id;
  if public._message_notify_ok(m.sender_id, new.user_id, c.id, c.type) then
    insert into public.notification_events (user_id, type, params, conversation_id, message_id, dedupe_key)
    values (m.sender_id, 'message_reaction',
            jsonb_build_object('sender_name', public._shown_name(new.user_id), 'emoji', new.emoji, 'preview', coalesce(left(m.content, 80), '')),
            c.id, m.id, 'react:' || m.id::text || ':' || new.user_id::text)
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists message_reactions_notify on public.message_reactions;
create trigger message_reactions_notify after insert on public.message_reactions
  for each row execute function public._notify_message_reaction();

-- 2. Runs after messages_after_insert (triggers fire by name): a group row written there becomes "answered you".
create or replace function public._notify_message_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.conversations; target uuid;
begin
  if new.reply_to_id is null or new.type = 'system' then return null; end if;
  select * into c from public.conversations where id = new.conversation_id;
  if c.type not in ('group', 'channel') then return null; end if;
  select r.sender_id into target from public.messages r where r.id = new.reply_to_id;
  if public._message_notify_ok(target, new.sender_id, c.id, c.type) then
    insert into public.notification_events (user_id, type, params, conversation_id, message_id, dedupe_key)
    values (target, 'message_reply',
            jsonb_build_object('sender_name', public._shown_name(new.sender_id), 'conversation_title', coalesce(c.title, ''), 'preview', coalesce(left(new.content, 80), '')),
            c.id, new.id, 'msg:' || new.id::text)
    on conflict (user_id, dedupe_key) do update set type = excluded.type, params = excluded.params;
  end if;
  return null;
end;
$$;
drop trigger if exists messages_reply_notify on public.messages;
create trigger messages_reply_notify after insert on public.messages
  for each row execute function public._notify_message_reply();

-- 3. The read pointer moved: what was said up to there is no longer news. A reaction to an old message counts as seen too.
create or replace function public._read_message_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.last_read_seq is not distinct from old.last_read_seq then return null; end if;
  update public.notification_events n set read_at = now()
   where n.user_id = new.user_id and n.conversation_id = new.conversation_id and n.read_at is null and n.message_id is not null
     and exists (select 1 from public.messages m where m.id = n.message_id and m.seq <= new.last_read_seq);
  return null;
end;
$$;
drop trigger if exists conversation_user_state_read_notifications on public.conversation_user_state;
create trigger conversation_user_state_read_notifications after insert or update of last_read_seq on public.conversation_user_state
  for each row execute function public._read_message_notifications();

-- What people have already read, once.
update public.notification_events n set read_at = now()
  from public.messages m, public.conversation_user_state s
 where n.read_at is null and m.id = n.message_id and s.conversation_id = n.conversation_id and s.user_id = n.user_id and m.seq <= s.last_read_seq;

-- 4. A new message already sends `conversation_updated` to everybody in it, and an announcement may go to a thousand people at once:
--    neither sends a second hint.
create or replace function public._hint_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.type not in ('direct_message', 'group_message', 'community_announcement') then
    perform public._emit('inbox:' || new.user_id::text, 'notification_created', jsonb_build_object('id', new.id));
  end if;
  return null;
end;
$$;
drop trigger if exists notification_events_hint on public.notification_events;
create trigger notification_events_hint after insert on public.notification_events
  for each row execute function public._hint_notification();

-- 5.
create or replace function public._notify_channel_target() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ch public.community_channels;
begin
  select * into ch from public.community_channels x where x.conversation_id = new.conversation_id;
  if found then new.params := new.params || jsonb_build_object('community_id', ch.community_id, 'channel_id', ch.id); end if;
  return new;
end;
$$;
drop trigger if exists notification_events_channel on public.notification_events;
create trigger notification_events_channel before insert on public.notification_events
  for each row when (new.conversation_id is not null) execute function public._notify_channel_target();

revoke all on function public._message_notify_ok(uuid, uuid, uuid, text), public._notify_message_reaction(), public._notify_message_reply(),
  public._read_message_notifications(), public._hint_notification(), public._notify_channel_target() from public, anon, authenticated;

-- 6. The same list as src/features/chat/domain/stickers.ts.
create or replace function public._reaction_allowed(e text) returns boolean
language sql immutable set search_path = '' as $$
  select e = any (array['❤️', '😂', '👍', '🔥', '👏', '😮', '😢', '😡', '🎉', '😘', '👋', '🎶', '🎁', '😴', '🎲']);
$$;
