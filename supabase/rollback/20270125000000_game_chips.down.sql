-- Rollback of 20270125000000_game_chips.sql: every table is a friendly table again. Chips are play money without a price and go with the feature;
-- coins, XP, rooms and results stay. Matches that are being played go on.
drop trigger if exists game_room_participants_chips on public.game_room_participants;
drop trigger if exists game_sessions_chips_start on public.game_sessions;
drop trigger if exists game_sessions_chips_cancelled on public.game_sessions;
drop trigger if exists game_results_chips on public.game_results;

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
$function$;

create or replace function public._game_queue_json(q game_matchmaking_queue)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case when q.id is null then null else jsonb_build_object('id', q.id, 'game_id', q.game_id, 'status', q.status, 'room_id', q.room_id,
    'queued_at', q.queued_at, 'skill', q.skill) end;
$function$;

create or replace function public.game_queue_join(game text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

create or replace function public._game_room_json(r game_rooms, viewer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', r.id, 'game_id', r.game_id, 'name', r.name, 'visibility', r.visibility, 'status', r.status,
    'host', public._game_profile(r.host_id), 'host_id', r.host_id,
    'min_players', r.min_players, 'max_players', r.max_players, 'allow_spectators', r.allow_spectators,
    'settings', r.settings, 'source', r.source, 'created_at', r.created_at,
    'players', (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player'),
    -- The code is a join secret: only for people already in the room.
    'code', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.code end,
    'venue_room_id', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.venue_room_id end
  );
$function$;

create or replace function public._game_chat_invite(mid uuid, me uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m       public.messages;
  r       public.game_rooms;
  players integer;
  st      text;
  mine    public.game_room_participants;
begin
  select * into m from public.messages x where x.id = mid;
  if not found or m.type <> 'game_invite' or m.deleted_at is not null or me is null or not public._can_read(m.conversation_id, me) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select * into r from public.game_rooms x where x.id = public.try_uuid(m.metadata ->> 'room_id');
  if not found or m.sender_id is null or public.is_blocked_between(r.host_id, me) or public.is_blocked_between(m.sender_id, me) then
    return jsonb_build_object('message_id', m.id, 'state', 'unavailable', 'game_id', m.metadata ->> 'game_id');
  end if;
  select count(*) into players from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player';
  select * into mine from public.game_room_participants p where p.room_id = r.id and p.user_id = me;
  st := case
    when mine.status = 'joined' then 'joined'
    when r.status = 'in_progress' then 'in_progress'
    when r.status <> 'waiting' then 'closed'
    when mine.status = 'kicked' then 'not_allowed'
    when not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = m.sender_id and p.status = 'joined') then 'expired'
    when not (r.visibility = 'public' or (r.visibility = 'friends' and public.are_friends(r.host_id, me)) or public.are_friends(m.sender_id, me)) then 'not_allowed'
    when players >= r.max_players then 'full'
    else 'open'
  end;
  return jsonb_build_object(
    'message_id', m.id, 'state', st, 'room_id', r.id, 'game_id', r.game_id, 'room_name', r.name, 'status', r.status,
    'players', players, 'max_players', r.max_players, 'sender', public._game_profile(m.sender_id));
end;
$function$;

create or replace function public.okey_record_game(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_game jsonb := p -> 'settings' -> 'game';
  v_team boolean := (v_game ->> 'team')::boolean;
  v_complete boolean := (p ->> 'complete')::boolean;
  v_with_bots boolean;
  v_combo text := p ->> 'comboKey';
  s jsonb;
  h jsonb;
  v_seat int;
  v_won boolean;
  v_hands_played int;
  v_hands_won int;
  v_score int;
begin
  if v_id is null or v_game is null then raise exception 'okey_record_game: bad payload' using errcode = '22023'; end if;
  if exists (select 1 from public.okey_games where id = v_id) then return v_id; end if; -- idempotent: the server may retry
  select bool_or((x ->> 'isBot')::boolean) into v_with_bots from jsonb_array_elements(p -> 'seats') x;

  insert into public.okey_games (id, mode, team, fold, assisted, hands, combo_key, bot_fill, with_bots, complete, scores, winners, started_at, ended_at)
  values (v_id, v_game ->> 'mode', v_team, (v_game ->> 'fold')::boolean, (v_game ->> 'assisted')::boolean, (v_game ->> 'hands')::smallint, v_combo,
          nullif(p -> 'settings' ->> 'botFill', ''), coalesce(v_with_bots, false), v_complete,
          array(select jsonb_array_elements_text(p -> 'scores')::int),
          array(select jsonb_array_elements_text(p -> 'winners')::smallint),
          to_timestamp(((p ->> 'startedAt')::bigint) / 1000.0), to_timestamp(((p ->> 'endedAt')::bigint) / 1000.0));

  for h in select * from jsonb_array_elements(p -> 'hands') loop
    insert into public.okey_game_history (game_id, hand_no, finisher, kind, multiplier, deltas)
    values (v_id, (h ->> 'handNo')::smallint, nullif(h ->> 'finisher', '')::smallint, h ->> 'kind', (h ->> 'multiplier')::smallint,
            array(select jsonb_array_elements_text(h -> 'deltas')::int));
  end loop;

  for s in select * from jsonb_array_elements(p -> 'seats') loop
    v_seat := (s ->> 'seat')::int;
    v_score := (p -> 'scores' ->> v_seat)::int;
    v_won := v_complete and exists (select 1 from jsonb_array_elements_text(p -> 'winners') w where w::int = v_seat);
    insert into public.okey_game_players (game_id, seat, user_id, name, is_bot, bot_level, took_over, score, won)
    values (v_id, v_seat, nullif(s ->> 'userId', '')::uuid, left(s ->> 'name', 60), (s ->> 'isBot')::boolean, nullif(s ->> 'botLevel', ''),
            coalesce((s ->> 'tookOver')::boolean, false), v_score, v_won);
    -- statistics: only people, only finished games
    if v_complete and not (s ->> 'isBot')::boolean and nullif(s ->> 'userId', '') is not null
       and exists (select 1 from auth.users u where u.id = (s ->> 'userId')::uuid) then
      select count(*), count(*) filter (where
               (x ->> 'finisher') is not null and ((x ->> 'finisher')::int = v_seat or (v_team and ((x ->> 'finisher')::int % 2) = (v_seat % 2))))
        into v_hands_played, v_hands_won from jsonb_array_elements(p -> 'hands') x;
      insert into public.okey_player_stats as st (user_id, combo_key, with_bots, games, wins, hands_played, hands_won, score_total, last_played)
      values ((s ->> 'userId')::uuid, v_combo, coalesce(v_with_bots, false), 1, case when v_won then 1 else 0 end, v_hands_played, v_hands_won, v_score, now())
      on conflict (user_id, combo_key, with_bots) do update set
        games = st.games + 1, wins = st.wins + excluded.wins, hands_played = st.hands_played + excluded.hands_played,
        hands_won = st.hands_won + excluded.hands_won, score_total = st.score_total + excluded.score_total, last_played = now();
    end if;
  end loop;
  return v_id;
end;
$function$;


do $$
declare f text;
begin
  foreach f in array array['okey_chips_refund(uuid)', 'okey_chips_hold(uuid,uuid[],integer)', 'okey_chips_refusal(uuid,integer)', 'chips_match(uuid)', 'chips_room(uuid)',
      'chips_claim_free(text)', 'chips_me(text)', 'game_create_table(text,text,text,integer,jsonb,boolean,integer)', 'game_queue_join_table(text,integer)', '_game_queue_enter(text,integer)',
      '_chips_recover(uuid,text)', '_chips_cancelled()', '_chips_done()', '_chips_start()', '_chips_seat()', '_chips_settle_session(uuid)', '_chips_settle(uuid,jsonb,boolean)',
      '_chip_share(bigint,bigint,bigint)', '_chips_refund(uuid)', '_chips_hold(uuid,text,uuid[],integer)', '_chips_refusal(uuid,text,integer)', '_chip_apply(uuid,text,bigint,text,uuid,text)',
      '_chip_wallet(uuid,text)'] loop
    execute format('drop function if exists public.%s', f);
  end loop;
end $$;
drop table if exists public.chip_holds, public.chip_transactions, public.chip_wallets, public.chip_tables, public.chip_games;
alter table public.game_rooms drop column if exists stake;
alter table public.game_matchmaking_queue drop column if exists stake;
delete from public.economy_settings where key like 'chips_%';
delete from public.chat_limits where action in ('chips_free', 'chips_read');
