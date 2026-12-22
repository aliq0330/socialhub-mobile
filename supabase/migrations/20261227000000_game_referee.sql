-- Referee games (docs/GAME-REFEREE.md): games whose rules are one TypeScript engine, run on the server by the `game-referee` Edge Function.
-- Purely additive: rooms, lobby, invitations, matchmaking, results, rewards and the redacted reads are the platform's own (phase 7).
--   * A referee game is DATA: a row in public.games with manifest {"referee": true, "settings": [...]}. No new SQL per game.
--   * game_state() stays the only read. It returns the ready per-viewer view the engine wrote (state->'views'), never the engine's state.
--   * referee_open / referee_commit are service-role only: a phone can neither read a match nor write a result.
--   * Every commit checks the session version under a row lock; moves are idempotent by client action id.
-- Rollback: supabase/rollback/20261227000000_game_referee.down.sql.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('game_tick', 40, 10, 'referee games: start / overdue-phase requests per player')
on conflict (action) do nothing;

create or replace function public._is_referee(gid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (g.manifest->>'referee')::boolean from public.games g where g.id = gid), false);
$$;

-- Settings of a referee room, checked against the list in the game's manifest:
--   {"key": "...", "kind": "choice", "options": [...], "default": x}  or  {"key": "...", "kind": "number", "min": a, "max": b, "default": c}
create or replace function public._referee_settings(gid text, v jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  f   jsonb;
  x   jsonb;
  n   int;
  res jsonb := '{}'::jsonb;
begin
  for f in select e from public.games g, jsonb_array_elements(coalesce(g.manifest->'settings', '[]'::jsonb)) e where g.id = gid loop
    x := v->(f->>'key');
    if x is null or jsonb_typeof(x) = 'null' then x := f->'default'; end if;
    if f->>'kind' = 'number' then
      if jsonb_typeof(x) <> 'number' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
      n := greatest((f->>'min')::int, least((f->>'max')::int, round((x#>>'{}')::numeric)::int));
      x := to_jsonb(n);
    elsif not ((f->'options') @> jsonb_build_array(x)) or jsonb_typeof(x) in ('array', 'object') then
      raise exception 'invalid_settings' using errcode = 'P0001';
    end if;
    res := res || jsonb_build_object(f->>'key', x);
  end loop;
  return res;
end;
$$;

-- What the database itself does for a referee match: open it (the engine deals on the first tick) and wake the referee when someone leaves.
create or replace function public._referee_handle(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'init' then
    return jsonb_build_object('state', jsonb_build_object('settings', s.state->'settings', 'scores', public._game_zero_scores(s.players)),
      'phase', 'setup', 'deadline', now(), 'round', 0, 'event_type', 'GAME_STARTED');
  elsif kind = 'leave' then
    return jsonb_build_object('state', s.state, 'phase', s.phase, 'deadline', now(), 'round', s.round,
      'event_type', 'PLAYER_LEFT', 'event_payload', jsonb_build_object('user_id', actor));
  elsif kind = 'timeout' then
    return null; -- the referee runs overdue phases
  end if;
  raise exception 'invalid_action' using errcode = 'P0001';
end;
$$;

create or replace function public._referee_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(s.state->'views'->viewer::text, s.state->'views'->'_', '{}'::jsonb);
$$;

-- Same function as in 20261212100000_racing_race.sql, plus the referee branch.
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
  elsif gid = 'subway' then
    -- The race has no settings: the course and the rules are the same for everyone; the seats are the room's max_players.
    return '{}'::jsonb;
  elsif gid = 'racing' then
    -- The circuit, laps, mode and nitro; the seats are the room's max_players. The same lists as engine/verify.ts validSettings.
    t := coalesce(v->>'track', 'city_night');
    if t not in ('city_night', 'coastal_highway', 'mountain_pass') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    n := coalesce((v->>'laps')::int, 3);
    if n not in (1, 2, 3, 5) then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if coalesce(v->>'mode', 'classic') not in ('classic', 'nitro', 'drift') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if jsonb_typeof(coalesce(v->'nitro', 'true'::jsonb)) <> 'boolean' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    return jsonb_build_object('track', t, 'laps', n, 'mode', coalesce(v->>'mode', 'classic'), 'nitro', coalesce((v->>'nitro')::boolean, true));
  elsif public._is_referee(gid) then
    return public._referee_settings(gid, v);
  end if;
  raise exception 'unknown_game' using errcode = 'P0001';
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'invalid_settings' using errcode = 'P0001';
end;
$$;

create or replace function public._game_dispatch(s public.game_sessions, kind text, actor uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  case s.game_id
    when 'trivia' then return public._trivia_handle(s, kind, actor, payload);
    when 'word_chain' then return public._word_handle(s, kind, actor, payload);
    when 'memory' then return public._memory_handle(s, kind, actor, payload);
    when 'subway' then return public._subway_handle(s, kind, actor, payload);
    when 'racing' then return public._racing_handle(s, kind, actor, payload);
    else
      if public._is_referee(s.game_id) then return public._referee_handle(s, kind, actor, payload); end if;
      raise exception 'unknown_game' using errcode = 'P0001';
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
    when 'subway' then return public._subway_view(s, viewer);
    when 'racing' then return public._racing_view(s, viewer);
    else
      if public._is_referee(s.game_id) then return public._referee_view(s, viewer); end if;
      return '{}'::jsonb;
  end case;
end;
$$;

-- The match for the referee: only for someone who is in the room; a move only from a joined player. The rate limit counts once per request.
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
  if p_action_id is not null and exists (select 1 from public.game_events e where e.session_id = s.id and e.actor_id = p_user and e.client_action_id = p_action_id) then
    return jsonb_build_object('duplicate', true);
  end if;
  return jsonb_build_object('session', s.id, 'game_id', s.game_id, 'version', s.version, 'now_ms', floor(extract(epoch from clock_timestamp()) * 1000),
    'match', jsonb_build_object('players', to_jsonb(s.players), 'active', to_jsonb(public._game_active(s.id)), 'phase', s.phase, 'round', s.round,
      'deadline', case when s.deadline is null then null else floor(extract(epoch from s.deadline) * 1000) end, 'state', s.state - 'views'));
end;
$$;

-- Stores the referee's result if the match has not changed since referee_open, and answers with the caller's own snapshot.
create or replace function public.referee_commit(p_user uuid, p_room uuid, p_session uuid, p_version integer, p_action_id uuid, p_step jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  if p_step is not null and jsonb_typeof(p_step) = 'object' then
    select * into s from public.game_sessions where id = p_session and room_id = p_room for update;
    if not found or s.status <> 'in_progress' or s.version <> p_version then return jsonb_build_object('conflict', true); end if;
    update public.game_room_participants set last_seen_at = now() where room_id = p_room and user_id = p_user;
    perform public._game_apply(s, jsonb_build_object(
      'state', p_step->'state', 'phase', p_step->>'phase', 'round', (p_step->>'round')::int,
      'deadline', case when jsonb_typeof(p_step->'deadline') = 'number' then to_timestamp((p_step->>'deadline')::numeric / 1000.0) end,
      'event_type', p_step->>'event', 'event_payload', coalesce(p_step->'payload', '{}'::jsonb), 'done', coalesce((p_step->>'done')::boolean, false)),
      p_user, p_action_id);
  end if;
  return jsonb_build_object('state', public.game_state(p_room));
end;
$$;

revoke execute on function
  public._is_referee(text), public._referee_settings(text, jsonb), public._referee_handle(public.game_sessions, text, uuid, jsonb),
  public._referee_view(public.game_sessions, uuid),
  public.referee_open(uuid, uuid, uuid, integer), public.referee_commit(uuid, uuid, uuid, integer, uuid, jsonb)
from public, anon, authenticated;
grant execute on function public.referee_open(uuid, uuid, uuid, integer), public.referee_commit(uuid, uuid, uuid, integer, uuid, jsonb) to service_role;
