-- Local-only additions for the chat migrations: a recording stand-in for realtime.send, and storage.objects columns.
create table if not exists realtime.sent (id bigserial primary key, topic text, event text, payload jsonb);
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
language sql as $$ insert into realtime.sent (topic, event, payload) values (topic, event, payload) $$;
grant select on realtime.sent to authenticated;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage, select on all sequences in schema realtime to authenticated;

-- real Supabase grants table privileges on storage.objects to authenticated; RLS policies then decide.
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;

-- real Supabase keeps the object size in storage.objects.metadata ->> 'size' (the post migration reads it)
alter table storage.objects add column if not exists metadata jsonb;
