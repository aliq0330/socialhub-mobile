-- Undoes 20270307000000_chat_deleted_last.sql. The words of deleted messages do not come back.
drop trigger if exists messages_last_deleted on public.messages;
drop function if exists public._last_message_deleted();
update public.conversations c set last_message_type = m.type from public.messages m where m.id = c.last_message_id and c.last_message_type = 'deleted';
