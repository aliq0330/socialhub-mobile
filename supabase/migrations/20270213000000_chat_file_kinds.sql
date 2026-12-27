-- More kinds of files in a chat (docs/CHAT-ARCHITECTURE.md, "Files"): WAV recordings, PowerPoint, CSV and RTF. Sizes stay as they are.
-- The same lists stand in the app: src/features/chat/domain/validation.ts (a test compares them).
-- Safe to run twice. Rollback: supabase/rollback/20270213000000_chat_file_kinds.down.sql

create or replace function public._mime_ok(mtype text, mime text) returns boolean
language sql immutable set search_path = '' as $$
  select case mtype
    when 'image' then mime in ('image/jpeg', 'image/png', 'image/webp')
    when 'video' then mime in ('video/mp4', 'video/quicktime')
    when 'audio' then mime in ('audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a', 'audio/wav')
    when 'file'  then mime in ('application/pdf', 'text/plain', 'application/zip', 'application/msword',
                               'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                               'application/vnd.ms-excel',
                               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                               'application/vnd.ms-powerpoint',
                               'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                               'text/csv', 'application/rtf')
    else false
  end;
$$;

update storage.buckets set allowed_mime_types = array['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a', 'audio/wav'] where id = 'chat-audio';
update storage.buckets set allowed_mime_types = array['application/pdf', 'text/plain', 'application/zip', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'text/csv', 'application/rtf'] where id = 'chat-files';
