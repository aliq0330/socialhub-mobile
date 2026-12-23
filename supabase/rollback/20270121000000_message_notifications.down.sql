-- Rollback of 20270121000000_message_notifications.sql. Notifications already written stay (older apps show them as "new activity").
drop trigger if exists message_reactions_notify on public.message_reactions;
drop trigger if exists messages_reply_notify on public.messages;
drop trigger if exists conversation_user_state_read_notifications on public.conversation_user_state;
drop trigger if exists notification_events_hint on public.notification_events;
drop trigger if exists notification_events_channel on public.notification_events;
drop function if exists public._notify_message_reaction();
drop function if exists public._notify_message_reply();
drop function if exists public._read_message_notifications();
drop function if exists public._hint_notification();
drop function if exists public._notify_channel_target();
drop function if exists public._message_notify_ok(uuid, uuid, uuid, text);
-- Back to the seven reactions; the newer ones already given stay on their messages and can no longer be given.
create or replace function public._reaction_allowed(e text) returns boolean
language sql immutable set search_path = '' as $$
  select e = any (array['❤️', '😂', '😮', '😢', '👏', '👍', '🔥']);
$$;
