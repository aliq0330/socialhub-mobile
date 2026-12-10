-- Phase 7: games platform. Server-authoritative multiplayer games (trivia, word chain, memory), rooms, lobby, invitations,
-- quick match, results, history and leaderboards.
--
-- Design (docs/PHASE-7-GAMES.md, docs/GAME-ENGINE.md):
--  * Clients never write game tables and never read the secret game state. Every change goes through a SECURITY DEFINER
--    function (search_path = '', auth.uid(), validation, rate limit, stable error code). Reads of rooms and sessions go through
--    game_state(), which redacts what a player must not see (trivia answers before the reveal, face-down memory cards).
--  * Scores, dice, card order, question choice, timers and winners are decided here with the server clock (now()).
--    The client sends only an intent ("answer 2", "flip card 7", "play word X") plus a unique action id (idempotency).
--  * Each game is a handler function (_trivia_handle, _word_handle, _memory_handle) called by one common engine
--    (_game_dispatch). Adding a game = a `games` row + one handler + a client module; the engine is not rewritten.
--  * Realtime: a private Broadcast topic `game:<room id>` carries only a "changed" hint written by the database;
--    clients then fetch game_state(). Nothing is stored per movement: these games are turn/phase based.
--  * Deadlines are lazy: any call after a phase deadline (game_state, game_act) advances the game first, under a row lock,
--    so no scheduler is needed and two callers cannot advance the same phase twice.
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20260901000000_games_phase7.down.sql.

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

create table if not exists public.games (
  id                  text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  category            text not null check (category in ('trivia', 'word', 'memory', 'cards', 'dice', 'reflex', 'party', 'team', 'strategy', 'social')),
  version             text not null check (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  min_players         integer not null check (min_players between 1 and 64),
  max_players         integer not null check (max_players between 1 and 64),
  supports_teams      boolean not null default false,
  supports_spectators boolean not null default true,
  estimated_minutes   integer not null check (estimated_minutes between 1 and 180),
  icon                text not null check (char_length(icon) between 1 and 60),
  is_active           boolean not null default true,
  sort_order          integer not null default 0,
  manifest            jsonb not null default '{}'::jsonb check (jsonb_typeof(manifest) = 'object'),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint games_players check (min_players <= max_players)
);
comment on table public.games is 'Game catalogue (registry). Names, descriptions and rules are translated on the device by id (games.catalog.<id>).';

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('trivia', 'trivia', '1.0.0', 2, 12, false, true, 6, 'help-circle-outline', 10,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false}'),
  ('word_chain', 'word', '1.0.0', 2, 8, false, true, 8, 'text-outline', 20,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": false, "turnBased": true}'),
  ('memory', 'memory', '1.0.0', 1, 4, false, true, 5, 'grid-outline', 30,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": true}')
on conflict (id) do nothing;

-- Trivia questions: never readable by clients (no policy, no grant). The answer index leaves the database only after a round.
create table if not exists public.game_trivia_questions (
  id         integer generated always as identity primary key,
  category   text not null check (category in ('general', 'science', 'technology', 'history', 'geography', 'sports', 'cinema', 'music', 'art', 'entertainment')),
  question   jsonb not null check (jsonb_typeof(question) = 'object' and question ? 'tr' and question ? 'en'),
  choices    jsonb not null check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) = 4),
  answer     smallint not null check (answer between 0 and 3),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (category, question)
);
create index if not exists game_trivia_questions_category_idx on public.game_trivia_questions (category) where active;

-- Word game dictionary (one row per word and language, already normalised to lower case). Not readable by clients.
create table if not exists public.game_words (
  lang   text not null check (lang in ('tr', 'en')),
  word   text not null check (char_length(word) between 2 and 24),
  first  text generated always as (left(word, 1)) stored,
  primary key (lang, word)
);
create index if not exists game_words_first_idx on public.game_words (lang, first);

-- ---------------------------------------------------------------------------
-- Rooms, participants, sessions, events, results, invitations, queue
-- ---------------------------------------------------------------------------

create table if not exists public.game_rooms (
  id               uuid primary key default gen_random_uuid(),
  game_id          text not null references public.games (id),
  host_id          uuid not null references auth.users (id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 1 and 60),
  visibility       text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  code             text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  status           text not null default 'waiting' check (status in ('waiting', 'in_progress', 'completed', 'cancelled', 'expired')),
  min_players      integer not null check (min_players between 1 and 64),
  max_players      integer not null check (max_players between 1 and 64),
  allow_spectators boolean not null default false,
  settings         jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 1000),
  source           text not null default 'manual' check (source in ('manual', 'matchmaking')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  constraint game_rooms_players check (min_players <= max_players)
);
create index if not exists game_rooms_open_idx on public.game_rooms (game_id, status, created_at desc) where status in ('waiting', 'in_progress');
create index if not exists game_rooms_host_idx on public.game_rooms (host_id);

create table if not exists public.game_room_participants (
  room_id      uuid not null references public.game_rooms (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'player' check (role in ('player', 'spectator')),
  is_ready     boolean not null default false,
  status       text not null default 'joined' check (status in ('joined', 'left', 'kicked')),
  joined_at    timestamptz not null default now(),
  left_at      timestamptz,
  last_seen_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists game_room_participants_user_idx on public.game_room_participants (user_id, status);

create table if not exists public.game_sessions (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.game_rooms (id) on delete cascade,
  game_id      text not null references public.games (id),
  status       text not null default 'in_progress' check (status in ('in_progress', 'completed', 'cancelled')),
  players      uuid[] not null check (cardinality(players) between 1 and 64),
  state        jsonb not null default '{}'::jsonb,
  phase        text not null default 'start',
  round        integer not null default 0,
  version      integer not null default 1,
  deadline     timestamptz,
  started_at   timestamptz not null default now(),
  completed_at timestamptz
);
comment on column public.game_sessions.state is 'Secret, authoritative game state. Never exposed to clients; game_state() returns a per-viewer redacted view.';
create unique index if not exists game_sessions_one_active_idx on public.game_sessions (room_id) where status = 'in_progress';
create index if not exists game_sessions_room_idx on public.game_sessions (room_id, started_at desc);

create table if not exists public.game_events (
  id               bigint generated always as identity primary key,
  session_id       uuid not null references public.game_sessions (id) on delete cascade,
  seq              integer not null,
  type             text not null check (type ~ '^[A-Z_]{3,40}$'),
  actor_id         uuid references auth.users (id) on delete set null,
  client_action_id uuid,
  payload          jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  unique (session_id, seq)
);
-- A replayed client action (same id) is recognised and not applied twice.
create unique index if not exists game_events_action_idx on public.game_events (session_id, actor_id, client_action_id) where client_action_id is not null;
create index if not exists game_events_actor_idx on public.game_events (actor_id, created_at desc);

create table if not exists public.game_results (
  session_id       uuid not null references public.game_sessions (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  game_id          text not null references public.games (id),
  room_id          uuid not null references public.game_rooms (id) on delete cascade,
  score            integer not null default 0,
  rank             integer not null check (rank >= 1),
  outcome          text not null check (outcome in ('win', 'loss', 'draw')),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  primary key (session_id, user_id)
);
comment on table public.game_results is 'Verified results, written only by _game_finish (server). Immutable for clients.';
create index if not exists game_results_game_idx on public.game_results (game_id, created_at desc);
create index if not exists game_results_user_idx on public.game_results (user_id, created_at desc);

create table if not exists public.game_invitations (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.game_rooms (id) on delete cascade,
  sender_id    uuid not null references auth.users (id) on delete cascade,
  receiver_id  uuid not null references auth.users (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  expires_at   timestamptz not null default now() + interval '30 minutes',
  constraint game_invitations_not_self check (sender_id <> receiver_id)
);
create unique index if not exists game_invitations_pending_idx on public.game_invitations (room_id, receiver_id) where status = 'pending';
create index if not exists game_invitations_receiver_idx on public.game_invitations (receiver_id, status, created_at desc);

create table if not exists public.game_matchmaking_queue (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  game_id    text not null references public.games (id),
  skill      integer not null default 1000,
  status     text not null default 'waiting' check (status in ('waiting', 'matched', 'cancelled', 'expired')),
  room_id    uuid references public.game_rooms (id) on delete set null,
  queued_at  timestamptz not null default now(),
  matched_at timestamptz
);
-- One active queue entry per user (so never two for the same game).
create unique index if not exists game_queue_one_waiting_idx on public.game_matchmaking_queue (user_id) where status = 'waiting';
create index if not exists game_queue_game_idx on public.game_matchmaking_queue (game_id, status, queued_at);

-- Rate limits live with the chat limits (one table of server-side limits).
insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('game_room_create', 20, 3600, 'game rooms created per user per hour'),
  ('game_action',      40,   10, 'game actions (valid or not) per user per 10 seconds'),
  ('game_invite',      40, 3600, 'game invitations per user per hour'),
  ('game_queue',       30,   60, 'quick match requests per user per minute'),
  ('game_join',        60,   60, 'room joins per user per minute'),
  ('game_active_rooms', 5,    0, 'rooms a user can be in at once (waiting or playing)')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- RLS: on for every table. Only the catalogue is readable directly; everything else goes through the functions below.
-- ---------------------------------------------------------------------------

alter table public.games enable row level security;
alter table public.game_trivia_questions enable row level security;
alter table public.game_words enable row level security;
alter table public.game_rooms enable row level security;
alter table public.game_room_participants enable row level security;
alter table public.game_sessions enable row level security;
alter table public.game_events enable row level security;
alter table public.game_results enable row level security;
alter table public.game_invitations enable row level security;
alter table public.game_matchmaking_queue enable row level security;

revoke all on public.games, public.game_trivia_questions, public.game_words, public.game_rooms, public.game_room_participants,
  public.game_sessions, public.game_events, public.game_results, public.game_invitations, public.game_matchmaking_queue from anon, authenticated;
grant select on public.games to authenticated;
drop policy if exists games_select on public.games;
create policy games_select on public.games for select to authenticated using (is_active);

-- ---------------------------------------------------------------------------
-- Small helpers (internal: EXECUTE revoked from clients at the end)
-- ---------------------------------------------------------------------------

create or replace function public._game_me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return me;
end;
$$;

create or replace function public._game_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from public.game_rooms r where r.code = c);
  end loop;
  return c;
end;
$$;

create or replace function public._game_emit(rid uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._emit('game:' || rid::text, 'changed', jsonb_build_object('room_id', rid, 'kind', kind, 'at', now()));
end;
$$;

create or replace function public._game_profile(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
  from public.profiles p where p.id = uid;
$$;

-- Who may see a room (and receive its realtime hints when joined): participants, and for listing/joining:
-- public rooms, friends-only rooms of a friend, and anyone with a pending invitation. Never across a block with the host.
create or replace function public._game_can_view(rid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.game_rooms r
    where r.id = rid and uid is not null
      and not public.is_blocked_between(r.host_id, uid)
      and (
        exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = uid and p.status = 'joined')
        or r.visibility = 'public'
        or (r.visibility = 'friends' and public.are_friends(r.host_id, uid))
        or exists (select 1 from public.game_invitations i where i.room_id = r.id and i.receiver_id = uid and i.status = 'pending' and i.expires_at > now())
      )
  );
$$;

-- Realtime: `game:<room id>` is readable by the room's joined participants only. Clients never send on it.
create or replace function public.can_use_game_topic(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^game:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then exists (select 1 from public.game_room_participants p
                   where p.room_id = substr(topic, 6)::uuid and p.user_id = (select auth.uid()) and p.status = 'joined')
    else false
  end;
$$;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists game_topic_receive on realtime.messages';
    execute $p$create policy game_topic_receive on realtime.messages for select to authenticated
      using (public.can_use_game_topic((select realtime.topic())))$p$;
  end if;
end;
$$;

-- Settings of a room, validated and completed with defaults per game. Unknown keys are dropped.
create or replace function public._game_settings(gid text, s jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := coalesce(s, '{}'::jsonb);
  t text; n int;
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  if gid = 'trivia' then
    t := coalesce(v->>'category', 'mixed');
    if t not in ('mixed', 'general', 'science', 'technology', 'history', 'geography', 'sports', 'cinema', 'music', 'art', 'entertainment') then
      raise exception 'invalid_settings' using errcode = 'P0001';
    end if;
    n := coalesce((v->>'rounds')::int, 10);
    if n not in (5, 10, 15) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('category', t, 'rounds', n, 'seconds', greatest(10, least(30, coalesce((v->>'seconds')::int, 15))));
  elsif gid = 'word_chain' then
    t := coalesce(v->>'lang', 'tr');
    if t not in ('tr', 'en') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('lang', t,
      'seconds', greatest(10, least(60, coalesce((v->>'seconds')::int, 25))),
      'lives', greatest(1, least(3, coalesce((v->>'lives')::int, 2))),
      'max_words', greatest(10, least(60, coalesce((v->>'max_words')::int, 30))));
  elsif gid = 'memory' then
    t := coalesce(v->>'difficulty', 'medium');
    if t not in ('easy', 'medium', 'hard', 'expert') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('difficulty', t, 'seconds', greatest(10, least(60, coalesce((v->>'seconds')::int, 20))));
  end if;
  raise exception 'unknown_game' using errcode = 'P0001';
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'invalid_settings' using errcode = 'P0001';
end;
$$;

-- Players of a session who are still in the room, in seat order.
create or replace function public._game_active(sid uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(u.p order by u.n), '{}'::uuid[])
  from public.game_sessions s
  cross join lateral unnest(s.players) with ordinality as u(p, n)
  where s.id = sid
    and exists (select 1 from public.game_room_participants rp
                where rp.room_id = s.room_id and rp.user_id = u.p and rp.status = 'joined' and rp.role = 'player');
$$;

create or replace function public._game_zero_scores(players uuid[]) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(p::text, 0), '{}'::jsonb) from unnest(players) p;
$$;

create or replace function public._game_add(scores jsonb, uid uuid, pts int) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(scores, array[uid::text], to_jsonb(coalesce((scores->>uid::text)::int, 0) + pts));
$$;

-- Next seat after `cur` among `seats` that is still in `alive` (wraps around). Null when nobody is left.
create or replace function public._game_next_seat(seats jsonb, cur text, alive uuid[]) returns text
language plpgsql immutable set search_path = '' as $$
declare
  n int := jsonb_array_length(seats);
  i int := 0;
  start int := 0;
  cand text;
begin
  if n = 0 then return null; end if;
  for i in 0..n - 1 loop
    if seats->>i = cur then start := i; end if;
  end loop;
  for i in 1..n loop
    cand := seats->>((start + i) % n);
    if cand::uuid = any (alive) then return cand; end if;
  end loop;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Game 1: Trivia (simultaneous answers, server clock, answer hidden until the reveal)
-- Score: correct = 100 + speed bonus 0..50 (linear in the time left, server time); wrong or no answer = 0.
-- ---------------------------------------------------------------------------

create or replace function public._trivia_points(correct boolean, elapsed_ms int, secs int) returns int
language sql immutable set search_path = '' as $$
  select case when not correct then 0
              else 100 + floor(50.0 * greatest(0, secs * 1000 - greatest(0, elapsed_ms)) / (secs * 1000))::int end;
$$;

create or replace function public._trivia_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st     jsonb := s.state;
  secs   int := coalesce((s.state->'settings'->>'seconds')::int, 15);
  ids    int[];
  i      int;
  total  int;
  q      public.game_trivia_questions;
  choice int;
  ok     boolean;
  pts    int;
  active uuid[];
  reveal boolean := false;
begin
  if kind = 'init' then
    select coalesce(array_agg(x.id), '{}'::int[]) into ids from (
      select t.id from public.game_trivia_questions t
      where t.active and ((st->'settings'->>'category') = 'mixed' or t.category = st->'settings'->>'category')
      order by random() limit (st->'settings'->>'rounds')::int) x;
    if cardinality(ids) < 3 then raise exception 'not_enough_questions' using errcode = 'P0001'; end if;
    -- The order of the four choices is shuffled per question and per session, so the position of the right answer cannot be
    -- learnt from earlier games. perms[i][k] = index in the question bank of the choice shown at position k.
    st := jsonb_build_object('settings', st->'settings', 'qids', to_jsonb(ids), 'i', 0, 't0', extract(epoch from now()),
                             'perms', (select jsonb_agg((select jsonb_agg(v order by random()) from generate_series(0, 3) v where u.id is not null) order by u.n)
                                       from unnest(ids) with ordinality as u(id, n)),
                             'answers', '{}'::jsonb, 'scores', public._game_zero_scores(s.players), 'correct', public._game_zero_scores(s.players));
    return jsonb_build_object('state', st, 'phase', 'question', 'deadline', now() + make_interval(secs => secs), 'round', 1,
                              'event_type', 'ROUND_STARTED', 'event_payload', jsonb_build_object('round', 1, 'total', cardinality(ids)));
  end if;

  i := (st->>'i')::int;
  total := jsonb_array_length(st->'qids');
  select * into q from public.game_trivia_questions t where t.id = (st->'qids'->>i)::int;
  active := public._game_active(s.id);

  if kind = 'action' then
    if (payload->>'type') is distinct from 'answer' then raise exception 'invalid_action' using errcode = 'P0001'; end if;
    if s.phase <> 'question' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
    if now() > s.deadline then raise exception 'too_late' using errcode = 'P0001'; end if;
    if st->'answers' ? actor::text then raise exception 'already_answered' using errcode = 'P0001'; end if;
    begin
      choice := (payload->>'choice')::int;
    exception when others then raise exception 'invalid_action' using errcode = 'P0001';
    end;
    if choice is null or choice not between 0 and 3 then raise exception 'invalid_action' using errcode = 'P0001'; end if;
    -- `choice` is the position on the screen; the bank index behind it decides.
    ok := coalesce((st->'perms'->i->>choice)::int, choice) = q.answer;
    pts := public._trivia_points(ok, floor((extract(epoch from now()) - (st->>'t0')::numeric) * 1000)::int, secs);
    st := jsonb_set(st, array['answers', actor::text], jsonb_build_object('c', choice, 'pts', pts));
    st := jsonb_set(st, '{scores}', public._game_add(st->'scores', actor, pts));
    if ok then st := jsonb_set(st, '{correct}', public._game_add(st->'correct', actor, 1)); end if;
    -- Everyone still here has answered: reveal now instead of waiting for the clock.
    reveal := not exists (select 1 from unnest(active) a where not (st->'answers' ? a::text));
    if not reveal then
      return jsonb_build_object('state', st, 'phase', s.phase, 'deadline', s.deadline, 'round', s.round,
                                'event_type', 'ANSWER_SUBMITTED', 'event_payload', jsonb_build_object('round', s.round));
    end if;
  elsif kind = 'leave' then
    if s.phase = 'question' and cardinality(active) > 0 and not exists (select 1 from unnest(active) a where not (st->'answers' ? a::text)) then
      reveal := true;
    else
      return jsonb_build_object('state', st, 'phase', s.phase, 'deadline', s.deadline, 'round', s.round,
                                'event_type', 'PLAYER_LEFT', 'event_payload', jsonb_build_object('user_id', actor));
    end if;
  elsif kind = 'timeout' then
    if s.phase = 'question' then
      reveal := true;
    elsif s.phase = 'reveal' then
      if i + 1 >= total then
        return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true,
                                  'event_type', 'ROUNDS_FINISHED', 'event_payload', '{}'::jsonb);
      end if;
      st := jsonb_set(jsonb_set(jsonb_set(st, '{i}', to_jsonb(i + 1)), '{answers}', '{}'::jsonb), '{t0}', to_jsonb(extract(epoch from now())));
      return jsonb_build_object('state', st, 'phase', 'question', 'deadline', now() + make_interval(secs => secs), 'round', s.round + 1,
                                'event_type', 'ROUND_STARTED', 'event_payload', jsonb_build_object('round', s.round + 1, 'total', total));
    end if;
  end if;

  if reveal then
    return jsonb_build_object('state', st, 'phase', 'reveal', 'deadline', now() + interval '4 seconds', 'round', s.round,
                              'event_type', 'ROUND_ENDED',
                              'event_payload', jsonb_build_object('round', s.round, 'correct', q.answer, 'answers', st->'answers'));
  end if;
  raise exception 'invalid_action' using errcode = 'P0001';
end;
$$;

create or replace function public._trivia_view(s public.game_sessions, viewer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  st jsonb := s.state;
  i int := (st->>'i')::int;
  q public.game_trivia_questions;
  answered jsonb;
begin
  select * into q from public.game_trivia_questions t where t.id = (st->'qids'->>i)::int;
  select coalesce(jsonb_agg(k), '[]'::jsonb) into answered from jsonb_object_keys(st->'answers') k;
  return jsonb_build_object(
    'index', i,
    'total', jsonb_array_length(st->'qids'),
    'seconds', (st->'settings'->>'seconds')::int,
    'category', q.category,
    'question', q.question,
    'choices', case when st->'perms'->i is null then q.choices
                    else (select jsonb_agg(q.choices->((st->'perms'->i->>k)::int) order by k) from generate_series(0, 3) k) end,
    'answered', answered,
    'my_choice', st->'answers'->viewer::text->'c',
    'my_points', case when s.phase <> 'question' then st->'answers'->viewer::text->'pts' end,
    -- The correct index and everyone's choices only after the answers are locked.
    'correct', case when s.phase in ('reveal', 'done') then
                 to_jsonb(coalesce((select k from generate_series(0, 3) k where (st->'perms'->i->>k)::int = q.answer), q.answer)) end,
    'answers', case when s.phase in ('reveal', 'done') then st->'answers' end,
    -- While a question is open, scores and counts are shown as they were before it (a jump would give the answer away).
    'scores', case when s.phase = 'question'
                then (select coalesce(jsonb_object_agg(e.k, (e.v #>> '{}')::int - coalesce((st->'answers'->e.k->>'pts')::int, 0)), '{}'::jsonb) from jsonb_each(st->'scores') e(k, v))
                else st->'scores' end,
    'correct_counts', case when s.phase = 'question'
                then (select coalesce(jsonb_object_agg(e.k, (e.v #>> '{}')::int - case when coalesce((st->'answers'->e.k->>'pts')::int, 0) > 0 then 1 else 0 end), '{}'::jsonb) from jsonb_each(st->'correct') e(k, v))
                else st->'correct' end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Game 2: Word chain (turn based). Each word must start with the last letter of the previous one ('ğ' -> the letter before),
-- be in the dictionary of the room's language and not be used before. Points = letters in the word. A turn that runs out of
-- time costs a life; with no lives left a player is out. Ends when one player is left or max_words words were played
-- (last player standing gets +15). If no unused dictionary word starts with the required letter, any letter is allowed.
-- ---------------------------------------------------------------------------

create or replace function public._word_norm(lang text, w text) returns text
language sql immutable set search_path = '' as $$
  select case when lang = 'tr'
    then translate(btrim(coalesce(w, '')), 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZÂÎÛâîû', 'abcçdefgğhıijklmnoöpqrsştuüvwxyzaiuaiu')
    else translate(btrim(coalesce(w, '')), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz')
  end;
$$;

create or replace function public._word_next_letter(lang text, w text) returns text
language sql immutable set search_path = '' as $$
  select case when lang = 'tr' and right(w, 1) = 'ğ' and char_length(w) > 1 then left(right(w, 2), 1) else right(w, 1) end;
$$;

create or replace function public._word_any_letter(lang text, letter text, used jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.game_words g
                     where g.lang = $1 and g.first = $2
                       and not (to_jsonb(g.word) <@ $3));
$$;

create or replace function public._word_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st     jsonb := s.state;
  v_lang text := s.state->'settings'->>'lang';
  secs   int := coalesce((s.state->'settings'->>'seconds')::int, 25);
  v_first text;
  w      text;
  req    text;
  cur    text;
  nxt    text;
  alive  uuid[];
  lives  int;
  pts    int;
  ev     text;
  evp    jsonb;
  order_ jsonb;
begin
  if kind = 'init' then
    select g.word into v_first from public.game_words g
      where g.lang = v_lang and char_length(g.word) between 4 and 7 order by random() limit 1;
    if v_first is null then raise exception 'dictionary_empty' using errcode = 'P0001'; end if;
    select jsonb_agg(p order by random()) into order_ from unnest(s.players) p;
    st := jsonb_build_object('settings', st->'settings', 'order', order_, 'current', order_->>0,
      'words', jsonb_build_array(jsonb_build_object('w', v_first, 'by', null)), 'used', jsonb_build_array(v_first),
      'required', public._word_next_letter(v_lang, v_first),
      'lives', (select jsonb_object_agg(p::text, (st->'settings'->>'lives')::int) from unnest(s.players) p),
      'scores', public._game_zero_scores(s.players), 'idle', 0);
    return jsonb_build_object('state', st, 'phase', 'turn', 'deadline', now() + make_interval(secs => secs), 'round', 1,
                              'event_type', 'GAME_STARTED', 'event_payload', jsonb_build_object('first', v_first, 'current', order_->>0));
  end if;

  cur := st->>'current';
  -- Alive = still in the room and lives left.
  select coalesce(array_agg(a), '{}'::uuid[]) into alive from unnest(public._game_active(s.id)) a where coalesce((st->'lives'->>a::text)::int, 0) > 0;

  if kind = 'action' then
    if (payload->>'type') is distinct from 'word' then raise exception 'invalid_action' using errcode = 'P0001'; end if;
    if s.phase <> 'turn' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
    if cur is distinct from actor::text then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    if now() > s.deadline then raise exception 'too_late' using errcode = 'P0001'; end if;
    w := public._word_norm(v_lang, payload->>'word');
    if char_length(w) < 2 or char_length(w) > 24
       or (v_lang = 'tr' and w !~ '^[abcçdefgğhıijklmnoöprsştuüvyz]+$')
       or (v_lang = 'en' and w !~ '^[a-z]+$') then
      raise exception 'invalid_word' using errcode = 'P0001';
    end if;
    req := st->>'required';
    -- The word must start with the required letter, unless no unused dictionary word does (then any letter is fine).
    if left(w, 1) <> req and not public._word_any_letter(v_lang, req, st->'used') then
      raise exception 'wrong_letter' using errcode = 'P0001';
    end if;
    if (st->'used') @> to_jsonb(w) then raise exception 'word_used' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.game_words g where g.lang = v_lang and g.word = w) then
      raise exception 'unknown_word' using errcode = 'P0001';
    end if;
    pts := char_length(w);
    st := jsonb_set(st, '{words}', (st->'words') || jsonb_build_array(jsonb_build_object('w', w, 'by', actor)));
    st := jsonb_set(st, '{used}', (st->'used') || to_jsonb(w));
    st := jsonb_set(st, '{required}', to_jsonb(public._word_next_letter(v_lang, w)));
    st := jsonb_set(st, '{scores}', public._game_add(st->'scores', actor, pts));
    st := jsonb_set(st, '{idle}', '0'::jsonb);
    ev := 'WORD_PLAYED';
    evp := jsonb_build_object('user_id', actor, 'word', w, 'points', pts);
    if jsonb_array_length(st->'words') - 1 >= (st->'settings'->>'max_words')::int then
      return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true, 'event_type', ev, 'event_payload', evp);
    end if;
  elsif kind = 'timeout' or kind = 'leave' then
    if kind = 'timeout' then
      if s.phase <> 'turn' or cur is null then return null; end if;
      lives := greatest(0, coalesce((st->'lives'->>cur)::int, 0) - 1);
      st := jsonb_set(st, array['lives', cur], to_jsonb(lives));
      st := jsonb_set(st, '{idle}', to_jsonb(coalesce((st->>'idle')::int, 0) + 1));
      ev := 'TURN_TIMEOUT';
      evp := jsonb_build_object('user_id', cur, 'lives', lives);
      if lives = 0 then alive := array_remove(alive, cur::uuid); end if;
    else
      st := jsonb_set(st, array['lives', actor::text], '0'::jsonb);
      alive := array_remove(alive, actor);
      ev := 'PLAYER_LEFT';
      evp := jsonb_build_object('user_id', actor);
      if cur is distinct from actor::text then
        if cardinality(alive) <= 1 then
          if cardinality(alive) = 1 then st := jsonb_set(st, '{scores}', public._game_add(st->'scores', alive[1], 15)); end if;
          return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true, 'event_type', ev, 'event_payload', evp);
        end if;
        return jsonb_build_object('state', st, 'phase', s.phase, 'deadline', s.deadline, 'round', s.round, 'event_type', ev, 'event_payload', evp);
      end if;
    end if;
    -- Last player standing, or nobody played for two full rounds (abandoned): the game ends with the scores so far.
    if cardinality(alive) <= 1 or coalesce((st->>'idle')::int, 0) >= 2 * greatest(1, cardinality(alive)) then
      if cardinality(alive) = 1 then st := jsonb_set(st, '{scores}', public._game_add(st->'scores', alive[1], 15)); end if;
      return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true, 'event_type', ev, 'event_payload', evp);
    end if;
  else
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;

  nxt := public._game_next_seat(st->'order', cur, alive);
  if nxt is null then
    return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true, 'event_type', ev, 'event_payload', evp);
  end if;
  st := jsonb_set(st, '{current}', to_jsonb(nxt));
  return jsonb_build_object('state', st, 'phase', 'turn', 'deadline', now() + make_interval(secs => secs), 'round', s.round + 1,
                            'event_type', ev, 'event_payload', evp || jsonb_build_object('next', nxt));
end;
$$;

create or replace function public._word_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'lang', s.state->'settings'->>'lang',
    'seconds', (s.state->'settings'->>'seconds')::int,
    'max_words', (s.state->'settings'->>'max_words')::int,
    'order', s.state->'order',
    'current', s.state->'current',
    'required', s.state->'required',
    'any_letter', case when s.phase = 'turn' then public._word_any_letter(s.state->'settings'->>'lang', s.state->>'required', s.state->'used') else false end,
    'played', jsonb_array_length(s.state->'words') - 1,
    'words', (select coalesce(jsonb_agg(x.e order by x.n), '[]'::jsonb) from (
                select e, n from jsonb_array_elements(s.state->'words') with ordinality as t(e, n)
                order by n desc limit 40) x),
    'lives', s.state->'lives'
  );
$$;

-- ---------------------------------------------------------------------------
-- Game 3: Memory (turn based, one board for everybody, card faces hidden on the server).
-- A turn: flip two cards. A pair scores 100 and the player goes again; a miss shows both cards for 1.5 s and passes the turn.
-- Solo: +efficiency bonus max(0, 50 * pairs - 10 * misses) when the board is cleared.
-- ---------------------------------------------------------------------------

create or replace function public._memory_size(difficulty text) returns int[]
language sql immutable set search_path = '' as $$
  -- {columns, rows}; pairs = columns * rows / 2
  select case difficulty when 'easy' then array[4, 3] when 'medium' then array[4, 4] when 'hard' then array[4, 5] else array[5, 6] end;
$$;

create or replace function public._memory_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st     jsonb := s.state;
  secs   int := coalesce((s.state->'settings'->>'seconds')::int, 20);
  dims   int[];
  pairs  int;
  deck   jsonb;
  order_ jsonb;
  cur    text;
  nxt    text;
  idx    int;
  f      jsonb;
  a      int;
  b      int;
  alive  uuid[];
  misses int;
  ev     text;
  evp    jsonb;
begin
  if kind = 'init' then
    dims := public._memory_size(st->'settings'->>'difficulty');
    pairs := dims[1] * dims[2] / 2;
    select jsonb_agg(v order by random()) into deck from (select g % pairs as v from generate_series(0, pairs * 2 - 1) g) x;
    select jsonb_agg(p order by random()) into order_ from unnest(s.players) p;
    st := jsonb_build_object('settings', st->'settings', 'cols', dims[1], 'rows', dims[2], 'deck', deck,
      'owners', (select jsonb_agg(null::text) from generate_series(1, pairs * 2)),
      'flipped', '[]'::jsonb, 'order', order_, 'current', order_->>0,
      'scores', public._game_zero_scores(s.players), 'pairs', public._game_zero_scores(s.players),
      'moves', public._game_zero_scores(s.players), 'left', pairs, 'idle', 0);
    return jsonb_build_object('state', st, 'phase', 'pick', 'deadline', now() + make_interval(secs => secs), 'round', 1,
                              'event_type', 'GAME_STARTED', 'event_payload', jsonb_build_object('current', order_->>0));
  end if;

  cur := st->>'current';
  alive := public._game_active(s.id);
  f := st->'flipped';

  if kind = 'action' then
    if (payload->>'type') is distinct from 'flip' then raise exception 'invalid_action' using errcode = 'P0001'; end if;
    if s.phase <> 'pick' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
    if cur is distinct from actor::text then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    if now() > s.deadline then raise exception 'too_late' using errcode = 'P0001'; end if;
    begin
      idx := (payload->>'index')::int;
    exception when others then raise exception 'invalid_action' using errcode = 'P0001';
    end;
    if idx is null or idx < 0 or idx >= jsonb_array_length(st->'deck') then raise exception 'invalid_action' using errcode = 'P0001'; end if;
    if jsonb_typeof(st->'owners'->idx) <> 'null' or f @> to_jsonb(idx) then raise exception 'card_taken' using errcode = 'P0001'; end if;
    st := jsonb_set(st, '{idle}', '0'::jsonb);
    f := f || to_jsonb(idx);
    if jsonb_array_length(f) = 1 then
      st := jsonb_set(st, '{flipped}', f);
      return jsonb_build_object('state', st, 'phase', 'pick', 'deadline', s.deadline, 'round', s.round,
        'event_type', 'CARD_FLIPPED', 'event_payload', jsonb_build_object('user_id', actor, 'index', idx, 'symbol', st->'deck'->idx));
    end if;
    a := (f->>0)::int;
    b := (f->>1)::int;
    st := jsonb_set(st, '{moves}', public._game_add(st->'moves', actor, 1));
    if st->'deck'->a = st->'deck'->b then
      st := jsonb_set(jsonb_set(st, array['owners', a::text], to_jsonb(actor)), array['owners', b::text], to_jsonb(actor));
      st := jsonb_set(st, '{flipped}', '[]'::jsonb);
      st := jsonb_set(st, '{scores}', public._game_add(st->'scores', actor, 100));
      st := jsonb_set(st, '{pairs}', public._game_add(st->'pairs', actor, 1));
      st := jsonb_set(st, '{left}', to_jsonb((st->>'left')::int - 1));
      evp := jsonb_build_object('user_id', actor, 'indices', f, 'symbol', st->'deck'->a);
      if (st->>'left')::int = 0 then
        if cardinality(s.players) = 1 then
          misses := (st->'moves'->>actor::text)::int - (st->'pairs'->>actor::text)::int;
          st := jsonb_set(st, '{scores}', public._game_add(st->'scores', actor, greatest(0, 50 * (st->'pairs'->>actor::text)::int - 10 * misses)));
        end if;
        return jsonb_build_object('state', st, 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true, 'event_type', 'PAIR_FOUND', 'event_payload', evp);
      end if;
      return jsonb_build_object('state', st, 'phase', 'pick', 'deadline', now() + make_interval(secs => secs), 'round', s.round,
                                'event_type', 'PAIR_FOUND', 'event_payload', evp);
    end if;
    st := jsonb_set(st, '{flipped}', f);
    return jsonb_build_object('state', st, 'phase', 'mismatch', 'deadline', now() + interval '1500 milliseconds', 'round', s.round,
      'event_type', 'MISMATCH', 'event_payload', jsonb_build_object('user_id', actor, 'indices', f, 'symbols', jsonb_build_array(st->'deck'->a, st->'deck'->b)));
  elsif kind = 'timeout' then
    if s.phase = 'pick' then
      st := jsonb_set(st, '{idle}', to_jsonb(coalesce((st->>'idle')::int, 0) + 1));
      ev := 'TURN_TIMEOUT';
      evp := jsonb_build_object('user_id', cur);
      -- Abandoned (two full rounds without a move): end with the scores so far.
      if coalesce((st->>'idle')::int, 0) >= 2 * greatest(1, cardinality(alive)) then
        return jsonb_build_object('state', jsonb_set(st, '{flipped}', '[]'::jsonb), 'phase', 'done', 'deadline', null, 'round', s.round, 'done', true,
                                  'event_type', ev, 'event_payload', evp);
      end if;
    else
      ev := 'TURN_CHANGED';
      evp := jsonb_build_object('user_id', cur);
    end if;
  elsif kind = 'leave' then
    ev := 'PLAYER_LEFT';
    evp := jsonb_build_object('user_id', actor);
    if cardinality(alive) = 0 then return jsonb_build_object('cancel', true); end if;
    if cur is distinct from actor::text then
      return jsonb_build_object('state', st, 'phase', s.phase, 'deadline', s.deadline, 'round', s.round, 'event_type', ev, 'event_payload', evp);
    end if;
  else
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;

  st := jsonb_set(st, '{flipped}', '[]'::jsonb);
  nxt := public._game_next_seat(st->'order', cur, alive);
  if nxt is null then return jsonb_build_object('cancel', true); end if;
  st := jsonb_set(st, '{current}', to_jsonb(nxt));
  return jsonb_build_object('state', st, 'phase', 'pick', 'deadline', now() + make_interval(secs => secs), 'round', s.round + 1,
                            'event_type', ev, 'event_payload', evp || jsonb_build_object('next', nxt));
end;
$$;

create or replace function public._memory_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'cols', (s.state->>'cols')::int,
    'rows', (s.state->>'rows')::int,
    'current', s.state->'current',
    'order', s.state->'order',
    'left', (s.state->>'left')::int,
    'pairs', s.state->'pairs',
    'moves', s.state->'moves',
    'seconds', (s.state->'settings'->>'seconds')::int,
    -- A card's symbol is sent only when it is face up (flipped this turn or already matched).
    'cards', (select jsonb_agg(jsonb_build_object(
                'state', case when jsonb_typeof(s.state->'owners'->(n::int - 1)) <> 'null' then 'matched'
                              when (s.state->'flipped') @> to_jsonb(n::int - 1) then 'up' else 'down' end,
                'symbol', case when jsonb_typeof(s.state->'owners'->(n::int - 1)) <> 'null' or (s.state->'flipped') @> to_jsonb(n::int - 1)
                               then sym end,
                'owner', s.state->'owners'->(n::int - 1)) order by n)
              from jsonb_array_elements(s.state->'deck') with ordinality as t(sym, n))
  );
$$;

-- ---------------------------------------------------------------------------
-- Engine: dispatch to the game's handler, apply the result, record the event, finish or cancel.
-- ---------------------------------------------------------------------------

create or replace function public._game_dispatch(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  case s.game_id
    when 'trivia' then return public._trivia_handle(s, kind, actor, payload);
    when 'word_chain' then return public._word_handle(s, kind, actor, payload);
    when 'memory' then return public._memory_handle(s, kind, actor, payload);
    else raise exception 'unknown_game' using errcode = 'P0001';
  end case;
end;
$$;

create or replace function public._game_view_of(s public.game_sessions, viewer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  case s.game_id
    when 'trivia' then return public._trivia_view(s, viewer);
    when 'word_chain' then return public._word_view(s, viewer);
    when 'memory' then return public._memory_view(s, viewer);
    else return '{}'::jsonb;
  end case;
end;
$$;

create or replace function public._game_cancel(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  update public.game_sessions set status = 'cancelled', phase = 'cancelled', deadline = null, completed_at = now(), version = version + 1
    where id = sid and status = 'in_progress' returning * into s;
  if not found then return; end if;
  insert into public.game_events (session_id, seq, type, payload) values (s.id, s.version, 'GAME_CANCELLED', '{}'::jsonb);
  update public.game_rooms set status = 'cancelled', updated_at = now(), last_activity_at = now() where id = s.room_id and status = 'in_progress';
  perform public._game_emit(s.room_id, 'cancelled');
end;
$$;

-- Writes the verified results (once: primary key + status check), closes the room. Players who left rank last and lose.
create or replace function public._game_finish(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s      public.game_sessions;
  active uuid[];
  res    jsonb;
begin
  update public.game_sessions set status = 'completed', phase = 'done', deadline = null, completed_at = now()
    where id = sid and status = 'in_progress' returning * into s;
  if not found then return; end if;
  active := public._game_active(s.id);
  with t as (
    select p as uid, coalesce((s.state->'scores'->>p::text)::int, 0) as sc, (p = any (active)) as present
    from unnest(s.players) p
  ), r as (
    select t.*, rank() over (order by present desc, sc desc) as rk,
           count(*) filter (where present) over (partition by present, sc) as same
    from t
  )
  insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata)
  select s.id, r.uid, s.game_id, s.room_id, r.sc, r.rk,
         case when not r.present then 'loss'
              when r.rk = 1 and r.same = 1 then 'win'
              when r.rk = 1 then 'draw'
              else 'loss' end,
         greatest(0, extract(epoch from (now() - s.started_at))::int),
         jsonb_build_object('left', not r.present, 'players', cardinality(s.players))
  from r
  on conflict (session_id, user_id) do nothing;
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome) order by x.rank), '[]'::jsonb)
    into res from public.game_results x where x.session_id = s.id;
  update public.game_sessions set version = version + 1 where id = s.id returning * into s;
  insert into public.game_events (session_id, seq, type, payload) values (s.id, s.version, 'GAME_COMPLETED', jsonb_build_object('results', res));
  update public.game_rooms set status = 'completed', updated_at = now(), last_activity_at = now() where id = s.room_id and status = 'in_progress';
  perform public._game_emit(s.room_id, 'completed');
end;
$$;

-- Applies a handler result to a locked session row.
create or replace function public._game_apply(s public.game_sessions, r jsonb, actor uuid, action_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  if r is null then return; end if;
  if coalesce((r->>'cancel')::boolean, false) then
    perform public._game_cancel(s.id);
    return;
  end if;
  update public.game_sessions
     set state = r->'state', phase = r->>'phase', round = coalesce((r->>'round')::int, round),
         deadline = (r->>'deadline')::timestamptz, version = version + 1
   where id = s.id returning version into v;
  insert into public.game_events (session_id, seq, type, actor_id, client_action_id, payload)
  values (s.id, v, coalesce(r->>'event_type', 'STATE_CHANGED'), actor, action_id, coalesce(r->'event_payload', '{}'::jsonb));
  update public.game_rooms set last_activity_at = now() where id = s.room_id;
  if coalesce((r->>'done')::boolean, false) then
    perform public._game_finish(s.id);
  else
    perform public._game_emit(s.room_id, 'state');
  end if;
end;
$$;

-- Runs every phase whose deadline has passed (lazy timers). Locks the session so a phase advances once.
create or replace function public._game_advance(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.game_sessions;
  r jsonb;
  steps int := 0;
begin
  loop
    select * into s from public.game_sessions where id = sid for update;
    exit when not found or s.status <> 'in_progress' or s.deadline is null or s.deadline > now() or steps >= 60;
    r := public._game_dispatch(s, 'timeout', null, '{}'::jsonb);
    exit when r is null;
    perform public._game_apply(s, r, null, null);
    steps := steps + 1;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rooms and lobby
-- ---------------------------------------------------------------------------

create or replace function public._game_room_json(r public.game_rooms, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'game_id', r.game_id, 'name', r.name, 'visibility', r.visibility, 'status', r.status,
    'host', public._game_profile(r.host_id), 'host_id', r.host_id,
    'min_players', r.min_players, 'max_players', r.max_players, 'allow_spectators', r.allow_spectators,
    'settings', r.settings, 'source', r.source, 'created_at', r.created_at,
    'players', (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player'),
    -- The code is a join secret: only for people already in the room.
    'code', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.code end
  );
$$;

create or replace function public._game_check_active_rooms(me uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
       where p.user_id = me and p.status = 'joined' and r.status in ('waiting', 'in_progress')) >= public._limit('game_active_rooms') then
    raise exception 'too_many_rooms' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.game_create_room(game text, room_name text, room_visibility text default 'public', max_people integer default null,
                                                   min_people integer default null, room_settings jsonb default '{}'::jsonb,
                                                   spectators boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  g  public.games;
  r  public.game_rooms;
begin
  perform public._check_rate('game_room_create');
  select * into g from public.games where id = game and is_active;
  if not found then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  if room_visibility not in ('public', 'friends', 'private') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(room_name, ''))) not between 1 and 60 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if coalesce(max_people, g.max_players) not between g.min_players and g.max_players
     or coalesce(min_people, g.min_players) not between g.min_players and coalesce(max_people, g.max_players) then
    raise exception 'invalid_player_count' using errcode = 'P0001';
  end if;
  perform public._game_check_active_rooms(me);
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, allow_spectators, settings)
  values (g.id, me, btrim(room_name), room_visibility, public._game_code(), coalesce(min_people, g.min_players), coalesce(max_people, g.max_players),
          coalesce(spectators, false) and g.supports_spectators, public._game_settings(g.id, room_settings))
  returning * into r;
  insert into public.game_room_participants (room_id, user_id, role, is_ready) values (r.id, me, 'player', true);
  return r.id;
end;
$$;

-- Internal join (checks done by the callers that know how the user got here: link/list, code, invitation, quick match).
create or replace function public._game_join(rid uuid, me uuid, as_spectator boolean, by_code boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r  public.game_rooms;
  p  public.game_room_participants;
  invited boolean;
  players int;
begin
  select * into r from public.game_rooms where id = rid for update;
  if not found or public.is_blocked_between(r.host_id, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.game_room_participants where room_id = rid and user_id = me;
  if found and p.status = 'kicked' then raise exception 'kicked' using errcode = 'P0001'; end if;
  if found and p.status = 'joined' then
    -- Reconnect: nothing to do but say we are back.
    update public.game_room_participants set last_seen_at = now() where room_id = rid and user_id = me;
    return rid;
  end if;
  invited := exists (select 1 from public.game_invitations i where i.room_id = rid and i.receiver_id = me and i.status = 'pending' and i.expires_at > now());
  if not (r.visibility = 'public' or by_code or invited or (r.visibility = 'friends' and public.are_friends(r.host_id, me))) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if as_spectator then
    if not r.allow_spectators then raise exception 'no_spectators' using errcode = 'P0001'; end if;
    if r.status not in ('waiting', 'in_progress') then raise exception 'room_closed' using errcode = 'P0001'; end if;
  else
    if r.status = 'in_progress' then raise exception 'game_in_progress' using errcode = 'P0001'; end if;
    if r.status <> 'waiting' then raise exception 'room_closed' using errcode = 'P0001'; end if;
    select count(*) into players from public.game_room_participants x where x.room_id = rid and x.status = 'joined' and x.role = 'player';
    if players >= r.max_players then raise exception 'room_full' using errcode = 'P0001'; end if;
  end if;
  perform public._game_check_active_rooms(me);
  insert into public.game_room_participants (room_id, user_id, role, is_ready, status, joined_at, left_at, last_seen_at)
  values (rid, me, case when as_spectator then 'spectator' else 'player' end, false, 'joined', now(), null, now())
  on conflict (room_id, user_id) do update set role = excluded.role, is_ready = false, status = 'joined', joined_at = now(), left_at = null, last_seen_at = now();
  update public.game_invitations set status = 'accepted', responded_at = now() where room_id = rid and receiver_id = me and status = 'pending';
  update public.game_rooms set updated_at = now(), last_activity_at = now() where id = rid;
  perform public._game_emit(rid, 'lobby');
  return rid;
end;
$$;

create or replace function public.game_join_room(room uuid, as_spectator boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  perform public._check_rate('game_join');
  return public._game_join(room, me, coalesce(as_spectator, false), false);
end;
$$;

create or replace function public.game_join_by_code(room_code text, as_spectator boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  rid uuid;
begin
  perform public._check_rate('game_join');
  select id into rid from public.game_rooms where code = upper(btrim(coalesce(room_code, ''))) and status in ('waiting', 'in_progress');
  if rid is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._game_join(rid, me, coalesce(as_spectator, false), true);
end;
$$;

-- Host moves to the longest-present joined player when the host leaves (lobby) or has been gone for 90 s.
create or replace function public._game_pick_host(rid uuid, excluding uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.user_id from public.game_room_participants p
  where p.room_id = rid and p.status = 'joined' and p.role = 'player' and p.user_id is distinct from excluding
  order by (p.last_seen_at > now() - interval '45 seconds') desc, p.joined_at, p.user_id
  limit 1;
$$;

create or replace function public.game_leave_room(room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  r   public.game_rooms;
  p   public.game_room_participants;
  s   public.game_sessions;
  nh  uuid;
begin
  -- Lock order everywhere: my participant row -> session -> room (no deadlock with game_act / game_state).
  select * into r from public.game_rooms where id = room;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.game_room_participants where room_id = room and user_id = me for update;
  if not found or p.status <> 'joined' then return; end if;
  update public.game_room_participants set status = 'left', left_at = now(), is_ready = false where room_id = room and user_id = me;
  if r.host_id = me then
    nh := public._game_pick_host(room, me);
    if nh is not null then
      update public.game_rooms set host_id = nh, updated_at = now() where id = room;
      update public.game_room_participants set is_ready = true where room_id = room and user_id = nh;
    end if;
  end if;
  if r.status = 'in_progress' and p.role = 'player' then
    select * into s from public.game_sessions where room_id = room and status = 'in_progress' for update;
    if found then
      if cardinality(public._game_active(s.id)) = 0 then
        perform public._game_cancel(s.id);
      else
        perform public._game_apply(s, public._game_dispatch(s, 'leave', me, '{}'::jsonb), me, null);
      end if;
    end if;
  elsif r.status = 'waiting' and not exists (select 1 from public.game_room_participants x where x.room_id = room and x.status = 'joined' and x.role = 'player') then
    update public.game_rooms set status = 'cancelled', updated_at = now() where id = room;
  end if;
  update public.game_rooms set last_activity_at = now() where id = room;
  perform public._game_emit(room, 'lobby');
end;
$$;

create or replace function public.game_set_ready(room uuid, ready boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  update public.game_room_participants p set is_ready = coalesce(ready, false), last_seen_at = now()
   where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player'
     and exists (select 1 from public.game_rooms r where r.id = room and r.status = 'waiting');
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform public._game_emit(room, 'lobby');
end;
$$;

create or replace function public.game_kick(room uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_rooms r where r.id = room and r.host_id = me and r.status = 'waiting') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if target = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_room_participants set status = 'kicked', left_at = now(), is_ready = false
   where room_id = room and user_id = target and status = 'joined';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._game_emit(room, 'lobby');
end;
$$;

create or replace function public.game_update_room(room uuid, room_name text default null, room_visibility text default null,
                                                   max_people integer default null, room_settings jsonb default null,
                                                   spectators boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
  g  public.games;
  players int;
begin
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me or r.status <> 'waiting' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into g from public.games where id = r.game_id;
  if room_name is not null and char_length(btrim(room_name)) not between 1 and 60 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if room_visibility is not null and room_visibility not in ('public', 'friends', 'private') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  select count(*) into players from public.game_room_participants x where x.room_id = room and x.status = 'joined' and x.role = 'player';
  if max_people is not null and (max_people not between greatest(g.min_players, r.min_players, players) and g.max_players) then
    raise exception 'invalid_player_count' using errcode = 'P0001';
  end if;
  update public.game_rooms set
    name = coalesce(btrim(room_name), name),
    visibility = coalesce(room_visibility, visibility),
    max_players = coalesce(max_people, max_players),
    settings = case when room_settings is null then settings else public._game_settings(game_id, room_settings) end,
    allow_spectators = coalesce(spectators and g.supports_spectators, allow_spectators),
    updated_at = now(), last_activity_at = now()
  where id = room;
  -- New settings: everybody confirms again.
  if room_settings is not null then
    update public.game_room_participants set is_ready = (user_id = me) where room_id = room and status = 'joined';
  end if;
  perform public._game_emit(room, 'lobby');
end;
$$;

create or replace function public.game_start(room uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me      uuid := public._game_me();
  r       public.game_rooms;
  players uuid[];
  s       public.game_sessions;
  res     jsonb;
begin
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if r.status <> 'waiting' then raise exception 'already_started' using errcode = 'P0001'; end if;
  select coalesce(array_agg(p.user_id order by p.joined_at, p.user_id), '{}'::uuid[]) into players
    from public.game_room_participants p where p.room_id = room and p.status = 'joined' and p.role = 'player';
  if cardinality(players) < r.min_players then raise exception 'not_enough_players' using errcode = 'P0001'; end if;
  if exists (select 1 from public.game_room_participants p where p.room_id = room and p.status = 'joined' and p.role = 'player'
              and not p.is_ready and p.user_id <> me) then
    raise exception 'players_not_ready' using errcode = 'P0001';
  end if;
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (room, r.game_id, players, jsonb_build_object('settings', r.settings), 'start', 0)
  returning * into s;
  res := public._game_dispatch(s, 'init', me, '{}'::jsonb);
  update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = room;
  update public.game_invitations set status = 'expired' where room_id = room and status = 'pending';
  perform public._game_apply(s, res, me, null);
  return s.id;
end;
$$;

create or replace function public.game_rematch(room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  update public.game_rooms set status = 'waiting', updated_at = now(), last_activity_at = now()
   where id = room and host_id = me and status = 'completed';
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_room_participants set is_ready = (user_id = me) where room_id = room and status = 'joined';
  perform public._game_emit(room, 'lobby');
end;
$$;

-- One player action. Returns {ok, error?, state}. Rule violations are answered (not raised) so the attempt still counts
-- against the rate limit; authorisation failures are raised.
create or replace function public.game_act(room uuid, action_id uuid, action jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  s   public.game_sessions;
  sid uuid;
  err text := null;
begin
  if action_id is null or action is null or jsonb_typeof(action) <> 'object' or octet_length(action::text) > 500 then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  perform public._check_rate('game_action');
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player') then
    raise exception 'not_a_player' using errcode = 'P0001';
  end if;
  update public.game_room_participants set last_seen_at = now() where room_id = room and user_id = me;
  select id into sid from public.game_sessions where room_id = room and status = 'in_progress';
  if sid is null then raise exception 'not_in_progress' using errcode = 'P0001'; end if;
  perform public._game_advance(sid);
  select * into s from public.game_sessions where id = sid for update;
  if s.status <> 'in_progress' then
    err := 'not_in_progress';
  elsif not (me = any (s.players)) then
    raise exception 'not_a_player' using errcode = 'P0001';
  elsif exists (select 1 from public.game_events e where e.session_id = s.id and e.actor_id = me and e.client_action_id = action_id) then
    err := 'duplicate';
  else
    begin
      perform public._game_apply(s, public._game_dispatch(s, 'action', me, action), me, action_id);
    exception when sqlstate 'P0001' then
      err := sqlerrm;
    end;
  end if;
  return jsonb_build_object('ok', err is null, 'error', err, 'state', public.game_state(room));
end;
$$;

-- The room as the caller may see it: room, participants, and the current session's view for this viewer.
-- Also: lazy timers, heartbeat (last_seen_at), host hand-over from a host who is gone, and expiry of idle lobbies.
create or replace function public.game_state(room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  r   public.game_rooms;
  s   public.game_sessions;
  mine public.game_room_participants;
  nh  uuid;
  last_s public.game_sessions;
  v   jsonb;
begin
  if not public._game_can_view(room, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.game_room_participants where room_id = room and user_id = me;
  if found and mine.status = 'joined' and mine.last_seen_at < now() - interval '10 seconds' then
    update public.game_room_participants set last_seen_at = now() where room_id = room and user_id = me;
  end if;
  select * into s from public.game_sessions where room_id = room and status = 'in_progress';
  if found and s.deadline is not null and s.deadline <= now() then
    perform public._game_advance(s.id);
  end if;
  select * into r from public.game_rooms where id = room;
  if r.status = 'waiting' then
    if r.last_activity_at < now() - interval '2 hours' then
      update public.game_rooms set status = 'expired', updated_at = now() where id = room returning * into r;
    elsif not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = r.host_id
                       and p.status = 'joined' and p.last_seen_at > now() - interval '90 seconds') then
      nh := public._game_pick_host(room, r.host_id);
      if nh is not null and nh <> r.host_id then
        update public.game_rooms set host_id = nh, updated_at = now() where id = room returning * into r;
        update public.game_room_participants set is_ready = true where room_id = room and user_id = nh;
        perform public._game_emit(room, 'lobby');
      end if;
    end if;
  end if;
  select * into last_s from public.game_sessions where room_id = room order by started_at desc limit 1;
  if last_s.id is not null and last_s.status <> 'cancelled' then v := public._game_view_of(last_s, me); end if;
  select * into mine from public.game_room_participants where room_id = room and user_id = me;
  return jsonb_build_object(
    'server_now', now(),
    'room', public._game_room_json(r, me),
    'me', case when mine.user_id is not null then jsonb_build_object('role', mine.role, 'status', mine.status, 'is_ready', mine.is_ready) end,
    'participants', (select coalesce(jsonb_agg(jsonb_build_object(
                        'user', public._game_profile(p.user_id), 'user_id', p.user_id, 'role', p.role, 'is_ready', p.is_ready,
                        'status', p.status, 'online', p.last_seen_at > now() - interval '45 seconds', 'joined_at', p.joined_at)
                        order by p.joined_at, p.user_id), '[]'::jsonb)
                     from public.game_room_participants p where p.room_id = room and p.status = 'joined'),
    'session', case when last_s.id is null then null else jsonb_build_object(
                  'id', last_s.id, 'status', last_s.status, 'phase', last_s.phase, 'round', last_s.round, 'version', last_s.version,
                  'deadline', last_s.deadline, 'started_at', last_s.started_at, 'completed_at', last_s.completed_at,
                  'players', (select coalesce(jsonb_agg(public._game_profile(u.p) order by u.n), '[]'::jsonb) from unnest(last_s.players) with ordinality u(p, n)),
                  'active', to_jsonb(public._game_active(last_s.id)),
                  'scores', coalesce(v->'scores', last_s.state->'scores'),
                  'view', v) end,
    'results', (select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome,
                   'duration_seconds', x.duration_seconds, 'left', coalesce((x.metadata->>'left')::boolean, false)) order by x.rank, x.user_id), '[]'::jsonb)
                from public.game_results x where x.session_id = last_s.id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Discovery, lists, invitations, quick match, leaderboards, history
-- ---------------------------------------------------------------------------

create or replace function public.game_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'category', g.category, 'version', g.version, 'min_players', g.min_players, 'max_players', g.max_players,
    'supports_teams', g.supports_teams, 'supports_spectators', g.supports_spectators, 'estimated_minutes', g.estimated_minutes,
    'icon', g.icon, 'sort_order', g.sort_order, 'manifest', g.manifest, 'created_at', g.created_at,
    'open_rooms', (select count(*) from public.game_rooms r where r.game_id = g.id and r.status = 'waiting' and r.visibility = 'public'
                     and r.last_activity_at > now() - interval '2 hours'),
    'playing_now', (select count(*) from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
                     where r.game_id = g.id and r.status = 'in_progress' and p.status = 'joined' and p.last_seen_at > now() - interval '2 minutes'),
    'plays_7d', (select count(distinct x.session_id) from public.game_results x where x.game_id = g.id and x.created_at > now() - interval '7 days'),
    'my_last_played_at', (select max(x.created_at) from public.game_results x where x.game_id = g.id and x.user_id = (select auth.uid()))
  ) order by g.sort_order, g.id), '[]'::jsonb)
  from public.games g where g.is_active;
$$;

create or replace function public.game_list_rooms(game text default null, lim integer default 30) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  update public.game_rooms set status = 'expired', updated_at = now()
   where status = 'waiting' and last_activity_at < now() - interval '2 hours';
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select public._game_room_json(r, me) as j, r.created_at
    from public.game_rooms r
    where r.status = 'waiting' and (game is null or r.game_id = game)
      and r.visibility in ('public', 'friends')
      and public._game_can_view(r.id, me)
      and not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = me and p.status = 'kicked')
      and (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player') < r.max_players
    order by r.created_at desc
    limit greatest(1, least(coalesce(lim, 30), 50))) x);
end;
$$;

-- Rooms I am in (to reconnect): waiting or playing. Catches up stale timers first.
create or replace function public.game_my_rooms() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  sid uuid;
begin
  for sid in select s.id from public.game_sessions s join public.game_room_participants p on p.room_id = s.room_id
              where p.user_id = me and p.status = 'joined' and s.status = 'in_progress' and s.deadline <= now() loop
    perform public._game_advance(sid);
  end loop;
  return (select coalesce(jsonb_agg(public._game_room_json(r, me) order by r.last_activity_at desc), '[]'::jsonb)
          from public.game_rooms r join public.game_room_participants p on p.room_id = r.id
          where p.user_id = me and p.status = 'joined' and r.status in ('waiting', 'in_progress'));
end;
$$;

create or replace function public.game_invite(room uuid, target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  r   public.game_rooms;
  iid uuid;
begin
  perform public._check_rate('game_invite');
  select * into r from public.game_rooms where id = room;
  if not found or r.status <> 'waiting'
     or not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if target is null or target = me or not public.are_friends(me, target) or public.is_blocked_between(me, target)
     or public.is_blocked_between(r.host_id, target) then
    raise exception 'not_friends' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = target and p.status = 'joined') then
    raise exception 'already_in_room' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = target and p.status = 'kicked') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  update public.game_invitations set expires_at = now() + interval '30 minutes', sender_id = me
   where room_id = room and receiver_id = target and status = 'pending' returning id into iid;
  if iid is null then
    insert into public.game_invitations (room_id, sender_id, receiver_id) values (room, me, target) returning id into iid;
  end if;
  insert into public.notification_events (user_id, type, params, dedupe_key)
  values (target, 'game_invite',
          jsonb_build_object('sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = me),
                             'room_name', r.name, 'game_id', r.game_id, 'room_id', r.id, 'invitation_id', iid),
          'game_invite:' || iid::text || ':' || to_char(now(), 'YYYYMMDDHH24MI'))
  on conflict (user_id, dedupe_key) do nothing;
  perform public._emit('inbox:' || target::text, 'game_invite', jsonb_build_object('room_id', r.id));
  return iid;
end;
$$;

create or replace function public.game_my_invites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'room', public._game_room_json(r, i.receiver_id), 'sender', public._game_profile(i.sender_id),
                                               'created_at', i.created_at, 'expires_at', i.expires_at) order by i.created_at desc), '[]'::jsonb)
  from public.game_invitations i join public.game_rooms r on r.id = i.room_id
  where i.receiver_id = (select auth.uid()) and i.status = 'pending' and i.expires_at > now() and r.status = 'waiting'
    and not public.is_blocked_between(i.sender_id, i.receiver_id);
$$;

create or replace function public.game_respond_invite(invitation uuid, accept boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  i  public.game_invitations;
begin
  select * into i from public.game_invitations where id = invitation and receiver_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if i.status <> 'pending' or i.expires_at <= now() then raise exception 'invitation_expired' using errcode = 'P0001'; end if;
  if not coalesce(accept, false) then
    update public.game_invitations set status = 'declined', responded_at = now() where id = i.id;
    return null;
  end if;
  return public._game_join(i.room_id, me, false, false);
end;
$$;

-- Skill rating used by quick match: 1000 +/- 25 per win/loss over the last 50 results of that game (no stored rating to tamper with).
create or replace function public._game_skill(uid uuid, gid text) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, least(3000, 1000 + 25 * coalesce(sum(case x.outcome when 'win' then 1 when 'loss' then -1 else 0 end), 0)))::int
  from (select outcome from public.game_results where user_id = uid and game_id = gid order by created_at desc limit 50) x;
$$;

-- Tolerance grows with waiting time: 150 points at once, +10 per second, at most 2000 (so nobody waits for ever).
create or replace function public._game_tolerance(waited_seconds numeric) returns integer
language sql immutable set search_path = '' as $$
  select least(2000, 150 + 10 * greatest(0, floor(waited_seconds))::int);
$$;

-- Tries to match a waiting entry. Serialised per game with an advisory lock, so two requests cannot build two rooms of the same people.
create or replace function public._game_try_match(qid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  q      public.game_matchmaking_queue;
  g      public.games;
  want   int;
  others uuid[];
  rid    uuid;
  host   uuid;
  r      public.game_rooms;
begin
  select * into q from public.game_matchmaking_queue where id = qid;
  if not found or q.status <> 'waiting' then return q.room_id; end if;
  perform pg_advisory_xact_lock(hashtext('game_match:' || q.game_id));
  select * into q from public.game_matchmaking_queue where id = qid;
  if q.status <> 'waiting' then return q.room_id; end if;
  select * into g from public.games where id = q.game_id;
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking'
             and x.created_at > now() - interval '10 minutes' and not public.is_blocked_between(x.host_id, q.user_id)
             and (select count(*) from public.game_room_participants p where p.room_id = x.id and p.status = 'joined' and p.role = 'player') < x.max_players
             and not exists (select 1 from public.game_room_participants p where p.room_id = x.id and p.user_id = q.user_id and p.status = 'kicked')
           order by x.created_at limit 1 loop
    begin
      perform public._game_join(r.id, q.user_id, false, false);
      update public.game_room_participants set is_ready = true where room_id = r.id and user_id = q.user_id;
      update public.game_matchmaking_queue set status = 'matched', room_id = r.id, matched_at = now() where id = q.id;
      perform public._game_emit(r.id, 'lobby');
      return r.id;
    exception when sqlstate 'P0001' then
      null; -- could not join that one: try building a new room instead
    end;
  end loop;
  -- 2) Enough compatible people waiting: build a room for them.
  want := least(g.max_players, 4);
  select coalesce(array_agg(x.user_id order by x.queued_at), '{}'::uuid[]) into others from (
    select w.user_id, w.queued_at from public.game_matchmaking_queue w
    where w.game_id = q.game_id and w.status = 'waiting' and w.id <> q.id
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source)
  values (g.id, host, 'Quick match', 'public', public._game_code(), greatest(2, g.min_players), g.max_players,
          public._game_settings(g.id, '{}'::jsonb), 'matchmaking')
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$$;

create or replace function public._game_queue_json(q public.game_matchmaking_queue) returns jsonb
language sql stable set search_path = '' as $$
  select case when q.id is null then null else jsonb_build_object('id', q.id, 'game_id', q.game_id, 'status', q.status, 'room_id', q.room_id,
    'queued_at', q.queued_at, 'skill', q.skill) end;
$$;

create or replace function public.game_queue_join(game text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  q  public.game_matchmaking_queue;
begin
  perform public._check_rate('game_queue');
  if not exists (select 1 from public.games g where g.id = game and g.is_active) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  update public.game_matchmaking_queue set status = 'expired' where status = 'waiting' and queued_at < now() - interval '5 minutes';
  select * into q from public.game_matchmaking_queue where user_id = me and status = 'waiting';
  if found and q.game_id <> game then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    q := null;
  end if;
  if q.id is null then
    perform public._game_check_active_rooms(me);
    insert into public.game_matchmaking_queue (user_id, game_id, skill) values (me, game, public._game_skill(me, game)) returning * into q;
  end if;
  perform public._game_try_match(q.id);
  select * into q from public.game_matchmaking_queue where id = q.id;
  return public._game_queue_json(q);
end;
$$;

create or replace function public.game_queue_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  q  public.game_matchmaking_queue;
begin
  update public.game_matchmaking_queue set status = 'expired' where user_id = me and status = 'waiting' and queued_at < now() - interval '5 minutes';
  select * into q from public.game_matchmaking_queue where user_id = me order by queued_at desc limit 1;
  if not found then return null; end if;
  if q.status = 'waiting' then
    perform public._game_try_match(q.id);
    select * into q from public.game_matchmaking_queue where id = q.id;
  end if;
  return public._game_queue_json(q);
end;
$$;

create or replace function public.game_queue_leave() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.game_matchmaking_queue set status = 'cancelled' where user_id = public._game_me() and status = 'waiting';
end;
$$;

-- Leaderboards from verified results only. period: all | week | month; scope: global | friends.
create or replace function public.game_leaderboard(game text default null, period text default 'all', scope text default 'global', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  since timestamptz := case period when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
begin
  if period not in ('all', 'week', 'month') or scope not in ('global', 'friends') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', t.rk, 'user', public._game_profile(t.user_id), 'user_id', t.user_id,
                                                       'total_score', t.total, 'wins', t.wins, 'games', t.games, 'is_me', t.user_id = me) order by t.rk, t.user_id), '[]'::jsonb)
    from (
      select x.user_id, sum(x.score)::int as total, count(*) filter (where x.outcome = 'win')::int as wins, count(*)::int as games,
             rank() over (order by sum(x.score) desc) as rk
      from public.game_results x
      where (game is null or x.game_id = game) and x.created_at >= since
        and not public.is_blocked_between(me, x.user_id)
        and (scope = 'global' or x.user_id = me or public.are_friends(me, x.user_id))
      group by x.user_id
      order by sum(x.score) desc
      limit greatest(1, least(coalesce(lim, 50), 100))
    ) t);
end;
$$;

create or replace function public.game_history(lim integer default 30, before_time timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'session_id', x.session_id, 'game_id', x.game_id, 'room_id', x.room_id, 'room_name', r.name,
      'score', x.score, 'rank', x.rank, 'outcome', x.outcome, 'duration_seconds', x.duration_seconds, 'played_at', x.created_at,
      'opponents', (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(o.user_id), 'score', o.score, 'rank', o.rank) order by o.rank), '[]'::jsonb)
                    from public.game_results o where o.session_id = x.session_id and o.user_id <> me)
    ) order by x.created_at desc), '[]'::jsonb)
    from (select * from public.game_results y where y.user_id = me and (before_time is null or y.created_at < before_time)
          order by y.created_at desc limit greatest(1, least(coalesce(lim, 30), 100))) x
    join public.game_rooms r on r.id = x.room_id);
end;
$$;

-- Friends who are in a room I could see or join right now.
create or replace function public.game_friends_playing() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(p.user_id), 'room', public._game_room_json(r, me))
                                     order by p.last_seen_at desc), '[]'::jsonb)
    from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
    where p.status = 'joined' and p.user_id <> me and r.status in ('waiting', 'in_progress')
      and p.last_seen_at > now() - interval '2 minutes'
      and public.are_friends(me, p.user_id)
      and public._game_can_view(r.id, me));
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: internal helpers are not callable by clients; the public API is callable by signed-in users only.
-- ---------------------------------------------------------------------------

revoke execute on function
  public._game_me(), public._game_code(), public._game_emit(uuid, text), public._game_profile(uuid), public._game_can_view(uuid, uuid),
  public._game_settings(text, jsonb), public._game_active(uuid), public._game_zero_scores(uuid[]), public._game_add(jsonb, uuid, integer),
  public._game_next_seat(jsonb, text, uuid[]),
  public._trivia_points(boolean, integer, integer), public._trivia_handle(public.game_sessions, text, uuid, jsonb), public._trivia_view(public.game_sessions, uuid),
  public._word_norm(text, text), public._word_next_letter(text, text), public._word_any_letter(text, text, jsonb),
  public._word_handle(public.game_sessions, text, uuid, jsonb), public._word_view(public.game_sessions, uuid),
  public._memory_size(text), public._memory_handle(public.game_sessions, text, uuid, jsonb), public._memory_view(public.game_sessions, uuid),
  public._game_dispatch(public.game_sessions, text, uuid, jsonb), public._game_view_of(public.game_sessions, uuid),
  public._game_cancel(uuid), public._game_finish(uuid), public._game_apply(public.game_sessions, jsonb, uuid, uuid), public._game_advance(uuid),
  public._game_room_json(public.game_rooms, uuid), public._game_check_active_rooms(uuid), public._game_join(uuid, uuid, boolean, boolean),
  public._game_pick_host(uuid, uuid), public._game_skill(uuid, text), public._game_tolerance(numeric), public._game_try_match(uuid),
  public._game_queue_json(public.game_matchmaking_queue)
from public, anon, authenticated;

revoke execute on function
  public.can_use_game_topic(text),
  public.game_create_room(text, text, text, integer, integer, jsonb, boolean), public.game_join_room(uuid, boolean), public.game_join_by_code(text, boolean),
  public.game_leave_room(uuid), public.game_set_ready(uuid, boolean), public.game_kick(uuid, uuid),
  public.game_update_room(uuid, text, text, integer, jsonb, boolean), public.game_start(uuid), public.game_rematch(uuid),
  public.game_act(uuid, uuid, jsonb), public.game_state(uuid), public.game_catalog(), public.game_list_rooms(text, integer), public.game_my_rooms(),
  public.game_invite(uuid, uuid), public.game_my_invites(), public.game_respond_invite(uuid, boolean),
  public.game_queue_join(text), public.game_queue_status(), public.game_queue_leave(),
  public.game_leaderboard(text, text, text, integer), public.game_history(integer, timestamptz), public.game_friends_playing()
from public, anon;

grant execute on function
  public.can_use_game_topic(text),
  public.game_create_room(text, text, text, integer, integer, jsonb, boolean), public.game_join_room(uuid, boolean), public.game_join_by_code(text, boolean),
  public.game_leave_room(uuid), public.game_set_ready(uuid, boolean), public.game_kick(uuid, uuid),
  public.game_update_room(uuid, text, text, integer, jsonb, boolean), public.game_start(uuid), public.game_rematch(uuid),
  public.game_act(uuid, uuid, jsonb), public.game_state(uuid), public.game_catalog(), public.game_list_rooms(text, integer), public.game_my_rooms(),
  public.game_invite(uuid, uuid), public.game_my_invites(), public.game_respond_invite(uuid, boolean),
  public.game_queue_join(text), public.game_queue_status(), public.game_queue_leave(),
  public.game_leaderboard(text, text, text, integer), public.game_history(integer, timestamptz), public.game_friends_playing()
to authenticated;
