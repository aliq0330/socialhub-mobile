-- The table server on Cloudflare (docs/TABLE-SERVER.md): it keeps a running match in its memory, so the database is asked when a match starts and
-- when it ends, not at every move. First games: the six card games.
--
-- One match has one judge at a time, and this file decides who:
--   judge null       nobody yet: whoever asks first (referee_open or table_open) gets it
--   judge 'table'    the table server holds it (`table_at` = which object); the referee function has to ask for it back first
--   judge 'free'     the table server put it back because nobody was there; whoever asks first goes on from the stored state
--   judge 'referee'  the function `game-referee` judges it to the end (an app without the table line plays along, or the line did not work)
-- A result is written only through _game_apply / _game_finish, exactly as before: ranking, rewards, chips and history do not change.
--
-- All new functions are for the service role only: the table server reaches them through the Edge Function `okey-bank`, which checks its secret.
-- `table_games.is_on` is the switch of each game: off = the old way for every match that starts from then on.
-- Additive: referee_open keeps its signature. Safe to run twice. Rollback: supabase/rollback/20270204000000_game_tables.down.sql.

create table if not exists public.table_games (
  game_id text primary key references public.games (id) on delete cascade,
  is_on   boolean not null default true
);
comment on table public.table_games is 'Games whose matches may run on the table server (docs/TABLE-SERVER.md). No client access.';
alter table public.table_games enable row level security;
revoke all on public.table_games from public, anon, authenticated;
insert into public.table_games (game_id)
select g.id from public.games g where g.id in ('pisti', 'batak', 'king', 'rummy51', 'bluff', 'colorstorm')
on conflict (game_id) do nothing;

alter table public.game_sessions add column if not exists judge text;
alter table public.game_sessions add column if not exists table_at text;
alter table public.game_sessions add column if not exists table_lost_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'game_sessions_judge_check' and conrelid = 'public.game_sessions'::regclass) then
    alter table public.game_sessions add constraint game_sessions_judge_check check (judge in ('table', 'free', 'referee'));
  end if;
end $$;
comment on column public.game_sessions.judge is 'Who judges this match now: table, free, referee; null = nobody yet (docs/TABLE-SERVER.md).';

-- Who is in the room, and in which role.
create or replace function public._table_members(rid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.user_id::text, p.role), '{}'::jsonb) from public.game_room_participants p where p.room_id = rid and p.status = 'joined';
$$;

-- The table server asks for the running match of a room. Answers {match: ...}, {at: <other object>} or {} (not for the table server).
create or replace function public.table_open(p_room uuid, p_at text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  if p_at is null or p_at !~ '^t[0-9]{1,4}$' then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  select * into s from public.game_sessions where room_id = p_room and status = 'in_progress' for update;
  if not found then return '{}'::jsonb; end if;
  if s.judge = 'table' and s.table_at <> p_at then return jsonb_build_object('at', s.table_at); end if;
  if s.judge is distinct from 'table' then
    if s.judge = 'referee' or (s.judge is null and s.phase <> 'setup')
       or not exists (select 1 from public.table_games g where g.game_id = s.game_id and g.is_on) then return '{}'::jsonb; end if;
    update public.game_sessions set judge = 'table', table_at = p_at, table_lost_at = null where id = s.id;
  end if;
  return jsonb_build_object('match', jsonb_build_object(
    'session', s.id, 'room', s.room_id, 'game', s.game_id, 'version', s.version, 'members', public._table_members(s.room_id),
    'players', to_jsonb(s.players), 'active', to_jsonb(public._game_active(s.id)), 'phase', s.phase, 'round', s.round,
    'deadline', case when s.deadline is null then null else floor(extract(epoch from s.deadline) * 1000) end, 'state', s.state - 'views'));
end;
$$;

-- Who is still there. `live` false: the match is over, or it is not the table server's any more.
create or replace function public.table_who(p_session uuid, p_at text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  select * into s from public.game_sessions where id = p_session;
  if not found then return jsonb_build_object('live', false); end if;
  return jsonb_build_object('live', s.status = 'in_progress' and coalesce(s.judge = 'table' and s.table_at = p_at, false),
                            'active', to_jsonb(public._game_active(s.id)), 'members', public._table_members(s.room_id));
end;
$$;

-- The table server gives the match back: 'end' (it is over: results, rewards, chips), 'free' (nobody was there) or 'back' (the referee goes on).
-- Answers {ok: true}, or {gone: true} when the match is not its own any more (everybody left, or it had been given up for lost).
create or replace function public.table_put(p_session uuid, p_at text, p_mode text, p_version integer, p_step jsonb, p_present uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  if p_mode not in ('end', 'free', 'back') or jsonb_typeof(p_step) is distinct from 'object' or jsonb_typeof(p_step->'state') is distinct from 'object' then
    raise exception 'invalid_action' using errcode = 'P0001';
  end if;
  -- Lock order everywhere: participants -> session -> room. Whoever is at the table counts as present (the host of a rematch).
  perform 1 from public.game_room_participants p join public.game_sessions x on x.room_id = p.room_id
    where x.id = p_session and p.user_id = any (coalesce(p_present, '{}'::uuid[])) order by p.user_id for update of p;
  update public.game_room_participants p set last_seen_at = now() from public.game_sessions x
    where x.id = p_session and p.room_id = x.room_id and p.user_id = any (coalesce(p_present, '{}'::uuid[])) and p.status = 'joined';
  select * into s from public.game_sessions where id = p_session for update;
  if not found or s.status <> 'in_progress' or s.judge is distinct from 'table' or s.table_at is distinct from p_at then return jsonb_build_object('gone', true); end if;
  update public.game_sessions set judge = case p_mode when 'free' then 'free' else 'referee' end, table_at = null, table_lost_at = null,
                                  version = greatest(version, coalesce(p_version, 0)) where id = s.id returning * into s;
  perform public._game_apply(s, jsonb_build_object(
    'state', p_step->'state', 'phase', p_step->>'phase', 'round', (p_step->>'round')::int,
    'deadline', case when jsonb_typeof(p_step->'deadline') = 'number' then to_timestamp((p_step->>'deadline')::numeric / 1000.0) end,
    'event_type', p_step->>'event', 'event_payload', coalesce(p_step->'payload', '{}'::jsonb), 'done', p_mode = 'end'), null, null);
  return jsonb_build_object('ok', true);
end;
$$;

-- The referee function could not get a held match back. Only when that lasts a minute is it taken from the table server; the match then goes on
-- from the state the database has (a server that comes back later is told `gone`).
create or replace function public.table_lost(p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  select * into s from public.game_sessions where id = p_session for update;
  if not found or s.judge is distinct from 'table' then return true; end if;
  -- A long silence between two tries is a new problem, not an old one that lasted.
  if s.table_lost_at is null or s.table_lost_at < now() - interval '5 minutes' then
    update public.game_sessions set table_lost_at = now() where id = s.id;
    return false;
  end if;
  if s.table_lost_at > now() - interval '60 seconds' then return false; end if;
  update public.game_sessions set judge = 'referee', table_at = null, table_lost_at = null where id = s.id;
  return true;
end;
$$;

-- As in 20261227000000_game_referee.sql, plus: a match the table server holds is answered with {held, at}; asking for any other one makes the referee
-- its judge to the end, so the two never judge the same match.
create or replace function public.referee_open(p_user uuid, p_room uuid, p_action_id uuid, p_attempt integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.game_room_participants;
  s public.game_sessions;
begin
  -- The caller was authenticated by the Edge Function; the platform's helpers read auth.uid().
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  if coalesce(p_attempt, 0) = 0 then
    perform public._check_rate(case when p_action_id is null then 'game_tick' else 'game_action' end);
  end if;
  select * into p from public.game_room_participants where room_id = p_room and user_id = p_user;
  if not found or p.status <> 'joined' then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  if p_action_id is not null and p.role <> 'player' then raise exception 'not_a_player' using errcode = 'P0001'; end if;
  select * into s from public.game_sessions where room_id = p_room and status = 'in_progress';
  if not found then return '{}'::jsonb; end if;
  if not public._is_referee(s.game_id) then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  if s.judge is distinct from 'referee' and exists (select 1 from public.table_games g where g.game_id = s.game_id) then
    -- Waits for a table_open that is just happening; then only one of the two has it.
    update public.game_sessions set judge = 'referee' where id = s.id and status = 'in_progress' and judge is distinct from 'table';
    select * into s from public.game_sessions where id = s.id;
    if s.status <> 'in_progress' then return '{}'::jsonb; end if;
    if s.judge = 'table' then return jsonb_build_object('held', s.id, 'at', s.table_at); end if;
  end if;
  if p_action_id is not null and exists (select 1 from public.game_events e where e.session_id = s.id and e.actor_id = p_user and e.client_action_id = p_action_id) then
    return jsonb_build_object('duplicate', true);
  end if;
  return jsonb_build_object('session', s.id, 'game_id', s.game_id, 'version', s.version, 'now_ms', floor(extract(epoch from clock_timestamp()) * 1000),
    'match', jsonb_build_object('players', to_jsonb(s.players), 'active', to_jsonb(public._game_active(s.id)), 'phase', s.phase, 'round', s.round,
      'deadline', case when s.deadline is null then null else floor(extract(epoch from s.deadline) * 1000) end, 'state', s.state - 'views'));
end;
$$;

revoke execute on function
  public._table_members(uuid), public.table_open(uuid, text), public.table_who(uuid, text), public.table_put(uuid, text, text, integer, jsonb, uuid[]),
  public.table_lost(uuid), public.referee_open(uuid, uuid, uuid, integer)
from public, anon, authenticated;
grant execute on function
  public.table_open(uuid, text), public.table_who(uuid, text), public.table_put(uuid, text, text, integer, jsonb, uuid[]),
  public.table_lost(uuid), public.referee_open(uuid, uuid, uuid, integer)
to service_role;
