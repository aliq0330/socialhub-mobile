-- The feature switches of the staff panel (docs/INFRASTRUCTURE-SEAMS.md §1). Additive and idempotent.
-- The switchboard is the row `app_gate` of public.app_config that every app reads. New in it:
--   * games  : {"<game id>": "staff" | "off"}: a game only the staff can open (to try it), or nobody. A game that is not named is open.
--   * notes  : {"<module id>" | "game:<game id>": "words"}: what the closed page says.
-- An admin changes it with the functions below; each change is in the audit log. A closed game is also refused HERE: no new room, no search for
-- opponents, no rematch. A match that is running is played to its end. Account and moderation can never be switched off (nobody could undo it).

comment on table public.app_config is
  'Remote configuration read by the app through public.app_gate(). No client access to the table itself: modules and games are switched by admin_set_feature / admin_set_game, the rest is edited with SQL.';

create or replace function public._is_crew(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._staff_rank(coalesce(public._staff_role(uid), '')) >= 1;
$$;
comment on function public._is_crew(uuid) is 'Moderators and admins: the people a game with the state "staff" is open to.';

-- Open for this person? Fails open like the app: without a row, or with an odd value, a game is open.
create or replace function public._game_open(gid text, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when coalesce(c.value -> 'disabled_features', '[]'::jsonb) ? 'games' then false
      when c.value -> 'games' ->> gid = 'off' then false
      when c.value -> 'games' ->> gid = 'staff' then public._is_crew(uid)
      else true end
    from public.app_config c where c.key = 'app_gate'), true);
$$;

-- The one public row, and whether the caller belongs to the staff (the app shows them the games that are being tried).
create or replace function public.app_gate() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value from public.app_config c where c.key = 'app_gate'), '{}'::jsonb)
    || case when public._is_crew((select auth.uid())) then '{"staff":true}'::jsonb else '{}'::jsonb end;
$$;
revoke all on function public.app_gate() from public;
grant execute on function public.app_gate() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- A closed game on the server
-- ---------------------------------------------------------------------------
create or replace function public._game_room_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public._game_open(new.game_id, new.host_id) then raise exception 'game_closed' using errcode = 'P0001'; end if;
  return new;
end;
$$;
drop trigger if exists game_rooms_a_open on public.game_rooms;
create trigger game_rooms_a_open before insert on public.game_rooms for each row execute function public._game_room_open();
-- the same room again (a rematch)
drop trigger if exists game_rooms_a_again on public.game_rooms;
create trigger game_rooms_a_again before update of status on public.game_rooms
  for each row when (new.status = 'waiting' and old.status <> 'waiting') execute function public._game_room_open();

create or replace function public._game_queue_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public._game_open(new.game_id, new.user_id) then raise exception 'game_closed' using errcode = 'P0001'; end if;
  return new;
end;
$$;
drop trigger if exists game_queue_a_open on public.game_matchmaking_queue;
create trigger game_queue_a_open before insert on public.game_matchmaking_queue for each row execute function public._game_queue_open();

-- What a closing leaves behind: whoever waits for opponents, and rooms that have not started. Running matches stay.
create or replace function public._games_tidy() returns void
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  update public.game_matchmaking_queue q set status = 'cancelled' where q.status = 'waiting' and not public._game_open(q.game_id, q.user_id);
  for rid in update public.game_rooms r set status = 'cancelled', updated_at = now()
              where r.status = 'waiting' and not public._game_open(r.game_id, r.host_id) returning r.id loop
    perform public._game_emit(rid, 'lobby');
  end loop;
end;
$$;

-- The list of games without the closed ones, so an app of before today does not show them either.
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
  from public.games g where g.is_active and public._game_open(g.id, (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- The staff panel
-- ---------------------------------------------------------------------------
create or replace function public._switches() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'disabled_features', coalesce(c.value -> 'disabled_features', '[]'::jsonb),
    'games', coalesce(c.value -> 'games', '{}'::jsonb),
    'notes', coalesce(c.value -> 'notes', '{}'::jsonb),
    'updated_at', c.updated_at)
  from (select 1) one left join public.app_config c on c.key = 'app_gate';
$$;

create or replace function public.admin_features() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_features', 'moderator'); end if;
  return public._switches();
end;
$$;

-- The row for changing: it is there and nobody else changes it meanwhile.
create or replace function public._switchboard() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  insert into public.app_config (key, value) values ('app_gate', '{}'::jsonb) on conflict (key) do nothing;
  select c.value into v from public.app_config c where c.key = 'app_gate' for update;
  -- something else in its place (a slip in the SQL editor) counts as nothing
  return v || jsonb_build_object(
    'disabled_features', case when jsonb_typeof(v -> 'disabled_features') = 'array' then v -> 'disabled_features' else '[]'::jsonb end,
    'games', case when jsonb_typeof(v -> 'games') = 'object' then v -> 'games' else '{}'::jsonb end,
    'notes', case when jsonb_typeof(v -> 'notes') = 'object' then v -> 'notes' else '{}'::jsonb end);
end;
$$;

create or replace function public._switch_note(v jsonb, k text, words text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(v, '{notes}', case when nullif(btrim(words), '') is null then (v -> 'notes') - k
    else (v -> 'notes') || jsonb_build_object(k, left(btrim(words), 200)) end);
$$;

create or replace function public.admin_set_feature(feature text, enabled boolean, note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); v jsonb; was boolean;
begin
  if public._staff_gate('admin') is null then return public._deny('admin_set_feature', 'admin'); end if;
  if feature is null or enabled is null or feature !~ '^[a-z][a-z0-9-]{0,40}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if feature in ('account', 'moderation') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  v := public._switchboard();
  was := not (v -> 'disabled_features' ? feature);
  v := jsonb_set(v, '{disabled_features}', case when enabled then (v -> 'disabled_features') - feature
         when was then (v -> 'disabled_features') || to_jsonb(feature) else v -> 'disabled_features' end);
  v := public._switch_note(v, feature, case when enabled then null else note end);
  update public.app_config set value = v, updated_at = now() where key = 'app_gate';
  perform public._audit(me, 'feature_switch', 'feature', feature,
    jsonb_strip_nulls(jsonb_build_object('from', case when was then 'on' else 'off' end, 'to', case when enabled then 'on' else 'off' end, 'note', v -> 'notes' ->> feature)));
  if feature = 'games' and not enabled then perform public._games_tidy(); end if;
  return public._switches();
end;
$$;

create or replace function public.admin_set_game(game text, state text, note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); v jsonb; was text; k text := 'game:' || game;
begin
  if public._staff_gate('admin') is null then return public._deny('admin_set_game', 'admin'); end if;
  if state is null or state not in ('on', 'staff', 'off') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.games g where g.id = game and g.is_active) then raise exception 'not_found' using errcode = 'P0001'; end if;
  v := public._switchboard();
  was := coalesce(v -> 'games' ->> game, 'on');
  v := jsonb_set(v, '{games}', case when state = 'on' then (v -> 'games') - game else (v -> 'games') || jsonb_build_object(game, state) end);
  v := public._switch_note(v, k, case when state = 'on' then null else note end);
  update public.app_config set value = v, updated_at = now() where key = 'app_gate';
  perform public._audit(me, 'game_switch', 'game', game, jsonb_strip_nulls(jsonb_build_object('from', was, 'to', state, 'note', v -> 'notes' ->> k)));
  if state <> 'on' then perform public._games_tidy(); end if;
  return public._switches();
end;
$$;

revoke execute on function public._is_crew(uuid), public._game_open(text, uuid), public._game_room_open(), public._game_queue_open(), public._games_tidy(),
  public._switches(), public._switchboard(), public._switch_note(jsonb, text, text) from public, anon, authenticated;
revoke execute on function public.admin_features(), public.admin_set_feature(text, boolean, text), public.admin_set_game(text, text, text) from public, anon;
grant execute on function public.admin_features(), public.admin_set_feature(text, boolean, text), public.admin_set_game(text, text, text) to authenticated;
