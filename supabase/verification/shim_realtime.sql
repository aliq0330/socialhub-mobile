-- Local-only stand-ins for Supabase objects the Phase 4 migration references.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists realtime;
create table if not exists realtime.messages (id bigserial primary key, topic text, extension text);
create or replace function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
alter table realtime.messages enable row level security;
grant usage on schema realtime, extensions to anon, authenticated;
grant select, insert on realtime.messages to authenticated;
grant execute on function realtime.topic() to authenticated;
create publication supabase_realtime;
