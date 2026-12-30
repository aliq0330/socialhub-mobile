-- Undoes 20270312000000_chat_games_more.sql. Running games of the eight that go are lost and their messages stay as text; finished ones keep their results,
-- coins and XP in the ordinary tables. The reports of questions are lost.
delete from public.chat_games where game_id in ('trivia', 'categories', 'memory', 'word_chain', 'sketch', 'chess', 'checkers', 'mangala');
delete from public.chat_game_kinds where game_id in ('trivia', 'categories', 'memory', 'word_chain', 'sketch', 'chess', 'checkers', 'mangala');
update public.chat_game_kinds k set sort_order = v.n from (values ('hoops', 1), ('golf', 2), ('bowling', 3), ('fourup', 4), ('battleship', 5), ('pool', 6), ('hockey', 7), ('headball', 8)) v (id, n) where v.id = k.game_id;
drop function if exists public.admin_question_done(text);
drop function if exists public.admin_question_reports();
drop function if exists public.game_question_report(text);
drop table if exists public.game_question_reports;
drop function if exists public.chat_game_sheets(uuid);
drop function if exists public.chat_game_create(uuid, text, text, uuid, jsonb);
delete from public.chat_limits where action = 'question_report';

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

drop function if exists public._chat_sheets_compare(uuid);
drop function if exists public._chat_sheets(uuid);
alter table public.chat_game_kinds drop column if exists picks;
alter table public.chat_game_kinds drop column if exists watch;
alter table public.chat_game_kinds drop column if exists compared;
revoke execute on function public._chat_game_json(public.chat_games, uuid), public._chat_game_settle_solo(uuid, text), public.chat_game_create(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.chat_game_create(uuid, text, text, uuid) to authenticated;
