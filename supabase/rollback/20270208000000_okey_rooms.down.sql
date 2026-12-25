-- Takes 20270208000000_okey_rooms.sql back: Okey leaves the rooms (its row stays, switched off: finished matches point to it), running matches end without a
-- result (chips go back), and the functions are the ones of before. The book of finished matches stays.
drop trigger if exists game_sessions_okey_book on public.game_sessions;
drop function if exists public._okey_finished();
select public._game_cancel(s.id) from public.game_sessions s where s.game_id = 'okey' and s.status = 'in_progress';
update public.game_rooms set status = 'cancelled', updated_at = now() where game_id = 'okey' and status = 'waiting';
update public.game_matchmaking_queue set status = 'cancelled' where game_id = 'okey' and status = 'waiting';
delete from public.table_games where game_id = 'okey';
update public.games set is_active = false where id = 'okey';
update public.missions set is_active = false where game_id = 'okey';
update public.achievements set is_active = false where game_id = 'okey';
delete from public.game_reward_configs where game_id = 'okey' and version = 2;
update public.game_reward_configs set is_active = true where game_id = 'okey' and version = 1;
drop function if exists public.game_queue_join_as(text, integer, text);
drop function if exists public._game_queue_enter(text, integer, text);
CREATE OR REPLACE FUNCTION public._game_queue_enter(game text, entry integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := public._game_me();
  q   public.game_matchmaking_queue;
  why text;
begin
  perform public._check_rate('game_queue');
  if not exists (select 1 from public.games g where g.id = game and g.is_active) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  if entry > 0 then
    perform public._chips_recover(me, game);
    why := public._chips_refusal(me, game, entry);
    if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  end if;
  update public.game_matchmaking_queue set status = 'expired' where status = 'waiting' and queued_at < now() - interval '5 minutes';
  select * into q from public.game_matchmaking_queue where user_id = me and status = 'waiting';
  if found and (q.game_id <> game or q.stake <> entry) then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    q := null;
  end if;
  if q.id is null then
    perform public._game_check_active_rooms(me);
    insert into public.game_matchmaking_queue (user_id, game_id, skill, stake) values (me, game, public._game_skill(me, game), entry) returning * into q;
  end if;
  perform public._game_try_match(q.id);
  select * into q from public.game_matchmaking_queue where id = q.id;
  return public._game_queue_json(q);
end;
$function$;
revoke execute on function public._game_queue_enter(text, integer) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION public._game_try_match(qid uuid)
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
  select * into g from public.games where id = q.game_id;
  -- A chip table is only for people who can pay its entry; some games need every chair (public.chip_games).
  seats := case when q.stake > 0 then (select c.seats from public.chip_games c where c.game_id = q.game_id) end;
  if q.stake > 0 and public._chips_refusal(q.user_id, q.game_id, q.stake) is not null then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    return null;
  end if;
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking' and x.stake = q.stake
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
    where w.game_id = q.game_id and w.status = 'waiting' and w.id <> q.id and w.stake = q.stake
      and (q.stake = 0 or public._chips_refusal(w.user_id, w.game_id, w.stake) is null)
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, stake)
  values (g.id, host, 'Quick match', 'public', public._game_code(), coalesce(seats, greatest(2, g.min_players)), coalesce(seats, g.max_players),
          public._game_settings(g.id, '{}'::jsonb), 'matchmaking', q.stake)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$function$;
drop function if exists public._game_wish(text, text);
alter table public.game_matchmaking_queue drop column if exists wish;
CREATE OR REPLACE FUNCTION public._chips_recover(uid uuid, gid text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  h  public.chip_holds;
  st text;
  rm uuid;
begin
  for h in select * from public.chip_holds x where x.user_id = uid and x.game_id = gid and x.status = 'held' order by x.created_at limit 5 loop
    begin
      if gid = 'okey' then
        -- its server writes the result when the match ends; after six hours there will be none
        if h.created_at < now() - interval '6 hours' then perform public._chips_refund(h.match_id); end if;
        continue;
      end if;
      select s.status, s.room_id into st, rm from public.game_sessions s where s.id = h.match_id;
      if not found or st = 'cancelled' then
        perform public._chips_refund(h.match_id);
      elsif st = 'completed' then
        perform public._chips_settle_session(h.match_id);
      elsif h.created_at < now() - interval '2 hours'
            and not exists (select 1 from public.game_room_participants p where p.room_id = rm and p.status = 'joined' and p.last_seen_at > now() - interval '2 hours') then
        perform public._game_cancel(h.match_id);  -- gives everybody the entry back
      end if;
    exception when others then raise warning 'chips recovery failed for match %: %', h.match_id, sqlerrm;
    end;
  end loop;
end;
$function$;
CREATE OR REPLACE FUNCTION public.okey_record_game(p jsonb)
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
  v_people uuid[];
  v_rows jsonb;
  r record;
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

  -- Chips and coins (docs/OKEY.md). Neither may ever cost the record itself: a failure is a warning, and the chips are given back later.
  -- `absent`: a computer was playing this chair when the game ended, i.e. the person left and did not come back.
  begin
    select jsonb_agg(jsonb_build_object('user_id', x->>'userId', 'left', coalesce((x->>'absent')::boolean, false),
             'win', exists (select 1 from jsonb_array_elements_text(p->'winners') w where w::int = (x->>'seat')::int),
             'score', (p->'scores'->>((x->>'seat')::int))::int, 'place', x->>'place'))
      into v_rows from (
        -- the winners first, then by the score: the lowest wins in 101, the highest in classic Okey
        select e || jsonb_build_object('place', rank() over (order by exists (select 1 from jsonb_array_elements_text(p->'winners') w where w = e->>'seat') desc,
                 case when v_team then 0 else (p->'scores'->>((e->>'seat')::int))::int * case when v_game->>'mode' = 'e101' then 1 else -1 end end)) as x
        from jsonb_array_elements(p->'seats') e) seats where nullif(x->>'userId', '') is not null;
    perform public._chips_settle(v_id, case when v_complete then coalesce(v_rows, '[]'::jsonb) else '[]'::jsonb end, v_team);
  exception when others then raise warning 'okey chips failed for %: %', v_id, sqlerrm;
  end;
  begin
    select coalesce(array_agg((x->>'userId')::uuid order by x->>'userId'), '{}'::uuid[]) into v_people
      from jsonb_array_elements(p->'seats') x where nullif(x->>'userId', '') is not null;
    if v_complete and not coalesce(v_with_bots, false) and cardinality(v_people) = 4 then
      for r in select (x->>'user_id')::uuid as uid, (x->>'win')::boolean as win, (x->>'left')::boolean as gone, (x->>'score')::int as score, (x->>'place')::int as place
               from jsonb_array_elements(v_rows) x order by 1 loop
        continue when r.gone or not exists (select 1 from auth.users u where u.id = r.uid);
        perform public._reward_book_session(r.uid, 'okey', v_id, 'game', 'finished', r.place, 4, r.win and jsonb_array_length(p->'winners') < 4, 0,
          (((p->>'endedAt')::bigint - (p->>'startedAt')::bigint) / 1000)::int, r.score,
          jsonb_build_object('outside', true, 'group', public._players_key(v_people),
            'friend_play', exists (select 1 from unnest(v_people) o where o <> r.uid and public.are_friends(r.uid, o))));
      end loop;
    end if;
  exception when others then raise warning 'okey reward failed for %: %', v_id, sqlerrm;
  end;
  return v_id;
end;
$function$;
drop function if exists public._okey_store(jsonb);
