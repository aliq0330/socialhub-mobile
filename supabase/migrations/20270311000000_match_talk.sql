-- Writing during a match, and gifts at the table (docs/MATCH-TALK.md). Additive and safe to run twice.
-- Rollback: supabase/rollback/20270311000000_match_talk.down.sql.
--  * A line written during a match of a "judged" game (manifest voice = judged) goes only to the people who may hear its writer: the same rule as the
--    voice chat (docs/VOICE.md). The games server says it through game_talk; until it has, nobody can write in such a match.
--  * Gifts between people of one room: no friendship needed and no daily limit, only the coins. A row of gifts is one booking that grows.

-- ============================================================ who may write to whom
create table if not exists public.game_talk (
  session_id uuid primary key references public.game_sessions (id) on delete cascade,
  room_id    uuid not null references public.game_rooms (id) on delete cascade,
  -- {user: {say, hear, note}} as in src/features/voice/talk/ears.ts; null = the match is over, everybody with everybody
  talk       jsonb,
  updated_at timestamptz not null default now()
);
alter table public.game_talk enable row level security;
revoke all on public.game_talk from public, anon, authenticated;
comment on table public.game_talk is 'Who may write to whom in a running match, as the games server says it. No client access: it would give roles away.';

create or replace function public.game_talk_set(p_room uuid, p_session uuid, p_talk jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_talk is not null and jsonb_typeof(p_talk) not in ('object', 'null') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_sessions s where s.id = p_session and s.room_id = p_room) then return false; end if;
  insert into public.game_talk as g (session_id, room_id, talk) values (p_session, p_room, nullif(p_talk, 'null'::jsonb))
  on conflict (session_id) do update set talk = excluded.talk, updated_at = now() where g.talk is distinct from excluded.talk;
  return true;
end;
$$;

alter table public.game_room_messages add column if not exists heard uuid[];
alter table public.game_room_messages add column if not exists note text;
comment on column public.game_room_messages.heard is 'Who may read the line besides its writer; null = everybody in the room.';

-- What I may do now: {judged, open, note}. For somebody who only watches a judged match, or whose rule has not arrived: open = false.
create or replace function public._game_ears(room uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s record;
  t public.game_talk;
begin
  select x.id into s from public.game_rooms r
    join public.games g on g.id = r.game_id and g.manifest->>'voice' = 'judged'
    join public.game_sessions x on x.room_id = r.id and x.status = 'in_progress'
   where r.id = room and r.status = 'in_progress' order by x.started_at desc limit 1;
  if s.id is null then return jsonb_build_object('judged', false, 'open', true, 'note', null); end if;
  select * into t from public.game_talk g where g.session_id = s.id;
  if t.session_id is null then return jsonb_build_object('judged', true, 'open', false, 'note', 'waiting'); end if;
  if t.talk is null then return jsonb_build_object('judged', false, 'open', true, 'note', null); end if;
  return jsonb_build_object('judged', true, 'open', coalesce(t.talk->me::text->>'say', '') <> '', 'say', t.talk->me::text->>'say',
    'note', case when t.talk ? me::text then t.talk->me::text->>'note' else 'watching' end, 'talk', t.talk);
end;
$$;

create or replace function public.game_room_talk(room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  -- never the rule itself: only what concerns me
  return public._game_ears(room, me) - 'talk' - 'say';
end;
$$;

create or replace function public.game_room_chat(room uuid, after_id bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'user', public._game_profile(x.user_id), 'user_id', x.user_id,
                                                       'body', x.body, 'created_at', x.created_at, 'mine', x.user_id = me, 'note', x.note) order by x.id), '[]'::jsonb)
    from (select m.* from public.game_room_messages m
           where m.room_id = room and m.id > coalesce(after_id, 0)
             and (m.user_id = me or not public.is_blocked_between(me, m.user_id))
             and (m.heard is null or m.user_id = me or me = any (m.heard))
           order by m.id desc limit 100) x);
end;
$$;

create or replace function public.game_room_say(room uuid, body text, client_id uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me    uuid := public._game_me();
  txt   text := btrim(coalesce(body, ''));
  mid   bigint;
  ears  jsonb;
  heard uuid[];
  skip  uuid[];
begin
  if client_id is null or char_length(txt) not between 1 and 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select m.id into mid from public.game_room_messages m where m.room_id = room and m.user_id = me and m.client_id = client_id;
  if mid is not null then return mid; end if;
  ears := public._game_ears(room, me);
  if not (ears->>'open')::boolean then raise exception 'chat_closed' using errcode = 'P0001'; end if;
  perform public._check_rate('game_chat');
  if (ears->>'judged')::boolean then
    -- people without a line in the rule only watch: they hear the channel of everybody ("a")
    select coalesce(array_agg(p.user_id) filter (where coalesce(ears->'talk'->p.user_id::text->'hear', '["a"]'::jsonb) ? (ears->>'say')), '{}'),
           array_agg(p.user_id) filter (where not coalesce(ears->'talk'->p.user_id::text->'hear', '["a"]'::jsonb) ? (ears->>'say'))
      into heard, skip
      from public.game_room_participants p where p.room_id = room and p.status = 'joined' and p.user_id <> me;
    if skip is null then heard := null; end if;
  end if;
  insert into public.game_room_messages (room_id, user_id, body, client_id, heard, note)
  values (room, me, txt, client_id, heard, case when heard is null then null else ears->>'note' end) returning id into mid;
  if heard is null then
    perform public._game_emit(room, 'chat');
  else
    -- whoever may not read it is not even told that something was written (at night that alone would say who the vampires are)
    perform public._live('game:' || room::text, 'changed', jsonb_build_object('room_id', room, 'kind', 'chat', 'at', now()), skip);
  end if;
  return mid;
end;
$$;

-- ============================================================ gifts at the table
alter table public.user_gifts add column if not exists amount integer not null default 1;
alter table public.user_gifts add column if not exists room_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_gifts_amount_check') then
    alter table public.user_gifts add constraint user_gifts_amount_check check (amount between 1 and 9999);
  end if;
end $$;
comment on column public.user_gifts.amount is 'How many of the gift; price is what all of them cost.';
comment on column public.user_gifts.room_id is 'The game room in which it was given (docs/MATCH-TALK.md); null = given to a friend elsewhere.';

insert into public.chat_limits (action, max_count, window_seconds, note)
values ('game_gift', 120, 60, 'steps of gift rows at a game table per user per minute (a guard against runaway clients, no limit of gifts)')
on conflict (action) do nothing;

-- `request` is one row of gifts, `total` how many of it there are by now: only what is new is paid, so a repeated or late call never costs twice.
create or replace function public.game_gift_send(room uuid, recipient uuid, gift text, total integer, request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me  uuid := public._game_me();
  g   public.gift_catalog;
  old public.user_gifts;
  more integer;
  w   jsonb;
begin
  if recipient is null or recipient = me or request is null or total is null or total not between 1 and 9999 then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if (select count(*) from public.game_room_participants p where p.room_id = room and p.user_id in (me, recipient) and p.status = 'joined') < 2 then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if public.is_blocked_between(me, recipient) then raise exception 'blocked' using errcode = 'P0001'; end if;
  -- both wallets in a fixed order, as in gift_send
  perform public._wallet_lock(least(me, recipient));
  perform public._wallet_lock(greatest(me, recipient));
  select * into old from public.user_gifts x where x.sender_id = me and x.id = request;
  if found and (old.recipient_id <> recipient or old.gift_id <> gift or old.room_id is distinct from room) then raise exception 'request_conflict' using errcode = 'P0001'; end if;
  more := total - coalesce(old.amount, 0);
  if more <= 0 then
    return jsonb_build_object('ok', true, 'replayed', true, 'total', old.amount, 'balance', (select balance from public.wallets where user_id = me));
  end if;
  perform public._check_rate('game_gift');
  select * into g from public.gift_catalog c where c.id = gift and c.is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  w := public._wallet_apply(me, -g.price_coins * more, 'gift', null, 'gift:' || request::text || ':' || total, jsonb_build_object('gift', g.id, 'to', recipient, 'amount', more));
  -- everybody at the table sees it, so it does not wait to be opened
  insert into public.user_gifts as u (sender_id, id, recipient_id, gift_id, price, amount, room_id, seen_at)
  values (me, request, recipient, g.id, g.price_coins * more, more, room, now())
  on conflict (sender_id, id) do update set amount = u.amount + excluded.amount, price = u.price + excluded.price;
  insert into public.notification_events (user_id, type, params, dedupe_key)
  select recipient, 'gift_received', jsonb_build_object('sender_name', coalesce(p.display_name, p.username, ''), 'gift_id', g.id, 'animation', g.animation),
         'gift:' || room::text || ':' || me::text
    from public.profiles p where p.id = me
  on conflict (user_id, dedupe_key) do nothing;
  perform public._emit('game:' || room::text, 'changed', jsonb_build_object('room_id', room, 'kind', 'gift', 'from', me, 'to', recipient, 'gift', g.id, 'total', total, 'row', request, 'at', now()));
  return jsonb_build_object('ok', true, 'replayed', false, 'total', total, 'price', g.price_coins * more, 'balance', (w->>'balance')::bigint);
end;
$$;

-- As before, only without the gifts of the tables in the daily limit.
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
  if (select count(*) from public.user_gifts x where x.sender_id = me and x.room_id is null and x.created_at >= (public._economy_day()::timestamp at time zone 'Europe/Istanbul'))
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

-- As before, with the number of gifts in a row.
create or replace function public.gift_history(direction text default 'all', lim integer default 30, before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 30), 100));
  rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'gift_id', x.gift_id, 'price', x.price, 'amount', x.amount, 'note', x.note, 'created_at', x.created_at,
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

revoke all on function public.game_talk_set(uuid, uuid, jsonb), public._game_ears(uuid, uuid), public.game_room_talk(uuid), public.game_room_chat(uuid, bigint),
  public.game_room_say(uuid, text, uuid), public.game_gift_send(uuid, uuid, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.game_room_talk(uuid), public.game_room_chat(uuid, bigint), public.game_room_say(uuid, text, uuid),
  public.game_gift_send(uuid, uuid, text, integer, uuid) to authenticated;
grant execute on function public.game_talk_set(uuid, uuid, jsonb) to service_role;
