-- Games and gifts inside a chat (docs/CHAT-GAMES.md). Additive and idempotent.
--
--  * A game in a chat is an ordinary text message ("🎮 Mini Golf", what an older app, the search and a notification show) whose metadata says
--    `chat_game`; the game itself lives in chat_games. Three kinds:
--      solo  everybody plays the same course alone when they like, the scores are compared (Basket, Mini Golf, Bowling);
--      turn  two people in turn on one board, a day for every turn (Dörtle, Amiral Battı, Bilardo);
--      live  both at once: a private game room that starts when the second one comes in (Hava Hokeyi, Kafa Topu).
--  * The rules are judged by the Edge Function `game-referee` like every other match (chat_judge_open / chat_judge_commit, service role only).
--    A phone never says a score. What somebody else has scored is told only to those who have played themselves.
--  * A finished game is written into the ordinary tables (game_rooms, game_sessions, game_results), so coins, XP, missions and the bond of two
--    friends come from the one place that books them; only so many of them a day pay.
--  * A gift sent in a chat is an ordinary gift (gift_send) with a message of the same id.
--  * Air hockey is no chip game any more: its tables close, no balance and no booking is touched.

create table if not exists public.chat_game_kinds (
  game_id    text primary key references public.games (id) on delete cascade,
  kind       text not null check (kind in ('solo', 'turn', 'live')),
  max_seats  smallint not null default 2 check (max_seats between 2 and 6),
  settings   jsonb not null default '{}'::jsonb,
  sort_order smallint not null default 0,
  is_active  boolean not null default true
);
create table if not exists public.chat_games (
  message_id      uuid primary key references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  game_id         text not null references public.games (id),
  kind            text not null check (kind in ('solo', 'turn', 'live')),
  seats           uuid[] not null check (cardinality(seats) between 1 and 6),
  max_seats       smallint not null,
  in_group        boolean not null default false,
  settings        jsonb not null default '{}'::jsonb,
  seed            text not null default gen_random_uuid()::text,
  status          text not null default 'playing' check (status in ('open', 'playing', 'over', 'void')),
  state           jsonb,
  phase           text not null default 'start',
  round           integer not null default 0,
  moves           integer not null default 0,
  waiting         uuid[] not null default '{}',
  recent_actions  uuid[] not null default '{}',
  deadline        timestamptz,
  room_id         uuid references public.game_rooms (id) on delete set null,
  winners         uuid[] not null default '{}',
  reason          text,
  version         integer not null default 1,
  nudged_at       timestamptz,
  created_at      timestamptz not null default now(),
  ended_at        timestamptz
);
create index if not exists chat_games_conversation_idx on public.chat_games (conversation_id, status, ended_at desc);
create index if not exists chat_games_deadline_idx on public.chat_games (deadline) where status in ('open', 'playing');
create index if not exists chat_games_room_idx on public.chat_games (room_id) where room_id is not null;
create index if not exists chat_games_game_idx on public.chat_games (game_id);

-- One person's own round of a solo game: the match as the referee stores it, and the moves with their moments (to watch it afterwards).
create table if not exists public.chat_game_plays (
  message_id     uuid not null references public.chat_games (message_id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  status         text not null default 'playing' check (status in ('playing', 'done', 'missed')),
  state          jsonb,
  phase          text not null default 'start',
  round          integer not null default 0,
  deadline       timestamptz,
  version        integer not null default 0,
  recent_actions uuid[] not null default '{}',
  begun_ms       bigint,
  tape           jsonb not null default '[]'::jsonb,
  score          integer,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  primary key (message_id, user_id)
);
create index if not exists chat_game_plays_user_idx on public.chat_game_plays (user_id);

-- No policy: only the functions below read and write them.
alter table public.chat_game_kinds enable row level security;
alter table public.chat_games enable row level security;
alter table public.chat_game_plays enable row level security;
revoke all on public.chat_game_kinds, public.chat_games, public.chat_game_plays from public, anon, authenticated;

-- The same list as src/features/games/chat/engine/kinds.ts (a test compares them).
insert into public.chat_game_kinds (game_id, kind, max_seats, settings, sort_order) values
  ('hoops', 'solo', 6, '{"racks": 1, "seconds": 30, "aid": "normal", "moving": "off"}', 1),
  ('golf', 'solo', 6, '{"holes": 1, "course": "mixed", "seconds": 120}', 2),
  ('bowling', 'solo', 6, '{"frames": 3, "seconds": 60, "oil": "house", "rails": "off"}', 3),
  ('fourup', 'turn', 2, '{"rounds": 1, "columns": 7, "seconds": 90}', 4),
  ('battleship', 'turn', 2, '{"mode": "salvo", "again": "off", "seconds": 60}', 5),
  ('pool', 'turn', 2, '{"mode": "eight", "frames": 1, "guide": "long", "call": "off", "seconds": 60}', 6),
  ('hockey', 'live', 2, '{"goals": 5, "length": 90, "speed": "normal", "extras": "on"}', 7),
  ('headball', 'live', 2, '{"length": 60, "goals": 5, "extras": "on"}', 8)
on conflict (game_id) do update set kind = excluded.kind, max_seats = excluded.max_seats, settings = excluded.settings, sort_order = excluded.sort_order;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('chat_game_create', 30, 3600, 'games a person starts in chats in an hour'),
  ('chat_game_act', 60, 60, 'joining, giving up and nudging in chat games in a minute'),
  ('chat_game_paid', 10, 0, 'finished chat games a day that pay coins and XP')
on conflict (action) do nothing;

update public.chip_tables set is_active = false where game_id = 'hockey' and is_active;
update public.chip_games set is_active = false where game_id = 'hockey' and is_active;

-- As in 20270221000000_game_groups.sql, plus the news of chat games.
create or replace function public._notification_kind(typ text) returns text
language sql immutable set search_path = '' as $$
  -- the key in user_settings.notification_preferences; '' = only the master switch decides; null = always delivered (it is about the account itself)
  select case
    when typ in ('account_restricted', 'restriction_lifted', 'content_removed', 'report_update', 'appeal_decided') then null
    when typ in ('post_like', 'comment_like', 'post_comment', 'comment_reply', 'followed_tag_post') then 'posts'
    when typ in ('mention', 'post_mention') then 'mentions'
    when typ in ('game_invite', 'crew_invite', 'chat_game_turn', 'chat_game_nudge', 'chat_game_over') then 'game_invites'
    when typ in ('gift_received', 'level_up') then 'rewards'
    when typ in ('community_announcement', 'community_invite', 'community_join_request') then 'communities'
    when typ = 'event_starting_soon' then 'event_reminders'
    when typ = 'friend_request_received' then 'friend_requests'
    else ''
  end;
$$;

-- ---------------------------------------------------------------------------
-- Inside
-- ---------------------------------------------------------------------------
-- A message whose card has news says a higher number and is announced again to everybody who looks at the chat.
create or replace function public._card_moved(mid uuid, key text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  update public.messages x set metadata = x.metadata || jsonb_build_object(key, coalesce(case when jsonb_typeof(x.metadata -> key) = 'number' then (x.metadata ->> key)::bigint end, 0) + 1)
   where x.id = mid and x.deleted_at is null returning * into m;
  if m.id is not null then perform public._emit('chat:' || m.conversation_id::text, 'message_updated', public._message_json(m)); end if;
end;
$$;

-- News for one person, in place of the older unread ones about the same game.
create or replace function public._chat_game_tell(g public.chat_games, uid uuid, typ text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null or uid is null or not public._message_notify_ok(uid, actor, g.conversation_id, case when g.in_group then 'group' else 'direct' end) then return; end if;
  delete from public.notification_events e where e.user_id = uid and e.message_id = g.message_id and e.type in ('chat_game_turn', 'chat_game_nudge') and e.read_at is null;
  insert into public.notification_events (user_id, type, params, conversation_id, message_id, dedupe_key)
  values (uid, typ, jsonb_build_object('sender_name', public._shown_name(actor), 'game_id', g.game_id), g.conversation_id, g.message_id, 'chatgame:' || g.message_id::text || ':' || g.version::text || ':' || typ)
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- The finished game in the ordinary tables: who played, and who won. Never undoes the game.
create or replace function public._chat_game_book(g public.chat_games) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who  uuid[];
  rid  uuid;
  sid  uuid;
  pays int := public._limit('chat_game_paid');
begin
  if g.kind = 'solo' then select array_agg(p.user_id order by p.finished_at, p.user_id) into who from public.chat_game_plays p where p.message_id = g.message_id and p.status = 'done';
  else who := g.seats; end if;
  if coalesce(cardinality(who), 0) < 2 then return; end if;
  insert into public.game_rooms (game_id, host_id, name, visibility, code, status, min_players, max_players, settings)
  values (g.game_id, who[1], coalesce((select left(btrim(m.content), 60) from public.messages m where m.id = g.message_id and btrim(m.content) <> ''), g.game_id), 'private', public._game_code(), 'completed', 2, greatest(2, g.max_seats), g.settings)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready, status, left_at) select rid, u, 'player', true, 'left', now() from unnest(who) u;
  insert into public.game_sessions (room_id, game_id, status, players, state, phase, version, started_at, completed_at)
  values (rid, g.game_id, 'completed', who, jsonb_build_object('settings', g.settings), 'done', 1, now(), now()) returning id into sid;
  with t as (
    select u as uid, coalesce(case when g.kind = 'solo' then (select p.score from public.chat_game_plays p where p.message_id = g.message_id and p.user_id = u)
                                   else (g.state -> 'scores' ->> u::text)::int end, 0) as sc,
           coalesce((select extract(epoch from (p.finished_at - p.started_at))::int from public.chat_game_plays p where p.message_id = g.message_id and p.user_id = u), 60) as secs,
           coalesce((select c.min_play_seconds from public.game_reward_configs c where c.game_id = g.game_id and c.is_active), 0) as least_s,
           (select count(*) from public.game_results r where r.user_id = u and r.metadata @> '{"chat": true}'
              and r.created_at >= (public._economy_day()::timestamp at time zone 'Europe/Istanbul')) < pays as paid
      from unnest(who) u
  ), r as (select t.*, case when g.kind = 'solo' then rank() over (order by t.sc desc) when cardinality(g.winners) <> 1 or t.uid = any (g.winners) then 1 else 2 end as rk from t)
  insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata)
  select sid, r.uid, g.game_id, rid, r.sc, r.rk,
         case when cardinality(g.winners) = 1 and r.uid = g.winners[1] then 'win' when r.uid = any (g.winners) or cardinality(g.winners) = 0 then 'draw' else 'loss' end,
         -- a match of no length is not paid (game_reward_configs.min_play_seconds); a chat game is always a short one
         case when r.paid then least(greatest(r.secs, r.least_s), greatest(120, r.least_s)) else 0 end,
         jsonb_build_object('left', false, 'players', cardinality(who), 'chat', true)
  from r;
exception when others then raise warning 'chat game % not booked: %', g.message_id, sqlerrm;
end;
$$;

-- `why`: played | time | resigned; `won` = nobody (empty) for a draw.
create or replace function public._chat_game_finish(mid uuid, why text, won uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g  public.chat_games;
  u  uuid;
  me uuid := (select auth.uid());
begin
  update public.chat_games x set status = 'over', winners = coalesce(won, '{}'), reason = why, waiting = '{}', deadline = null, ended_at = now(), version = x.version + 1
   where x.message_id = mid and x.status in ('open', 'playing') returning * into g;
  if not found then return; end if;
  if why = 'played' and g.kind <> 'live' then perform public._chat_game_book(g); end if;
  perform public._card_moved(mid, 'chat_game');
  if g.kind <> 'live' and why <> 'time' then
    foreach u in array g.seats loop
      if u is distinct from me then perform public._chat_game_tell(g, u, 'chat_game_over'); end if;
    end loop;
  end if;
end;
$$;

create or replace function public._chat_game_void(mid uuid, why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_games x set status = 'void', reason = why, waiting = '{}', deadline = null, ended_at = now(), version = x.version + 1 where x.message_id = mid and x.status in ('open', 'playing');
  if found then perform public._card_moved(mid, 'chat_game'); end if;
end;
$$;

-- Everybody has played, or the day is over: the best score wins.
create or replace function public._chat_game_settle_solo(mid uuid, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n   int;
  won uuid[];
begin
  -- a round that was begun counts as far as it got; whoever did not come has missed it
  update public.chat_game_plays p set status = case when p.score is null then 'missed' else 'done' end, finished_at = now() where p.message_id = mid and p.status = 'playing';
  insert into public.chat_game_plays (message_id, user_id, status, finished_at)
  select g.message_id, u, 'missed', now() from public.chat_games g cross join unnest(g.seats) u where g.message_id = mid and exists (select 1 from public.profiles p where p.id = u)
  on conflict do nothing;
  select count(*) into n from public.chat_game_plays p where p.message_id = mid and p.status = 'done';
  if n = 0 then perform public._chat_game_void(mid, 'time'); return; end if;
  select array_agg(p.user_id) into won from public.chat_game_plays p where p.message_id = mid and p.status = 'done'
     and p.score = (select max(q.score) from public.chat_game_plays q where q.message_id = mid and q.status = 'done');
  if n > 1 and cardinality(won) = n then won := '{}'; end if;
  perform public._chat_game_finish(mid, case when n > 1 then 'played' else 'time' end, won);
end;
$$;

create or replace function public._chat_game_expire(mid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.chat_games;
begin
  select * into g from public.chat_games x where x.message_id = mid and x.status in ('open', 'playing') and x.deadline < now() for update;
  if not found then return; end if;
  if g.kind = 'solo' then perform public._chat_game_settle_solo(mid, 'time');
  elsif g.kind = 'turn' and g.status = 'playing' and g.moves > 0 and cardinality(g.waiting) = 1 then
    perform public._chat_game_finish(mid, 'time', array(select u from unnest(g.seats) u where u <> all (g.waiting)));
  else perform public._chat_game_void(mid, 'time'); end if;
end;
$$;

create or replace function public.chat_game_sweep() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select x.message_id from public.chat_games x where x.status in ('open', 'playing') and x.deadline < now() order by x.deadline limit 200 loop
    begin
      perform public._chat_game_expire(r.message_id);
      n := n + 1;
    exception when others then raise warning 'chat game % not swept: %', r.message_id, sqlerrm;
    end;
  end loop;
  return n;
end;
$$;

-- How two people stand in this chat: only finished games count.
create or replace function public._chat_game_record(cid uuid, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('me', count(*) filter (where me = any (g.winners)), 'other', count(*) filter (where cardinality(g.winners) > 0 and me <> all (g.winners)),
                            'draws', count(*) filter (where cardinality(g.winners) = 0))
    from public.chat_games g where g.conversation_id = cid and g.status = 'over';
$$;

-- The card as this person may see it: another one's score only after one's own round.
-- Not STABLE on purpose: it must see what the same call has just closed (_chat_game_of).
create or replace function public._chat_game_json(g public.chat_games, me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine  public.chat_game_plays;
  shown boolean;
  seat  boolean := me = any (g.seats);
  live  jsonb;
begin
  select * into mine from public.chat_game_plays p where p.message_id = g.message_id and p.user_id = me;
  shown := g.status = 'over' or coalesce(mine.status = 'done', false);
  if g.kind = 'live' and g.status = 'over' then
    select jsonb_object_agg(r.user_id, r.score) into live from public.game_results r where r.session_id = (select s.id from public.game_sessions s where s.room_id = g.room_id and s.status = 'completed' order by s.completed_at limit 1);
  end if;
  return jsonb_build_object(
    'message_id', g.message_id, 'conversation_id', g.conversation_id, 'game_id', g.game_id, 'kind', g.kind, 'status', g.status, 'version', g.version, 'in_group', g.in_group,
    'max_seats', g.max_seats, 'deadline', g.deadline, 'reason', g.reason, 'winners', to_jsonb(g.winners), 'created_at', g.created_at, 'now', now(),
    'players', (select jsonb_agg(jsonb_build_object('user_id', u, 'user', public._game_profile(u),
        'status', case when g.kind = 'solo' then coalesce(p.status, 'waiting') when u = any (g.waiting) then 'turn' else 'waiting' end,
        'score', case when g.kind = 'solo' then case when p.status = 'done' and (shown or u = me) then p.score end
                      when g.kind = 'live' then (live ->> u::text)::int
                      when g.status = 'over' then (g.state -> 'scores' ->> u::text)::int end,
        'hidden', coalesce(g.kind = 'solo' and p.status = 'done' and not shown and u <> me, false)) order by n)
      from unnest(g.seats) with ordinality s (u, n) left join public.chat_game_plays p on p.message_id = g.message_id and p.user_id = s.u),
    'seated', seat,
    'room_id', case when g.kind = 'live' and g.status in ('open', 'playing') and seat then g.room_id end,
    'can_play', g.status = 'playing' and case g.kind when 'solo' then coalesce(mine.status, 'playing') = 'playing' and (seat or (g.in_group and cardinality(g.seats) < g.max_seats)) when 'turn' then seat and me = any (g.waiting) else false end,
    'can_join', g.status = 'open' and not seat and cardinality(g.seats) < g.max_seats,
    'can_watch', g.kind = 'solo' and shown,
    'can_nudge', seat and g.status = 'playing' and (g.nudged_at is null or g.nudged_at < now() - interval '4 hours')
                 and case g.kind when 'turn' then cardinality(g.waiting) > 0 and me <> all (g.waiting) when 'solo' then not g.in_group and coalesce(mine.status = 'done', false) else false end,
    'record', case when not g.in_group and g.status = 'over' then public._chat_game_record(g.conversation_id, me) end);
end;
$$;

-- The match itself for the player's screen.
create or replace function public._chat_game_picture(g public.chat_games, me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.chat_game_plays; play jsonb;
begin
  if g.kind = 'solo' then
    select * into p from public.chat_game_plays x where x.message_id = g.message_id and x.user_id = me;
    if p.state is not null then
      play := jsonb_build_object('players', jsonb_build_array(me), 'phase', p.phase, 'round', p.round, 'version', p.version, 'deadline', p.deadline, 'started_at', p.started_at,
        'scores', coalesce(p.state -> 'scores', '{}'::jsonb), 'view', p.state -> 'views' -> me::text, 'done', p.status = 'done');
    end if;
  elsif g.kind = 'turn' and me = any (g.seats) and g.state is not null then
    play := jsonb_build_object('players', to_jsonb(g.seats), 'phase', g.phase, 'round', g.round, 'version', g.version, 'deadline', null, 'started_at', g.created_at,
      'scores', coalesce(g.state -> 'scores', '{}'::jsonb), 'view', g.state -> 'views' -> me::text, 'done', g.status = 'over');
  end if;
  return jsonb_build_object('card', public._chat_game_json(g, me), 'play', play);
end;
$$;

-- The game of a message this person may read; its time is looked at first.
create or replace function public._chat_game_of(mid uuid, me uuid) returns public.chat_games
language plpgsql security definer set search_path = '' as $$
declare g public.chat_games;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select x.* into g from public.chat_games x join public.messages m on m.id = x.message_id and m.deleted_at is null where x.message_id = mid;
  if not found or not public._can_read(g.conversation_id, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if g.status in ('open', 'playing') and g.deadline < now() then
    perform public._chat_game_expire(mid);
    select * into g from public.chat_games x where x.message_id = mid;
  end if;
  return g;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the app calls
-- ---------------------------------------------------------------------------
create or replace function public.chat_game_state(message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  return public._chat_game_json(public._chat_game_of(message, me), me);
end;
$$;

create or replace function public.chat_game_picture(message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  return public._chat_game_picture(public._chat_game_of(message, me), me);
end;
$$;

-- Which games this chat offers, how the people in it stand, and what waits for me.
create or replace function public.chat_game_board(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  ctype text;
  week  timestamptz := date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select c.type into ctype from public.conversations c where c.id = cid;
  if ctype is null or ctype not in ('direct', 'group') or not public._can_read(cid, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'games', (select coalesce(jsonb_agg(k.game_id order by k.sort_order), '[]'::jsonb) from public.chat_game_kinds k join public.games g on g.id = k.game_id and g.is_active where k.is_active and public._game_open(k.game_id, me)),
    'record', case when ctype = 'direct' then public._chat_game_record(cid, me) end,
    'week', case when ctype = 'group' then (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(w.u), 'wins', w.n) order by w.n desc, w.first), '[]'::jsonb) from (
        select u, count(*) as n, min(g.ended_at) as first from public.chat_games g cross join unnest(g.winners) u
         where g.conversation_id = cid and g.status = 'over' and g.ended_at >= week and public._member_role(cid, u) is not null group by u order by count(*) desc, min(g.ended_at) limit 5) w) else '[]'::jsonb end,
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('message_id', q.message_id, 'game_id', q.game_id) order by q.deadline), '[]'::jsonb) from (
        select g.message_id, g.game_id, g.deadline from public.chat_games g join public.messages m on m.id = g.message_id and m.deleted_at is null
         where g.conversation_id = cid and g.status = 'playing' and g.deadline > now() and me = any (g.seats)
           and case g.kind when 'turn' then me = any (g.waiting) when 'solo' then not exists (select 1 from public.chat_game_plays p where p.message_id = g.message_id and p.user_id = me and p.status <> 'playing') else false end
         order by g.deadline limit 20) q));
end;
$$;

create or replace function public.chat_game_create(cid uuid, game text, words text, client_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  k     public.chat_game_kinds;
  ctype text;
  other uuid;
  body  text := btrim(regexp_replace(coalesce(words, ''), '\s+', ' ', 'g'));
  sent  jsonb;
  rid   uuid;
begin
  select c.type into ctype from public.conversations c where c.id = cid;
  if ctype is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if ctype not in ('direct', 'group') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if char_length(body) not between 1 and 120 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- the same send again after a lost answer
  if client_id is not null and exists (select 1 from public.chat_games x join public.messages m on m.id = x.message_id where x.message_id = client_id and m.sender_id = me and x.conversation_id = cid) then
    return (select public._message_json(m) from public.messages m where m.id = client_id);
  end if;
  if client_id is not null and exists (select 1 from public.messages m where m.id = client_id) then raise exception 'conflict' using errcode = 'P0001'; end if;
  select x.* into k from public.chat_game_kinds x join public.games g on g.id = x.game_id and g.is_active where x.game_id = game and x.is_active;
  if not found or not public._game_open(game, me) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  perform public._check_rate('chat_game_create');
  if (select count(*) from public.chat_games x where x.conversation_id = cid and x.seats[1] = me and x.status in ('open', 'playing')) >= 12 then raise exception 'too_many_games' using errcode = 'P0001'; end if;
  if ctype = 'direct' then other := public._other_member(cid, me); end if;
  -- every right to write here is checked by send_message
  sent := public.send_message(cid, 'text', body, client_id, null, '[]'::jsonb, '{}'::uuid[], jsonb_build_object('chat_game', 1, 'game_id', game));
  if k.kind = 'live' then
    perform public._game_check_active_rooms(me);
    insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, allow_spectators, settings)
    values (game, me, left(body, 60), 'private', public._game_code(), 2, 2, false, public._game_settings(game, k.settings)) returning id into rid;
    insert into public.game_room_participants (room_id, user_id, role, is_ready) values (rid, me, 'player', true);
  end if;
  insert into public.chat_games (message_id, conversation_id, game_id, kind, seats, max_seats, in_group, settings, status, waiting, deadline, room_id)
  values ((sent ->> 'id')::uuid, cid, game, k.kind,
          case when k.kind <> 'live' and ctype = 'direct' and other is not null then array[me, other] else array[me] end,
          case when ctype = 'direct' then 2 else k.max_seats end, ctype = 'group', k.settings,
          case when k.kind = 'live' or (k.kind = 'turn' and ctype = 'group') then 'open' else 'playing' end,
          case when k.kind = 'turn' and ctype = 'direct' then array[me] else '{}'::uuid[] end,
          now() + case when k.kind = 'live' then interval '15 minutes' else interval '24 hours' end, rid);
  return sent;
end;
$$;

-- "Ben varım": the second player of a challenge, or of a live game (which starts at once).
create or replace function public.chat_game_join(message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  g   public.chat_games := public._chat_game_of(message, me);
  r   public.game_rooms;
  s   public.game_sessions;
  res jsonb;
begin
  perform public._check_rate('chat_game_act');
  select * into g from public.chat_games x where x.message_id = message for update;
  if me = any (g.seats) then return public._chat_game_json(g, me); end if;
  if g.status <> 'open' or cardinality(g.seats) >= g.max_seats then raise exception 'too_late' using errcode = 'P0001'; end if;
  if public.is_blocked_between(me, g.seats[1]) then raise exception 'blocked' using errcode = 'P0001'; end if;
  if not public._can_post(g.conversation_id, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not public._game_open(g.game_id, me) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  if g.kind = 'live' then
    perform public._game_join(g.room_id, me, false, true);
    select * into r from public.game_rooms where id = g.room_id for update;
    if r.status = 'waiting' then
      update public.game_room_participants set is_ready = true where room_id = r.id and status = 'joined';
      insert into public.game_sessions (room_id, game_id, players, state, phase, version)
      values (r.id, r.game_id, array[g.seats[1], me], jsonb_build_object('settings', r.settings), 'start', 0) returning * into s;
      res := public._game_dispatch(s, 'init', r.host_id, '{}'::jsonb);
      update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = r.id;
      perform public._game_apply(s, res, r.host_id, null);
    end if;
    update public.chat_games x set seats = x.seats || me, status = 'playing', deadline = now() + interval '30 minutes', version = x.version + 1 where x.message_id = message returning * into g;
  else
    update public.chat_games x set seats = x.seats || me, status = 'playing', waiting = array[me], deadline = now() + interval '24 hours', version = x.version + 1 where x.message_id = message returning * into g;
  end if;
  perform public._card_moved(message, 'chat_game');
  return public._chat_game_json(g, me);
end;
$$;

-- Giving up a duel, or taking a challenge back that nobody has answered.
create or replace function public.chat_game_resign(message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  g  public.chat_games := public._chat_game_of(message, me);
begin
  perform public._check_rate('chat_game_act');
  select * into g from public.chat_games x where x.message_id = message for update;
  if me <> all (g.seats) then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  if g.status = 'open' and g.kind = 'turn' then perform public._chat_game_void(message, 'cancelled');
  elsif g.status = 'playing' and g.kind = 'turn' then
    if g.moves = 0 then perform public._chat_game_void(message, 'cancelled');
    else perform public._chat_game_finish(message, 'resigned', array(select u from unnest(g.seats) u where u <> me)); end if;
  else raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  select * into g from public.chat_games x where x.message_id = message;
  return public._chat_game_json(g, me);
end;
$$;

create or replace function public.chat_game_nudge(message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  g  public.chat_games := public._chat_game_of(message, me);
  u  uuid;
begin
  perform public._check_rate('chat_game_act');
  select * into g from public.chat_games x where x.message_id = message for update;
  if not (public._chat_game_json(g, me) ->> 'can_nudge')::boolean then raise exception 'too_early' using errcode = 'P0001'; end if;
  update public.chat_games x set nudged_at = now(), version = x.version + 1 where x.message_id = message returning * into g;
  foreach u in array case when g.kind = 'turn' then g.waiting else array(select x from unnest(g.seats) x where x <> me) end loop
    perform public._chat_game_tell(g, u, 'chat_game_nudge');
  end loop;
  perform public._card_moved(message, 'chat_game');
  return public._chat_game_json(g, me);
end;
$$;

-- Somebody's round, to be watched: the seed and the moves with their moments. Only for those who may see the scores.
create or replace function public.chat_game_tape(message uuid, player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  g  public.chat_games := public._chat_game_of(message, me);
  p  public.chat_game_plays;
begin
  if not (public._chat_game_json(g, me) ->> 'can_watch')::boolean then raise exception 'too_early' using errcode = 'P0001'; end if;
  select * into p from public.chat_game_plays x where x.message_id = message and x.user_id = player and x.status = 'done';
  if not found or p.begun_ms is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return jsonb_build_object('game_id', g.game_id, 'seed', g.seed, 'settings', g.settings, 'user', public._game_profile(player), 'user_id', player, 'score', p.score, 'tape', p.tape);
end;
$$;

-- ---------------------------------------------------------------------------
-- The referee (service role only): docs/GAME-REFEREE.md
-- ---------------------------------------------------------------------------
create or replace function public.chat_judge_open(p_user uuid, p_message uuid, p_action_id uuid, p_attempt integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g    public.chat_games;
  p    public.chat_game_plays;
  base jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  if coalesce(p_attempt, 0) = 0 then perform public._check_rate(case when p_action_id is null then 'game_tick' else 'game_action' end); end if;
  g := public._chat_game_of(p_message, p_user);
  if g.kind = 'live' then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  base := jsonb_build_object('session', g.message_id, 'game_id', g.game_id, 'kind', g.kind, 'seed', g.seed, 'want', case when g.in_group then g.seats[2] else g.seats[1] end,
                             'now_ms', floor(extract(epoch from clock_timestamp()) * 1000));
  if g.kind = 'solo' then
    select * into p from public.chat_game_plays x where x.message_id = g.message_id and x.user_id = p_user;
    if not found then
      if g.status <> 'playing' then return '{}'::jsonb; end if;
      if p_action_id is not null then raise exception 'not_a_player' using errcode = 'P0001'; end if;
      select * into g from public.chat_games x where x.message_id = p_message for update;
      if p_user <> all (g.seats) then
        if not g.in_group or cardinality(g.seats) >= g.max_seats then raise exception 'too_late' using errcode = 'P0001'; end if;
        if not public._can_post(g.conversation_id, p_user) then raise exception 'forbidden' using errcode = 'P0001'; end if;
        update public.chat_games x set seats = x.seats || p_user where x.message_id = p_message;
      end if;
      insert into public.chat_game_plays (message_id, user_id) values (g.message_id, p_user) on conflict do nothing;
      select * into p from public.chat_game_plays x where x.message_id = g.message_id and x.user_id = p_user;
    end if;
    if p.status <> 'playing' or g.status <> 'playing' then return '{}'::jsonb; end if;
    if p_action_id = any (p.recent_actions) then return jsonb_build_object('duplicate', true); end if;
    return base || jsonb_build_object('version', p.version, 'match', jsonb_build_object('players', jsonb_build_array(p_user), 'active', jsonb_build_array(p_user), 'phase', p.phase, 'round', p.round,
      'deadline', case when p.deadline is null then null else floor(extract(epoch from p.deadline) * 1000) end, 'state', coalesce(p.state - 'views', jsonb_build_object('settings', g.settings))));
  end if;
  if p_user <> all (g.seats) then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  if g.status <> 'playing' then return '{}'::jsonb; end if;
  if p_action_id = any (g.recent_actions) then return jsonb_build_object('duplicate', true); end if;
  -- there is no clock in a duel of days: the deadline of the turn is this table's own
  return base || jsonb_build_object('version', g.version, 'match', jsonb_build_object('players', to_jsonb(g.seats), 'active', to_jsonb(g.seats), 'phase', g.phase, 'round', g.round, 'deadline', null,
    'state', coalesce(g.state - 'views', jsonb_build_object('settings', g.settings))));
end;
$$;

-- `p_entry` = {t, action} of an accepted move of a solo round, `p_waiting` = whose move a duel waits for.
create or replace function public.chat_judge_commit(p_user uuid, p_message uuid, p_version integer, p_action_id uuid, p_step jsonb, p_action jsonb, p_waiting jsonb, p_now bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g    public.chat_games;
  p    public.chat_game_plays;
  over boolean := coalesce((p_step ->> 'done')::boolean, false);
  next uuid[];
  won  uuid[];
  u    uuid;
  top  int;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  if p_step is not null and jsonb_typeof(p_step) = 'object' then
    select * into g from public.chat_games x where x.message_id = p_message for update;
    if not found or g.status <> 'playing' then return jsonb_build_object('conflict', true); end if;
    if g.kind = 'solo' then
      select * into p from public.chat_game_plays x where x.message_id = p_message and x.user_id = p_user for update;
      if not found or p.status <> 'playing' or p.version <> p_version then return jsonb_build_object('conflict', true); end if;
      update public.chat_game_plays x set state = p_step -> 'state', phase = p_step ->> 'phase', round = (p_step ->> 'round')::int, version = x.version + 1,
             deadline = case when jsonb_typeof(p_step -> 'deadline') = 'number' then to_timestamp((p_step ->> 'deadline')::numeric / 1000.0) end,
             begun_ms = coalesce(x.begun_ms, p_now), score = coalesce((p_step -> 'state' -> 'scores' ->> p_user::text)::int, 0),
             tape = case when p_action_id is null or p_action is null then x.tape else x.tape || jsonb_build_object('t', p_now - x.begun_ms, 'action', p_action) end,
             recent_actions = case when p_action_id is null then x.recent_actions else (p_action_id || x.recent_actions)[1:8] end,
             status = case when over then 'done' else 'playing' end, finished_at = case when over then now() end
       where x.message_id = p_message and x.user_id = p_user;
      if over then
        if not exists (select 1 from unnest(g.seats) s (id) left join public.chat_game_plays q on q.message_id = p_message and q.user_id = s.id where coalesce(q.status, 'playing') = 'playing')
           and cardinality(g.seats) >= least(g.max_seats, (select count(*) from public.conversation_members c where c.conversation_id = g.conversation_id and c.left_at is null)) then
          perform public._chat_game_settle_solo(p_message, 'played');
        else
          update public.chat_games x set version = x.version + 1, deadline = case when g.in_group then x.deadline else now() + interval '24 hours' end where x.message_id = p_message returning * into g;
          if not g.in_group then
            foreach u in array g.seats loop
              if u <> p_user and not exists (select 1 from public.chat_game_plays q where q.message_id = p_message and q.user_id = u and q.status <> 'playing') then perform public._chat_game_tell(g, u, 'chat_game_turn'); end if;
            end loop;
          end if;
          perform public._card_moved(p_message, 'chat_game');
        end if;
      elsif p.version = 0 then
        update public.chat_games x set version = x.version + 1 where x.message_id = p_message;
        perform public._card_moved(p_message, 'chat_game');
      end if;
    else
      if g.version <> p_version then return jsonb_build_object('conflict', true); end if;
      select coalesce(array_agg(x::uuid), '{}') into next from jsonb_array_elements_text(coalesce(p_waiting, '[]'::jsonb)) x where x::uuid = any (g.seats);
      update public.chat_games x set state = p_step -> 'state', phase = p_step ->> 'phase', round = (p_step ->> 'round')::int, version = x.version + 1,
             moves = x.moves + case when p_action_id is null then 0 else 1 end, waiting = next, deadline = now() + interval '24 hours',
             recent_actions = case when p_action_id is null then x.recent_actions else (p_action_id || x.recent_actions)[1:8] end
       where x.message_id = p_message returning * into g;
      if over then
        if jsonb_typeof(p_step -> 'state' -> 'winners') = 'array' then
          select coalesce(array_agg(x::uuid), '{}') into won from jsonb_array_elements_text(p_step -> 'state' -> 'winners') x;
        else
          select max((g.state -> 'scores' ->> s::text)::int) into top from unnest(g.seats) s;
          select array_agg(s) into won from unnest(g.seats) s where (g.state -> 'scores' ->> s::text)::int = top;
        end if;
        if cardinality(won) <> 1 then won := '{}'; end if;
        perform public._chat_game_finish(p_message, 'played', won);
      else
        if p_action_id is not null then
          foreach u in array next loop if u <> p_user then perform public._chat_game_tell(g, u, 'chat_game_turn'); end if; end loop;
        end if;
        perform public._card_moved(p_message, 'chat_game');
      end if;
    end if;
  end if;
  return jsonb_build_object('state', public._chat_game_picture(public._chat_game_of(p_message, p_user), p_user));
end;
$$;

-- A live game's room tells its card how it ended.
create or replace function public._chat_live_over() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.chat_games; won uuid[];
begin
  select * into g from public.chat_games x where x.room_id = new.id and x.status in ('open', 'playing') limit 1;
  if not found then return null; end if;
  if new.status = 'completed' then
    select coalesce(array_agg(r.user_id) filter (where r.outcome = 'win'), '{}') into won from public.game_results r
     where r.session_id = (select s.id from public.game_sessions s where s.room_id = new.id and s.status = 'completed' order by s.completed_at desc limit 1);
    perform public._chat_game_finish(g.message_id, 'played', won);
  else perform public._chat_game_void(g.message_id, 'time'); end if;
  return null;
exception when others then
  raise warning 'chat card of room % not closed: %', new.id, sqlerrm; -- a finished match is never lost over its card
  return null;
end;
$$;
drop trigger if exists game_rooms_chat_live on public.game_rooms;
create trigger game_rooms_chat_live after update of status on public.game_rooms
  for each row when (new.status in ('completed', 'cancelled', 'expired') and old.status is distinct from new.status) execute function public._chat_live_over();

-- ---------------------------------------------------------------------------
-- Gifts in a chat
-- ---------------------------------------------------------------------------
create or replace function public.chat_gift_send(cid uuid, recipient uuid, gift text, request uuid, note text default null, words text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  ctype text;
  body  text := btrim(regexp_replace(coalesce(words, ''), '\s+', ' ', 'g'));
  g     jsonb;
  sent  jsonb;
begin
  select c.type into ctype from public.conversations c where c.id = cid;
  if ctype is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if ctype not in ('direct', 'group') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if request is null or char_length(body) not between 1 and 120 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if recipient is null or recipient = me or public._member_role(cid, recipient) is null then raise exception 'not_member' using errcode = 'P0001'; end if;
  g := public.gift_send(recipient, gift, request, note);
  -- every right to write here is checked by send_message; without it nothing was paid
  sent := public.send_message(cid, 'text', body, request, null, '[]'::jsonb, '{}'::uuid[], '{"gift": 1}'::jsonb);
  -- in a chat of two the message is the news
  if ctype = 'direct' then delete from public.notification_events e where e.user_id = recipient and e.dedupe_key = 'gift:' || request::text; end if;
  return g || jsonb_build_object('message', sent);
end;
$$;

create or replace function public.chat_gift_state(message uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.messages;
  g  public.user_gifts;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = message and x.deleted_at is null;
  select * into g from public.user_gifts x where x.sender_id = m.sender_id and x.id = m.id;
  if g.id is null or not public._can_read(m.conversation_id, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return jsonb_build_object('gift_id', g.gift_id, 'animation', (select c.animation from public.gift_catalog c where c.id = g.gift_id),
    'sender', public._game_profile(g.sender_id), 'recipient', public._game_profile(g.recipient_id), 'sender_id', g.sender_id, 'recipient_id', g.recipient_id,
    -- the words of a gift are between two people, also in a group
    'note', case when me in (g.sender_id, g.recipient_id) then g.note end, 'accepted', g.seen_at is not null);
end;
$$;

create or replace function public._chat_gift_seen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.messages m where m.id = new.id and m.sender_id = new.sender_id and m.metadata ? 'gift') then perform public._card_moved(new.id, 'gift'); end if;
  return null;
end;
$$;
drop trigger if exists user_gifts_chat_seen on public.user_gifts;
create trigger user_gifts_chat_seen after update of seen_at on public.user_gifts for each row when (old.seen_at is null and new.seen_at is not null) execute function public._chat_gift_seen();

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public._notification_kind(text), public._card_moved(uuid, text), public._chat_game_tell(public.chat_games, uuid, text), public._chat_game_book(public.chat_games), public._chat_game_finish(uuid, text, uuid[]),
  public._chat_game_void(uuid, text), public._chat_game_settle_solo(uuid, text), public._chat_game_expire(uuid), public.chat_game_sweep(), public._chat_game_record(uuid, uuid),
  public._chat_game_json(public.chat_games, uuid), public._chat_game_picture(public.chat_games, uuid), public._chat_game_of(uuid, uuid), public._chat_live_over(), public._chat_gift_seen(),
  public.chat_game_state(uuid), public.chat_game_picture(uuid), public.chat_game_board(uuid), public.chat_game_create(uuid, text, text, uuid), public.chat_game_join(uuid), public.chat_game_resign(uuid),
  public.chat_game_nudge(uuid), public.chat_game_tape(uuid, uuid), public.chat_judge_open(uuid, uuid, uuid, integer), public.chat_judge_commit(uuid, uuid, integer, uuid, jsonb, jsonb, jsonb, bigint),
  public.chat_gift_send(uuid, uuid, text, uuid, text, text), public.chat_gift_state(uuid) from public, anon, authenticated;
grant execute on function public.chat_game_state(uuid), public.chat_game_picture(uuid), public.chat_game_board(uuid), public.chat_game_create(uuid, text, text, uuid), public.chat_game_join(uuid),
  public.chat_game_resign(uuid), public.chat_game_nudge(uuid), public.chat_game_tape(uuid, uuid), public.chat_gift_send(uuid, uuid, text, uuid, text, text), public.chat_gift_state(uuid) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.chat_judge_open(uuid, uuid, uuid, integer), public.chat_judge_commit(uuid, uuid, integer, uuid, jsonb, jsonb, jsonb, bigint), public.chat_game_sweep() to service_role;
  end if;
end $$;

-- Days that ran out are closed also when nobody looks.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('socialhub-chat-games', '*/10 * * * *', 'select public.chat_game_sweep()');
  end if;
end $$;
