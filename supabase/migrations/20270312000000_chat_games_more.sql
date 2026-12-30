-- Eight more games in a chat (docs/CHAT-GAMES.md §12): Bil Bakalım, İsim Şehir and Hafıza alone and compared, Kelime Zinciri, Çiz ve Tahmin Et, Satranç,
-- Dama and Mangala in turns. Additive and idempotent.
--
--  * Whoever starts a game may say something about it (`picks`): the language of its words, the topic of its questions. The list of kinds says what.
--  * The questions of Bil Bakalım and the sheets of İsim Şehir are not shown as a film afterwards (`watch`).
--  * The sheets of İsim Şehir are compared here when everybody has handed in (`compared`): only then do they have points.
--  * A question that is wrong can be reported by whoever was asked it; the staff sees the list on the page of the games.

alter table public.chat_game_kinds add column if not exists picks jsonb not null default '{}'::jsonb;
alter table public.chat_game_kinds add column if not exists watch boolean not null default true;
alter table public.chat_game_kinds add column if not exists compared boolean not null default false;

-- The same list as src/features/games/chat/engine/kinds.ts (a test compares them).
insert into public.chat_game_kinds (game_id, kind, max_seats, settings, picks, watch, compared, sort_order) values
  ('hoops', 'solo', 6, '{"racks": 1, "seconds": 30, "aid": "normal", "moving": "off"}', '{}', true, false, 1),
  ('golf', 'solo', 6, '{"holes": 1, "course": "mixed", "seconds": 120}', '{}', true, false, 2),
  ('bowling', 'solo', 6, '{"frames": 3, "seconds": 60, "oil": "house", "rails": "off"}', '{}', true, false, 3),
  ('trivia', 'solo', 6, '{"category": "mixed", "rounds": 5, "seconds": 15}', '{"category": ["mixed", "general", "science", "technology", "history", "geography", "sports", "cinema", "music", "art", "entertainment"]}', false, false, 4),
  ('categories', 'solo', 6, '{"lang": "tr", "sheet": "classic", "rounds": 1, "seconds": 90}', '{"lang": ["tr", "en"]}', false, true, 5),
  ('memory', 'solo', 6, '{"difficulty": "medium", "seconds": 60}', '{}', true, false, 6),
  ('word_chain', 'turn', 2, '{"lang": "tr", "seconds": 60, "lives": 1, "max_words": 20}', '{"lang": ["tr", "en"]}', true, false, 7),
  ('sketch', 'turn', 2, '{"lang": "tr", "words": "mixed", "rounds": 1, "seconds": 80}', '{"lang": ["tr", "en"]}', true, false, 8),
  ('fourup', 'turn', 2, '{"rounds": 1, "columns": 7, "seconds": 90}', '{}', true, false, 9),
  ('battleship', 'turn', 2, '{"mode": "salvo", "again": "off", "seconds": 60}', '{}', true, false, 10),
  ('pool', 'turn', 2, '{"mode": "eight", "frames": 1, "guide": "long", "call": "off", "seconds": 60}', '{}', true, false, 11),
  ('chess', 'turn', 2, '{"minutes": 0, "bonus": 0}', '{}', true, false, 12),
  ('checkers', 'turn', 2, '{"rules": "turkish", "seconds": 90}', '{}', true, false, 13),
  ('mangala', 'turn', 2, '{"sets": 1, "seconds": 90}', '{}', true, false, 14),
  ('hockey', 'live', 2, '{"goals": 5, "length": 90, "speed": "normal", "extras": "on"}', '{}', true, false, 15),
  ('headball', 'live', 2, '{"length": 60, "goals": 5, "extras": "on"}', '{}', true, false, 16)
on conflict (game_id) do update set kind = excluded.kind, max_seats = excluded.max_seats, settings = excluded.settings, picks = excluded.picks, watch = excluded.watch, compared = excluded.compared,
  sort_order = excluded.sort_order;

insert into public.chat_limits (action, max_count, window_seconds, note) values ('question_report', 20, 3600, 'questions of Bil Bakalım a person reports as wrong in an hour')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- İsim Şehir: the sheets side by side
-- ---------------------------------------------------------------------------
-- What the referee wrote on each finished sheet (`state.engine.sheet`: word, key, fits, known) with its points: 20 for the only word of a column, 10 for one
-- nobody else has, 5 for a shared one and for one the lists do not know, 0 for a wrong letter.
create or replace function public._chat_sheets(mid uuid) returns table (user_id uuid, place integer, word text, known boolean, points integer)
language sql stable security definer set search_path = '' as $$
  with w as (
    select p.user_id as uid, e.n::int as n, coalesce(e.x ->> 'word', '') as said, e.x ->> 'key' as key, coalesce((e.x ->> 'fits')::boolean, false) as ok, coalesce((e.x ->> 'known')::boolean, false) as sure
      from public.chat_game_plays p cross join lateral jsonb_array_elements(case when jsonb_typeof(p.state -> 'engine' -> 'sheet') = 'array' then p.state -> 'engine' -> 'sheet' else '[]'::jsonb end) with ordinality e (x, n)
     where p.message_id = mid and p.status = 'done'
  )
  select a.uid, a.n, a.said, a.sure,
         case when not a.ok then 0
              when not a.sure or exists (select 1 from w b where b.n = a.n and b.uid <> a.uid and b.ok and b.key = a.key) then 5
              when exists (select 1 from w b where b.uid <> a.uid) and not exists (select 1 from w b where b.n = a.n and b.uid <> a.uid and b.ok) then 20
              else 10 end
    from w a;
$$;

create or replace function public._chat_sheets_compare(mid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.chat_game_plays p set score = coalesce((select sum(s.points) from public._chat_sheets(mid) s where s.user_id = p.user_id), 0) where p.message_id = mid and p.status = 'done';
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
  if exists (select 1 from public.chat_games g join public.chat_game_kinds k on k.game_id = g.game_id and k.compared where g.message_id = mid) then perform public._chat_sheets_compare(mid); end if;
  select count(*) into n from public.chat_game_plays p where p.message_id = mid and p.status = 'done';
  if n = 0 then perform public._chat_game_void(mid, 'time'); return; end if;
  select array_agg(p.user_id) into won from public.chat_game_plays p where p.message_id = mid and p.status = 'done'
     and p.score = (select max(q.score) from public.chat_game_plays q where q.message_id = mid and q.status = 'done');
  if n > 1 and cardinality(won) = n then won := '{}'; end if;
  perform public._chat_game_finish(mid, case when n > 1 then 'played' else 'time' end, won);
end;
$$;

-- As before, and: no points of sheets that are not compared yet, the topic, the word a chain waits at.
create or replace function public._chat_game_json(g public.chat_games, me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine  public.chat_game_plays;
  k     public.chat_game_kinds;
  shown boolean;
  seat  boolean := me = any (g.seats);
  live  jsonb;
begin
  select * into mine from public.chat_game_plays p where p.message_id = g.message_id and p.user_id = me;
  select * into k from public.chat_game_kinds x where x.game_id = g.game_id;
  -- sheets of words have no points before they are compared
  shown := g.status = 'over' or (coalesce(mine.status = 'done', false) and not coalesce(k.compared, false));
  if g.kind = 'live' and g.status = 'over' then
    select jsonb_object_agg(r.user_id, r.score) into live from public.game_results r where r.session_id = (select s.id from public.game_sessions s where s.room_id = g.room_id and s.status = 'completed' order by s.completed_at limit 1);
  end if;
  return jsonb_build_object(
    'message_id', g.message_id, 'conversation_id', g.conversation_id, 'game_id', g.game_id, 'kind', g.kind, 'status', g.status, 'version', g.version, 'in_group', g.in_group,
    'max_seats', g.max_seats, 'deadline', g.deadline, 'reason', g.reason, 'winners', to_jsonb(g.winners), 'created_at', g.created_at, 'now', now(),
    'players', (select jsonb_agg(jsonb_build_object('user_id', u, 'user', public._game_profile(u),
        'status', case when g.kind = 'solo' then coalesce(p.status, 'waiting') when u = any (g.waiting) then 'turn' else 'waiting' end,
        'score', case when g.kind = 'solo' then case when p.status = 'done' and (shown or (u = me and not coalesce(k.compared, false))) then p.score end
                      when g.kind = 'live' then (live ->> u::text)::int
                      when g.status = 'over' then (g.state -> 'scores' ->> u::text)::int end,
        'hidden', coalesce(g.kind = 'solo' and p.status = 'done' and not shown and u <> me and not coalesce(k.compared, false), false)) order by n)
      from unnest(g.seats) with ordinality s (u, n) left join public.chat_game_plays p on p.message_id = g.message_id and p.user_id = s.u),
    'seated', seat,
    'room_id', case when g.kind = 'live' and g.status in ('open', 'playing') and seat then g.room_id end,
    'can_play', g.status = 'playing' and case g.kind when 'solo' then coalesce(mine.status, 'playing') = 'playing' and (seat or (g.in_group and cardinality(g.seats) < g.max_seats)) when 'turn' then seat and me = any (g.waiting) else false end,
    'can_join', g.status = 'open' and not seat and cardinality(g.seats) < g.max_seats,
    'can_watch', g.kind = 'solo' and shown and coalesce(k.watch, true),
    'can_nudge', seat and g.status = 'playing' and (g.nudged_at is null or g.nudged_at < now() - interval '4 hours')
                 and case g.kind when 'turn' then cardinality(g.waiting) > 0 and me <> all (g.waiting) when 'solo' then not g.in_group and coalesce(mine.status = 'done', false) else false end,
    'topic', g.settings ->> 'category',
    -- the last word and the letter that is asked for: both stand on the board everybody at it sees
    'hint', case when g.game_id = 'word_chain' and g.status = 'playing' and jsonb_typeof(g.state -> 'views' -> '_' -> 'words') = 'array'
                 then jsonb_build_object('word', g.state -> 'views' -> '_' -> 'words' -> -1 ->> 'w', 'letter', g.state -> 'views' -> '_' ->> 'required') end,
    'record', case when not g.in_group and g.status = 'over' then public._chat_game_record(g.conversation_id, me) end);
end;
$$;

-- One more argument: the older one goes, and a phone that does not send it is served by the new one.
drop function if exists public.chat_game_create(uuid, text, text, uuid);
create or replace function public.chat_game_create(cid uuid, game text, words text, client_id uuid default null, picks jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  k     public.chat_game_kinds;
  ctype text;
  other uuid;
  body  text := btrim(regexp_replace(coalesce(words, ''), '\s+', ' ', 'g'));
  sent  jsonb;
  rid   uuid;
  want  jsonb := '{}'::jsonb;
  p     record;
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
  -- only what the list allows can be asked for: the language of the words, the topic of the questions
  if picks is not null then
    if jsonb_typeof(picks) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    for p in select e.key, e.value from jsonb_each(picks) e loop
      if not coalesce((k.picks -> p.key) @> jsonb_build_array(p.value), false) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
      want := want || jsonb_build_object(p.key, p.value);
    end loop;
  end if;
  perform public._check_rate('chat_game_create');
  if (select count(*) from public.chat_games x where x.conversation_id = cid and x.seats[1] = me and x.status in ('open', 'playing')) >= 12 then raise exception 'too_many_games' using errcode = 'P0001'; end if;
  if ctype = 'direct' then other := public._other_member(cid, me); end if;
  -- every right to write here is checked by send_message
  sent := public.send_message(cid, 'text', body, client_id, null, '[]'::jsonb, '{}'::uuid[], jsonb_build_object('chat_game', 1, 'game_id', game));
  if game = 'trivia' then
    -- what this chat was asked lately, so that it does not come again soon
    select want || jsonb_build_object('avoid', coalesce(string_agg(a.i, ','), '')) into want
      from (select distinct on (x.message_id) x.message_id, q.state from public.chat_games x join public.chat_game_plays q on q.message_id = x.message_id
             where x.message_id in (select y.message_id from public.chat_games y where y.conversation_id = cid and y.game_id = 'trivia' order by y.created_at desc limit 40)
               and jsonb_typeof(q.state -> 'engine' -> 'asked') = 'array') r cross join lateral jsonb_array_elements_text(r.state -> 'engine' -> 'asked') a (i);
  end if;
  if k.kind = 'live' then
    perform public._game_check_active_rooms(me);
    insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, allow_spectators, settings)
    values (game, me, left(body, 60), 'private', public._game_code(), 2, 2, false, public._game_settings(game, k.settings)) returning id into rid;
    insert into public.game_room_participants (room_id, user_id, role, is_ready) values (rid, me, 'player', true);
  end if;
  insert into public.chat_games (message_id, conversation_id, game_id, kind, seats, max_seats, in_group, settings, status, waiting, deadline, room_id)
  values ((sent ->> 'id')::uuid, cid, game, k.kind,
          case when k.kind <> 'live' and ctype = 'direct' and other is not null then array[me, other] else array[me] end,
          case when ctype = 'direct' then 2 else k.max_seats end, ctype = 'group', k.settings || want,
          case when k.kind = 'live' or (k.kind = 'turn' and ctype = 'group') then 'open' else 'playing' end,
          case when k.kind = 'turn' and ctype = 'direct' then array[me] else '{}'::uuid[] end,
          now() + case when k.kind = 'live' then interval '15 minutes' else interval '24 hours' end, rid);
  return sent;
end;
$$;

-- Everybody's words side by side, once all have handed in.
create or replace function public.chat_game_sheets(message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  g  public.chat_games := public._chat_game_of(message, me);
  e  jsonb;
begin
  if g.status <> 'over' or not exists (select 1 from public.chat_game_kinds k where k.game_id = g.game_id and k.compared) then raise exception 'too_early' using errcode = 'P0001'; end if;
  select p.state -> 'engine' into e from public.chat_game_plays p where p.message_id = message and p.state is not null limit 1;
  return jsonb_build_object('letter', e ->> 'letter', 'columns', coalesce(e -> 'columns', '[]'::jsonb), 'players', coalesce((
    select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'user', public._game_profile(p.user_id), 'score', p.score, 'words',
             (select coalesce(jsonb_agg(jsonb_build_object('word', s.word, 'known', s.known, 'points', s.points) order by s.place), '[]'::jsonb) from public._chat_sheets(message) s where s.user_id = p.user_id)) order by p.score desc, p.finished_at)
      from public.chat_game_plays p where p.message_id = message and p.status = 'done'), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- "This question is wrong"
-- ---------------------------------------------------------------------------
create table if not exists public.game_question_reports (
  question   text not null check (char_length(question) between 5 and 300),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (question, user_id)
);
create index if not exists game_question_reports_user_idx on public.game_question_reports (user_id);
-- No policy: only the functions below read and write it.
alter table public.game_question_reports enable row level security;
revoke all on public.game_question_reports from public, anon, authenticated;

create or replace function public.game_question_report(question text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); q text := btrim(regexp_replace(coalesce(question, ''), '\s+', ' ', 'g'));
begin
  if char_length(q) not between 5 and 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('question_report');
  insert into public.game_question_reports (question, user_id) values (q, me) on conflict do nothing;
end;
$$;

create or replace function public.admin_question_reports() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_question_reports', 'moderator'); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('question', r.question, 'people', r.n, 'last_at', r.last_at) order by r.n desc, r.last_at desc), '[]'::jsonb)
            from (select x.question, count(*) as n, max(x.created_at) as last_at from public.game_question_reports x group by x.question order by count(*) desc, max(x.created_at) desc limit 100) r);
end;
$$;

-- Looked at: the reports of one question go away.
create or replace function public.admin_question_done(question text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_question_done', 'moderator'); end if;
  delete from public.game_question_reports x where x.question = admin_question_done.question;
  return '{"ok": true}'::jsonb;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public._chat_sheets(uuid), public._chat_sheets_compare(uuid), public._chat_game_json(public.chat_games, uuid), public._chat_game_settle_solo(uuid, text),
  public.chat_game_create(uuid, text, text, uuid, jsonb), public.chat_game_sheets(uuid), public.game_question_report(text), public.admin_question_reports(), public.admin_question_done(text) from public, anon, authenticated;
grant execute on function public.chat_game_create(uuid, text, text, uuid, jsonb), public.chat_game_sheets(uuid), public.game_question_report(text), public.admin_question_reports(), public.admin_question_done(text) to authenticated;
