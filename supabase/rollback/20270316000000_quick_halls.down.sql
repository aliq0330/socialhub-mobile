-- Takes 20270316000000_quick_halls.sql back: the first of the search is the owner again, and only the owner starts.

drop trigger if exists game_participants_hall_in on public.game_room_participants;
drop trigger if exists game_participants_hall on public.game_room_participants;

create or replace function public._game_queue_json(q game_matchmaking_queue)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case when q.id is null then null else jsonb_build_object('id', q.id, 'game_id', q.game_id, 'status', q.status, 'room_id', q.room_id,
    'queued_at', q.queued_at, 'skill', q.skill, 'stake', q.stake) end;
$function$;

create or replace function public._game_queue_enter(game text, entry integer, choice text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := public._game_me();
  q   public.game_matchmaking_queue;
  why text;
  w   jsonb;
begin
  perform public._check_rate('game_queue');
  if not exists (select 1 from public.games g where g.id = game and g.is_active) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  w := public._game_wish(game, choice);
  if entry > 0 then
    perform public._chips_recover(me, game);
    why := public._chips_refusal(me, game, entry);
    if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  end if;
  update public.game_matchmaking_queue set status = 'expired' where status = 'waiting' and queued_at < now() - interval '5 minutes';
  select * into q from public.game_matchmaking_queue where user_id = me and status = 'waiting';
  if found and (q.game_id <> game or q.stake <> entry or q.wish <> w) then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    q := null;
  end if;
  if q.id is null then
    perform public._game_check_active_rooms(me);
    insert into public.game_matchmaking_queue (user_id, game_id, skill, stake, wish) values (me, game, public._game_skill(me, game), entry, w) returning * into q;
  end if;
  perform public._game_try_match(q.id);
  select * into q from public.game_matchmaking_queue where id = q.id;
  return public._game_queue_json(q);
end;
$function$;

create or replace function public.game_queue_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

create or replace function public._crew_singles(gid text, with_ uuid[], most integer)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare res uuid[] := '{}'; x uuid;
begin
  for x in select q.user_id from public.game_matchmaking_queue q
            where q.game_id = gid and q.status = 'waiting' and q.stake = 0 and q.queued_at > now() - interval '5 minutes'
              and not exists (select 1 from public.game_crew_members m join public.game_crews c on c.id = m.crew_id and c.status = 'searching' where m.user_id = q.user_id)
              and not public.is_restricted(q.user_id, 'games')
            order by q.queued_at for update skip locked loop
    exit when cardinality(res) >= most;
    if not exists (select 1 from unnest(with_ || res) p where p = x or public.is_blocked_between(p, x)) then res := res || x; end if;
  end loop;
  return res;
end;
$function$;

create or replace function public._game_try_match(qid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q      public.game_matchmaking_queue;
  g      public.games;
  want   int;
  others uuid[];
  rid    uuid;
  host   uuid;
  r      public.game_rooms;
  seats  int;
begin
  select * into q from public.game_matchmaking_queue where id = qid;
  if not found or q.status <> 'waiting' then return q.room_id; end if;
  perform pg_advisory_xact_lock(hashtext('game_match:' || q.game_id));
  select * into q from public.game_matchmaking_queue where id = qid;
  if q.status <> 'waiting' then return q.room_id; end if;
  if q.stake = 0 and q.queued_at > now() - interval '30 seconds' and exists (select 1 from public.game_crews c where c.game_id = q.game_id and c.status = 'searching') then
    perform public._crew_match(q.game_id);
    select * into q from public.game_matchmaking_queue where id = qid;
    if q.status <> 'waiting' then return q.room_id; end if;
    if exists (select 1 from public.game_crews c where c.game_id = q.game_id and c.status = 'searching') then return null; end if;
  end if;
  select * into g from public.games where id = q.game_id;
  -- A chip table is only for people who can pay its entry; some games need every chair (public.chip_games).
  seats := case when q.stake > 0 then (select c.seats from public.chip_games c where c.game_id = q.game_id) end;
  if q.stake > 0 and public._chips_refusal(q.user_id, q.game_id, q.stake) is not null then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    return null;
  end if;
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking' and x.stake = q.stake and x.settings @> q.wish
             -- at a chip table people of about the same strength meet; the longer the wait, the wider the search
             and (q.stake = 0 or abs(public._game_skill(x.host_id, x.game_id) - q.skill) <= public._game_tolerance(extract(epoch from now() - least(q.queued_at, x.created_at))))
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
    where w.game_id = q.game_id and w.status = 'waiting' and w.id <> q.id and w.stake = q.stake and w.wish = q.wish
      and (q.stake = 0 or public._chips_refusal(w.user_id, w.game_id, w.stake) is null)
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, stake)
  values (g.id, host, 'Quick match', 'public', public._game_code(), coalesce(seats, greatest(2, g.min_players)), coalesce(seats, g.max_players),
          public._game_settings(g.id, q.wish), 'matchmaking', q.stake)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$function$;

create or replace function public.game_start(room uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

create or replace function public.game_rematch(room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := public._game_me();
begin
  update public.game_rooms set status = 'waiting', updated_at = now(), last_activity_at = now()
   where id = room and host_id = me and status = 'completed';
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_room_participants set is_ready = (user_id = me) where room_id = room and status = 'joined';
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_kick(room uuid, target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

create or replace function public.game_transfer_host(room uuid, target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  perform public._check_rate('game_host');
  if target is null or target = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Lock order as in game_leave_room: participant row, then room.
  perform 1 from public.game_room_participants p where p.room_id = room and p.user_id = target and p.status = 'joined' and p.role = 'player' for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me or r.status not in ('waiting', 'completed') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_rooms set host_id = target, updated_at = now(), last_activity_at = now() where id = room;
  update public.game_room_participants set is_ready = true where room_id = room and user_id in (me, target) and status = 'joined';
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_update_room(room uuid, room_name text DEFAULT NULL::text, room_visibility text DEFAULT NULL::text, max_people integer DEFAULT NULL::integer, room_settings jsonb DEFAULT NULL::jsonb, spectators boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

create or replace function public.game_set_ready(room uuid, ready boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := public._game_me();
begin
  update public.game_room_participants p set is_ready = coalesce(ready, false), last_seen_at = now()
   where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player'
     and exists (select 1 from public.game_rooms r where r.id = room and r.status = 'waiting');
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_list_rooms(game text DEFAULT NULL::text, lim integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

create or replace function public._game_lobby_of(r game_rooms)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('auto_start_at', r.auto_start_at)
      || case when r.game_id = 'racing' then jsonb_build_object('cars', (
           select coalesce(jsonb_object_agg(c.user_id::text, jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)), '{}'::jsonb)
           from public.racing_lobby_cars c
           join public.game_room_participants p on p.room_id = c.room_id and p.user_id = c.user_id and p.status = 'joined' and p.role = 'player'
           where c.room_id = r.id))
         else '{}'::jsonb end;
$function$;

create or replace function public.game_state(room uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Quick match of a race game: its lobby timer ran out -> the race starts with whoever is there (at least 2 drivers).
  if r.status = 'waiting' and r.auto_start_at is not null and r.auto_start_at <= now() then
    perform public._game_autostart(room);
    select * into r from public.game_rooms where id = room;
    if r.status = 'waiting' and r.auto_start_at is not null then
      -- Too few drivers left: an ordinary lobby from now on (the host starts, or the last seat does).
      update public.game_rooms set auto_start_at = null where id = room returning * into r;
    end if;
  end if;
  -- Host hand-over also on the results screen (a gone host would otherwise lock "play again").
  if r.status in ('waiting', 'completed') then
    if r.status = 'waiting' and r.last_activity_at < now() - interval '2 hours' then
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
    'lobby', public._game_lobby_of(r),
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
$function$;

drop function if exists public.game_hall_vote(uuid, text);
drop function if exists public._hall_json(public.game_rooms);
drop function if exists public._hall_tick(uuid);
drop function if exists public._hall_start(uuid, boolean);
drop function if exists public._hall_changed();
drop function if exists public._hall_in();
drop function if exists public._hall_people(uuid);
drop function if exists public._hall_options(public.game_rooms, public.game_halls, int);
drop function if exists public._hall_count(uuid);
drop function if exists public._hall_ask(public.game_rooms, int);
drop function if exists public._hall_plain(text, jsonb, int);
drop function if exists public._hall_figures(text, jsonb, boolean, int);
drop table if exists public.game_hall_log;
drop table if exists public.game_hall_votes;
drop table if exists public.game_halls;
drop table if exists public.game_hall_conf;
alter table public.game_matchmaking_queue drop column if exists seen_at;
