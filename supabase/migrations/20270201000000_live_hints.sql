-- Live hints through the relay on Cloudflare (docs/ROOMS-SERVER.md, "Canlı haberler").
--
-- The database stays the only author of what a phone is told ("a message was written", "the game changed"). Until now it handed these
-- hints to Supabase Realtime (`_emit`). Now it also hands them to the relay: everything one transaction has to say is collected in
-- `live_outbox` and leaves as one HTTP request when the transaction commits (pg_net sends it in the background).
--   * nothing here can make a message, a move or a deletion fail: every step swallows its own errors;
--   * nothing leaves before the deploy has written the address and the shared secret into `live_link` and seen a test request arrive;
--   * Supabase Realtime keeps getting the hints as well (`live_link.supabase`): older app versions and the app's fallback listen there.
-- The chat of a venue (`room_messages`) is told here too: until now only Postgres Changes carried it.
--
-- To undo: supabase/rollback/20270201000000_live_hints.down.sql
-- Checked by: supabase/verification/local_live_hints.py

-- pg_net exists on Supabase; a plain local Postgres does not have it (the verification brings a stand-in).
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
exception when others then
  raise notice 'pg_net could not be enabled: %', sqlerrm;
end $$;

-- One row, written by the deploy (tools/workers/link-live.mjs). No client role may read it: it holds the shared secret.
create table if not exists public.live_link (
  id         boolean primary key default true check (id),
  url        text not null check (url ~ '^https?://'),
  secret     text not null check (char_length(secret) >= 32),
  enabled    boolean not null default false,
  supabase   boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.live_link enable row level security;
revoke all on public.live_link from public, anon, authenticated;

-- What the running transaction still has to say. Empty again at every commit, so it need not survive a crash.
create unlogged table if not exists public.live_outbox (
  id   bigint generated always as identity primary key,
  tx   xid8 not null default pg_current_xact_id(),
  item jsonb not null
);
alter table public.live_outbox enable row level security;
revoke all on public.live_outbox from public, anon, authenticated;

-- Notes one hint for the relay. `skip`: people of the topic who must not get it (they blocked each other); the relay never tells anyone.
create or replace function public._live(topic text, ev text, payload jsonb, skip uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.live_link l where l.enabled) then
    insert into public.live_outbox (item)
    values (jsonb_strip_nulls(jsonb_build_object('t', topic, 'e', ev, 'x', to_jsonb(skip))) || jsonb_build_object('p', payload));
  end if;
exception when others then
  null; -- a hint must never roll back what was saved
end;
$$;

create or replace function public._live_send() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l     public.live_link;
  items jsonb[];
begin
  begin
    -- The first row's trigger takes everything of the transaction; the others find nothing.
    with gone as (delete from public.live_outbox o where o.tx = pg_current_xact_id() returning o.id, o.item)
    select array_agg(g.item order by g.id) into items from gone g;
    if items is null then return null; end if;
    select * into l from public.live_link where enabled;
  exception when others then
    return null;
  end;
  if l.url is null then return null; end if;
  begin
    for i in 0 .. (cardinality(items) - 1) / 200 loop
      perform net.http_post(
        url := l.url,
        body := to_jsonb(items[i * 200 + 1 : i * 200 + 200]),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || l.secret),
        timeout_milliseconds := 5000);
    end loop;
  exception when others then
    null;
  end;
  return null;
end;
$$;

-- The deploy's test: an empty list, sent under the same conditions as real hints. Returns the number of the request (net._http_response).
create or replace function public._live_test() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  l public.live_link;
begin
  select * into l from public.live_link;
  return net.http_post(
    url := l.url,
    body := '[]'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || l.secret),
    timeout_milliseconds := 5000);
end;
$$;

drop trigger if exists live_outbox_send on public.live_outbox;
create constraint trigger live_outbox_send after insert on public.live_outbox
  deferrable initially deferred for each row execute function public._live_send();

-- Every hint of the app goes through here (chat, inbox, notifications, games).
create or replace function public._emit(topic text, ev text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._live(topic, ev, payload); -- swallows its own errors
  begin
    if coalesce((select l.supabase from public.live_link l), true) and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
      perform realtime.send(payload, ev, topic, true);
    end if;
  exception when others then
    null; -- a realtime hiccup must never roll back a message that was saved
  end;
end;
$$;

-- The chat of a venue: a new message, and (new) a removed one. The select policy hides messages between people who blocked each other,
-- so they are left out here as well.
create or replace function public._on_room_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hidden uuid[];
begin
  if tg_op = 'INSERT' then
    select array_agg(p.user_id) into hidden from public.room_participants p
     where p.room_id = new.room_id and p.left_at is null and public.is_blocked_between(new.user_id, p.user_id);
    perform public._live('room:' || new.room_id::text || ':chat', 'message',
      jsonb_build_object('id', new.id, 'room_id', new.room_id, 'user_id', new.user_id, 'body', new.body, 'created_at', new.created_at), hidden);
  elsif new.deleted_at is not null and old.deleted_at is null then
    perform public._live('room:' || new.room_id::text || ':chat', 'removed', jsonb_build_object('id', new.id));
  end if;
  return null;
exception when others then
  return null;
end;
$$;

drop trigger if exists room_messages_live on public.room_messages;
create trigger room_messages_live after insert or update of deleted_at on public.room_messages
  for each row execute function public._on_room_message();

revoke execute on function public._live(text, text, jsonb, uuid[]), public._live_send(), public._live_test(), public._on_room_message(), public._emit(text, text, jsonb)
  from public, anon, authenticated;
