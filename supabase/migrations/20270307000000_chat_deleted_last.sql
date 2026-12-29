-- The list of chats can say "this message was deleted" (docs/CHAT-ARCHITECTURE.md, "What a list says about the last message").
-- conversations.last_message_type becomes 'deleted' when the last message is taken away, whoever did it: until now a chat whose last words were deleted looked
-- like one without messages, a deleted photo was still called a photo, and words taken away by a moderator stayed in the list.
create or replace function public._last_message_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_type = 'deleted', last_message_preview = null where id = new.conversation_id and last_message_id = new.id;
  return null;
end;
$$;
revoke all on function public._last_message_deleted() from public, anon, authenticated;

drop trigger if exists messages_last_deleted on public.messages;
create trigger messages_last_deleted after update of deleted_at on public.messages
  for each row when (old.deleted_at is null and new.deleted_at is not null) execute function public._last_message_deleted();

update public.conversations c set last_message_type = 'deleted', last_message_preview = null
  from public.messages m where m.id = c.last_message_id and m.deleted_at is not null and c.last_message_type is distinct from 'deleted';
