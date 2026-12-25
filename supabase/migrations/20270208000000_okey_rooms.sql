-- Okey and 101 become a game of the shared rooms (docs/OKEY.md): invitations, room chat, spectators, lobby, chip tables, coins and results are the ones
-- of every other game, judged on the table server like Batak. Its own statistics, history and ranking stay and are written from the finished match.
-- New for every game: a quick match can be looked for by ONE setting (`manifest.quickBy`; Okey: classic or 101), so nobody lands at the wrong table.
-- Okey tables of older apps on the old Okey server still finish: `okey_record_game` keeps working.
-- Safe to run twice. Rollback: supabase/rollback/20270208000000_okey_rooms.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('okey', 'cards', '1.0.0', 2, 4, false, true, 20, 'grid-outline', 5,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": true, "referee": true, "quickBy": "mode",
     "settings": [{"key": "mode", "kind": "choice", "options": ["classic", "e101"], "default": "classic"},
                  {"key": "sides", "kind": "choice", "options": ["single", "pairs"], "default": "single"},
                  {"key": "fold", "kind": "choice", "options": ["off", "on"], "default": "off", "only": {"key": "mode", "is": "e101"}},
                  {"key": "assist", "kind": "choice", "options": ["off", "on"], "default": "on"},
                  {"key": "hands", "kind": "choice", "options": [1, 3, 5], "default": 3},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}')
on conflict (id) do update set is_active = true;
insert into public.table_games (game_id) values ('okey') on conflict (game_id) do nothing;

-- The rewards of the other long games: two people are enough, as at Batak (before: only four people, because the match was not in a room).
update public.game_reward_configs set is_active = false where game_id = 'okey' and version = 1;
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp, coin_participation, coin_win, coin_rank,
    min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note, full_play_seconds, short_coin_participation, short_coin_win, short_coin_rank)
select 'okey', 2, true, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp, coin_participation, coin_win, coin_rank,
    2, min_play_seconds, daily_reward_cap, global_xp_percent, 'long game (coin balance), in a room like the others', full_play_seconds, short_coin_participation, short_coin_win, short_coin_rank
from public.game_reward_configs where game_id = 'okey' and version = 1
on conflict (game_id, version) do update set is_active = true;

-- Missions and achievements like every other game's, now that the common referee decides.
insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('okey_first_win', 'okey', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, null, 10),
  ('okey_games_25', 'okey', 'games_played', null, 25, 'rare', 'game-controller-outline', 80, 50, null, 20),
  ('okey_wins_10', 'okey', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, null, 30),
  ('okey_streak_3', 'okey', 'win_streak', null, 3, 'rare', 'flame-outline', 60, 40, null, 40),
  ('okey_streak_5', 'okey', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, null, 50),
  ('okey_level_10', 'okey', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 60),
  ('okey_level_20', 'okey', 'level', null, 20, 'epic', 'star-outline', 150, 120, null, 70),
  ('okey_games_100', 'okey', 'games_played', null, 100, 'epic', 'calendar-outline', 150, 100, null, 80),
  ('okey_wins_50', 'okey', 'wins', null, 50, 'legendary', 'trophy-outline', 250, 200, null, 90)
on conflict (id) do update set is_active = true;

insert into public.missions (id, game_id, kind, period, target, reward_xp, reward_coins, sort_order) values
  ('okey_daily_3', 'okey', 'games_played', 'daily', 3, 40, 20, 10),
  ('okey_daily_win', 'okey', 'wins', 'daily', 1, 40, 20, 20),
  ('okey_daily_xp', 'okey', 'xp_earned', 'daily', 150, 30, 20, 30),
  ('okey_weekly_10', 'okey', 'games_played', 'weekly', 10, 120, 80, 40),
  ('okey_weekly_wins_5', 'okey', 'wins', 'weekly', 5, 120, 90, 50),
  ('okey_weekly_friend_3', 'okey', 'friend_play', 'weekly', 3, 80, 60, 60),
  ('okey_once_first', 'okey', 'games_played', 'once', 1, 30, 50, 70),
  ('okey_once_50', 'okey', 'games_played', 'once', 50, 200, 200, 80),
  ('okey_once_wins_25', 'okey', 'wins', 'once', 25, 250, 300, 90)
on conflict (id) do update set is_active = true;

-- 1) Quick match by one setting ---------------------------------------------------------------------------------------------------------------------------
alter table public.game_matchmaking_queue add column if not exists wish jsonb not null default '{}'::jsonb;

-- What somebody asked for, as a piece of the room's settings: {"mode": "e101"}; {} for games without such a choice. Nothing chosen = the default.
create or replace function public._game_wish(gid text, choice text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  f jsonb;
  x jsonb;
begin
  select e into f from public.games g, jsonb_array_elements(coalesce(g.manifest->'settings', '[]'::jsonb)) e
   where g.id = gid and e->>'key' = g.manifest->>'quickBy' and e->>'kind' = 'choice';
  if f is null then return '{}'::jsonb; end if;
  if choice is null then return jsonb_build_object(f->>'key', f->'default'); end if;
  select o into x from jsonb_array_elements(f->'options') o where o#>>'{}' = choice;
  if x is null then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return jsonb_build_object(f->>'key', x);
end;
$$;
revoke execute on function public._game_wish(text, text) from public, anon, authenticated;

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

drop function if exists public._game_queue_enter(text, integer);
CREATE OR REPLACE FUNCTION public._game_queue_enter(game text, entry integer, choice text default null)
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
revoke execute on function public._game_queue_enter(text, integer, text) from public, anon, authenticated;

create or replace function public.game_queue_join_as(game text, stake integer, choice text) returns jsonb
language sql security definer set search_path = '' as $$
  select public._game_queue_enter(game, greatest(0, coalesce(stake, 0)), choice);
$$;
revoke execute on function public.game_queue_join_as(text, integer, text) from public, anon;
grant execute on function public.game_queue_join_as(text, integer, text) to authenticated;

-- 2) Chips: a match in a room gives them back or pays them like every other game ------------------------------------------------------------------------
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
      if gid = 'okey' and not exists (select 1 from public.game_sessions s where s.id = h.match_id) then
        -- a table of the old Okey server, which writes its result when the match ends; after six hours there will be none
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

-- 3) Okey's own book: every finished match with its hands, everybody's numbers by kind of table -----------------------------------------------------------
create or replace function public._okey_store(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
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
end;
$$;
revoke execute on function public._okey_store(jsonb) from public, anon, authenticated;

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
  v_people uuid[];
  v_rows jsonb;
  r record;
begin
  if v_id is null or v_game is null then raise exception 'okey_record_game: bad payload' using errcode = '22023'; end if;
  if exists (select 1 from public.okey_games where id = v_id) then return v_id; end if; -- idempotent: the server may retry
  select bool_or((x ->> 'isBot')::boolean) into v_with_bots from jsonb_array_elements(p -> 'seats') x;

  perform public._okey_store(p);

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

-- A finished match of the rooms: what the referee kept of it goes into the same book. Chips, coins and XP come from the common results, never from here,
-- and nothing here may cost the result itself.
create or replace function public._okey_finished() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e   jsonb := new.state->'engine';
  g   jsonb := e->'game';
  c   jsonb := g->'config';
  won jsonb := coalesce(new.state->'views'->'_'->'winners', '[]'::jsonb);
begin
  if new.status <> 'completed' or old.status = 'completed' or g is null or exists (select 1 from public.okey_games x where x.id = new.id) then return null; end if;
  begin
    perform public._okey_store(jsonb_build_object(
      'id', new.id, 'settings', jsonb_build_object('game', c, 'botFill', case when exists (select 1 from jsonb_array_elements_text(e->'seats') x where x like 'cpu:%') then e->>'bots' end),
      'comboKey', concat_ws(':', c->>'mode', case when (c->>'team')::boolean then 'team' else 'solo' end, case when (c->>'fold')::boolean then 'fold' else 'nofold' end,
                            case when (c->>'assisted')::boolean then 'help' else 'nohelp' end),
      'complete', g->>'status' = 'gameOver',
      'startedAt', floor(extract(epoch from new.started_at) * 1000)::bigint, 'endedAt', floor(extract(epoch from greatest(now(), new.started_at)) * 1000)::bigint,
      'scores', g->'scores', 'hands', coalesce(g->'history', '[]'::jsonb),
      'winners', (select coalesce(jsonb_agg(x.n - 1), '[]'::jsonb) from jsonb_array_elements_text(e->'seats') with ordinality x(id, n) where won ? x.id),
      'seats', (select jsonb_agg(jsonb_build_object('seat', x.n - 1, 'isBot', x.id like 'cpu:%',
                  'userId', case when x.id not like 'cpu:%' then x.id end, 'botLevel', case when x.id like 'cpu:%' then e->>'bots' end,
                  'name', case when x.id like 'cpu:%' then 'Bot ' || split_part(x.id, ':', 2) else (select coalesce(nullif(p.display_name, ''), p.username) from public.profiles p where p.id = x.id::uuid) end,
                  'tookOver', (e->'gone') ? x.id or (e->'asleep') ? x.id) order by x.n)
                from jsonb_array_elements_text(e->'seats') with ordinality x(id, n))));
  exception when others then raise warning 'okey book failed for %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function public._okey_finished() from public, anon, authenticated;
drop trigger if exists game_sessions_okey_book on public.game_sessions;
create trigger game_sessions_okey_book after update of status on public.game_sessions
  for each row when (new.game_id = 'okey' and new.status = 'completed') execute function public._okey_finished();
