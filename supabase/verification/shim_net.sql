-- Local-only stand-in for pg_net: it records the requests instead of sending them.
create schema if not exists net;
create table if not exists net.sent (id bigserial primary key, url text, body jsonb, headers jsonb);
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds integer default 5000) returns bigint
language sql as $$ insert into net.sent (url, body, headers) values (url, body, headers) returning id $$;
