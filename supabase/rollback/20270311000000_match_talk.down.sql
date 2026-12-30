-- Takes 20270311000000_match_talk.sql back. Lines that only a side could read are deleted: the old functions would show them to everybody.
-- Gifts given at a table stay in the history as one gift with its whole price.
drop function if exists public.game_gift_send(uuid, uuid, text, integer, uuid);
drop function if exists public.game_room_talk(uuid);
drop function if exists public.game_talk_set(uuid, uuid, jsonb);
create or replace function public.game_room_chat(room uuid, after_id bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'user', public._game_profile(x.user_id), 'user_id', x.user_id,
                                                       'body', x.body, 'created_at', x.created_at, 'mine', x.user_id = me) order by x.id), '[]'::jsonb)
    from (select m.* from public.game_room_messages m
           where m.room_id = room and m.id > coalesce(after_id, 0)
             and (m.user_id = me or not public.is_blocked_between(me, m.user_id))
           order by m.id desc limit 100) x);
end;
$$;

create or replace function public.game_room_say(room uuid, body text, client_id uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me  uuid := public._game_me();
  txt text := btrim(coalesce(body, ''));
  mid bigint;
begin
  if client_id is null or char_length(txt) not between 1 and 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select m.id into mid from public.game_room_messages m where m.room_id = room and m.user_id = me and m.client_id = client_id;
  if mid is not null then return mid; end if;
  perform public._check_rate('game_chat');
  insert into public.game_room_messages (room_id, user_id, body, client_id) values (room, me, txt, client_id) returning id into mid;
  perform public._game_emit(room, 'chat');
  return mid;
end;
$$;

create or replace function public.gift_send(recipient uuid, gift text, request uuid, note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  g   public.gift_catalog;
  old public.user_gifts;
  w   jsonb;
  sender_name text;
begin
  if recipient is null or recipient = me or request is null then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if note is not null and char_length(note) > 140 then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = recipient) then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- Both wallets in a fixed (id) order: two users gifting each other at the same moment cannot deadlock.
  perform public._wallet_lock(least(me, recipient));
  perform public._wallet_lock(greatest(me, recipient));
  select * into old from public.user_gifts x where x.sender_id = me and x.id = request;
  if found then
    if old.recipient_id <> recipient or old.gift_id <> gift then raise exception 'request_conflict' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'balance', (select balance from public.wallets where user_id = me));
  end if;
  perform public._check_rate('gift_send');
  select * into g from public.gift_catalog c where c.id = gift and c.is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public.is_blocked_between(me, recipient) then raise exception 'blocked' using errcode = 'P0001'; end if;
  if not public.are_friends(me, recipient) then raise exception 'not_friends' using errcode = 'P0001'; end if;
  if (select count(*) from public.user_gifts x where x.sender_id = me and x.created_at >= (public._economy_day()::timestamp at time zone 'Europe/Istanbul'))
     >= coalesce(public._setting('gift_daily_max'), 20) then
    raise exception 'gift_limit' using errcode = 'P0001';
  end if;
  w := public._wallet_apply(me, -g.price_coins, 'gift', null, 'gift:' || request::text, jsonb_build_object('gift', g.id, 'to', recipient));
  insert into public.user_gifts (sender_id, id, recipient_id, gift_id, price, note) values (me, request, recipient, g.id, g.price_coins, nullif(btrim(note), ''));
  select coalesce(p.display_name, p.username) into sender_name from public.profiles p where p.id = me;
  insert into public.notification_events (user_id, type, params, dedupe_key)
  values (recipient, 'gift_received', jsonb_build_object('sender_name', coalesce(sender_name, ''), 'gift_id', g.id, 'animation', g.animation), 'gift:' || request::text)
  on conflict (user_id, dedupe_key) do nothing;
  return jsonb_build_object('ok', true, 'replayed', false, 'price', g.price_coins, 'balance', (w->>'balance')::bigint);
end;
$$;

create or replace function public.gift_history(direction text default 'all', lim integer default 30, before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 30), 100));
  rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'gift_id', x.gift_id, 'price', x.price, 'note', x.note, 'created_at', x.created_at,
           'direction', case when x.sender_id = me then 'sent' else 'received' end,
           'seen', x.seen_at is not null,
           'other', public._game_profile(case when x.sender_id = me then x.recipient_id else x.sender_id end),
           'animation', (select c.animation from public.gift_catalog c where c.id = x.gift_id)) order by x.created_at desc), '[]'::jsonb)
    into rows
  from (select * from public.user_gifts g
        where ((direction in ('all', 'sent') and g.sender_id = me) or (direction in ('all', 'received') and g.recipient_id = me))
          and (before is null or g.created_at < before)
        order by g.created_at desc limit n) x;
  return jsonb_build_object('gifts', rows, 'unseen', (select count(*) from public.user_gifts g where g.recipient_id = me and g.seen_at is null),
                            'next_before', case when jsonb_array_length(rows) = n then rows->(n - 1)->>'created_at' end);
end;
$$;

drop function if exists public._game_ears(uuid, uuid);
drop table if exists public.game_talk;
delete from public.game_room_messages where heard is not null;
alter table public.game_room_messages drop column if exists heard;
alter table public.game_room_messages drop column if exists note;
alter table public.user_gifts drop constraint if exists user_gifts_amount_check;
alter table public.user_gifts drop column if exists amount;
alter table public.user_gifts drop column if exists room_id;
delete from public.chat_limits where action = 'game_gift';
