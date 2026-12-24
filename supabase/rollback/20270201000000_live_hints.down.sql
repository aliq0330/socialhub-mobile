-- Undo 20270201000000_live_hints.sql: the hints go to Supabase Realtime only, as before. pg_net stays installed (it does nothing by itself).
create or replace function public._emit(topic text, ev text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send(payload, ev, topic, true);
  end if;
exception when others then
  null; -- a realtime hiccup must never roll back a message that was saved
end;
$$;

drop trigger if exists room_messages_live on public.room_messages;
drop function if exists public._on_room_message();
drop table if exists public.live_outbox;
drop function if exists public._live_send();
drop function if exists public._live_test();
drop function if exists public._live(text, text, jsonb, uuid[]);
drop table if exists public.live_link;
