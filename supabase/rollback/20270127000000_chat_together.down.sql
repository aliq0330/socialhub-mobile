-- Rollback of 20270127000000_chat_together.sql: chats lose their chosen looks, the info page its shared content and numbers. No message is touched.
drop function if exists public.conversation_overview(uuid);
drop function if exists public.list_shared(uuid, text, bigint, integer);
drop function if exists public.set_chat_look(uuid, text);
drop index if exists public.messages_shared_links_idx;
drop index if exists public.messages_shared_files_idx;
drop index if exists public.messages_shared_media_idx;
alter table public.conversation_user_state drop constraint if exists conversation_user_state_look_check;
alter table public.conversation_user_state drop column if exists look;
