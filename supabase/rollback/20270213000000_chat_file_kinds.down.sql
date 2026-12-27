-- Rollback of 20270213000000_chat_file_kinds.sql: WAV, PowerPoint, CSV and RTF are refused again. Files already sent stay and can still be opened.
create or replace function public._mime_ok(mtype text, mime text) returns boolean
language sql immutable set search_path = '' as $$
  select case mtype
    when 'image' then mime in ('image/jpeg', 'image/png', 'image/webp')
    when 'video' then mime in ('video/mp4', 'video/quicktime')
    when 'audio' then mime in ('audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a')
    when 'file'  then mime in ('application/pdf', 'text/plain', 'application/zip', 'application/msword',
                               'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                               'application/vnd.ms-excel',
                               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    else false
  end;
$$;
update storage.buckets set allowed_mime_types = array['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a'] where id = 'chat-audio';
update storage.buckets set allowed_mime_types = array['application/pdf', 'text/plain', 'application/zip', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] where id = 'chat-files';
