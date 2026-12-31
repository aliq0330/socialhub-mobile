-- Rollback of 20270322000000_game_stats.sql. Rewards that were booked stay; the statistics (all of them can be written again from the results) go.
create or replace function public._reward_book_session(uid uuid, gid text, sid uuid, src text, st text, place integer, players integer, won boolean, units integer, duration integer, score integer, ctx jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cfg      public.game_reward_configs;
  today    date := public._economy_day();
  booked   int;
  fin_today int;
  xp_today int;
  coin_today int;
  capped   boolean;
  trunc    boolean := false;
  first    boolean;
  calc     jsonb;
  m        record;
  mx       int := 100;
  mc       int := 100;
  mmax     int := coalesce(public._setting('max_multiplier_x100'), 500);
  gx       int;
  gc       int;
  glx      int;
  g_xp_day int;
  g_coin_day int;
  gp       public.game_player_progress;
  xr       jsonb;
  glr      jsonb;
  streak   int;
  p        public.reward_profiles;
  used_item text;
  after    jsonb;
  detail   jsonb;
  j        jsonb;
  outside  boolean := coalesce((ctx->>'outside')::boolean, false);  -- a match that is not in game_sessions (Okey, docs/OKEY.md)
  grp      text;                                                    -- who played, as one word: the same people always give the same one
  short    boolean;
  halved   boolean := false;
begin
  select * into cfg from public.game_reward_configs c where c.game_id = gid and c.is_active;
  if not found or not cfg.eligible then return null; end if;
  if players < cfg.min_players or coalesce(duration, 0) < cfg.min_play_seconds then return null; end if;

  perform public._economy_ensure_user(uid);
  perform public._wallet_lock(uid);
  if exists (select 1 from public.reward_events e where e.source = src and e.session_id = sid and e.user_id = uid) then return null; end if;
  if outside and exists (select 1 from public.reward_events e where e.user_id = uid and e.game_id = gid and e.detail->>'match' = sid::text) then return null; end if;

  select count(*), coalesce(sum(e.xp), 0), coalesce(sum(e.coins) filter (where e.coins > 0), 0), count(*) filter (where e.detail->>'status' = 'finished')
    into booked, xp_today, coin_today, fin_today
  from public.reward_events e
  where e.user_id = uid and e.game_id = gid and e.day = today and e.source in ('racing', 'game');
  capped := cfg.daily_reward_cap is not null and booked >= cfg.daily_reward_cap;
  first := st = 'finished' and fin_today = 0 and not capped;

  for m in select xp_x100, coin_x100 from public.reward_multipliers
           where is_active and now() >= starts_at and now() < ends_at and game_id in (gid, 'global') loop
    mx := mx * m.xp_x100 / 100;
    mc := mc * m.coin_x100 / 100;
  end loop;
  mx := least(mx, mmax);
  mc := least(mc, mmax);

  -- A long game that ended early pays the coins of a short one. XP does not change.
  j := to_jsonb(cfg);
  short := cfg.short_coin_participation is not null and coalesce(duration, 0) < cfg.full_play_seconds;
  if short then
    j := j || jsonb_build_object('coin_participation', cfg.short_coin_participation, 'coin_win', coalesce(cfg.short_coin_win, 0), 'coin_rank', coalesce(cfg.short_coin_rank, 0));
  end if;
  calc := public._reward_calc(j, st, place, players, won, coalesce(units, 0), first);
  gx := (calc->>'xp')::int * mx / 100;
  gc := (calc->>'coins')::int * mc / 100;
  -- Exactly the same people again and again: after so many matches in a day the coins are halved, never taken away. XP does not change.
  grp := coalesce(ctx->>'group', (select public._players_key(s.players) from public.game_sessions s where s.id = sid));
  if grp is not null and gc > 0 and (select count(*) from public.reward_events e where e.user_id = uid and e.day = today and e.source in ('racing', 'game')
                                     and e.detail->>'group' = grp) >= coalesce(public._setting('same_group_full_games'), 1000000) then
    gc := (gc + 1) / 2;
    halved := true;
  end if;
  if capped then
    gx := 0; gc := 0;
    insert into public.economy_flags (user_id, game_id, kind, detail) values (uid, gid, 'daily_cap_reached', jsonb_build_object('rewarded_today', booked))
    on conflict do nothing;
  end if;
  if cfg.daily_xp_cap is not null and gx > greatest(0, cfg.daily_xp_cap - xp_today) then gx := greatest(0, cfg.daily_xp_cap - xp_today); trunc := true; end if;
  if cfg.daily_coin_cap is not null and gc > greatest(0, cfg.daily_coin_cap - coin_today) then gc := greatest(0, cfg.daily_coin_cap - coin_today); trunc := true; end if;

  glx := gx * cfg.global_xp_percent / 100;
  select coalesce(sum(t.amount), 0) into g_xp_day from public.xp_transactions t
    where t.user_id = uid and t.game_id = 'global' and t.source_type = 'game_reward' and t.day = today;
  select coalesce(sum(t.amount), 0) into g_coin_day from public.wallet_transactions t
    where t.user_id = uid and t.type = 'game_reward' and t.day = today and t.amount > 0;
  if glx > greatest(0, public._setting('global_daily_xp_cap') - g_xp_day) then
    glx := greatest(0, public._setting('global_daily_xp_cap') - g_xp_day); trunc := true;
    insert into public.economy_flags (user_id, game_id, kind) values (uid, 'global', 'global_cap_reached') on conflict do nothing;
  end if;
  if gc > greatest(0, public._setting('global_daily_coin_cap') - g_coin_day) then
    gc := greatest(0, public._setting('global_daily_coin_cap') - g_coin_day); trunc := true;
    insert into public.economy_flags (user_id, game_id, kind) values (uid, 'global', 'global_cap_reached') on conflict do nothing;
  end if;
  if gx + gc >= 5000 then
    insert into public.economy_flags (user_id, game_id, kind, detail) values (uid, gid, 'big_reward', jsonb_build_object('xp', gx, 'coins', gc, 'session', sid))
    on conflict do nothing;
  end if;

  -- Game progress: counters first, then the XP (which moves the level).
  insert into public.game_player_progress (user_id, game_id) values (uid, gid) on conflict (user_id, game_id) do nothing;
  select * into gp from public.game_player_progress g where g.user_id = uid and g.game_id = gid for update;
  update public.game_player_progress g set
    games_played = g.games_played + 1,
    wins = g.wins + case when won then 1 else 0 end,
    podiums = g.podiums + case when st = 'finished' and place <= 3 then 1 else 0 end,
    win_streak = case when won then g.win_streak + 1 else 0 end,
    best_win_streak = greatest(g.best_win_streak, case when won then g.win_streak + 1 else 0 end),
    best_score = case when score is null then g.best_score else greatest(coalesce(g.best_score, score), score) end,
    last_played_at = now(), updated_at = now()
  where g.user_id = uid and g.game_id = gid;
  xr := public._xp_apply(uid, gid, gx, gid, 'game_reward', sid::text, cfg.version);
  glr := public._xp_apply(uid, 'global', glx, gid, 'game_reward', sid::text, cfg.version);
  perform public._wallet_apply(uid, gc, 'game_reward', gid, 'game:' || sid::text,
                               jsonb_build_object('session', sid, 'place', place, 'players', players, 'won', won));

  -- Play-day streak (global): any rewarded day.
  select * into p from public.reward_profiles r where r.user_id = uid for update;
  streak := case when p.last_race_day = today then greatest(p.streak_days, 1) when p.last_race_day = today - 1 then p.streak_days + 1 else 1 end;
  update public.reward_profiles set streak_days = streak, best_streak = greatest(best_streak, streak), last_race_day = today, updated_at = now()
  where user_id = uid;

  -- Which item was used (a car): usage statistics for "win with this car".
  used_item := ctx->>'item_id';
  if used_item is not null and exists (select 1 from public.game_items i where i.id = used_item and i.game_id = gid) then
    insert into public.game_item_usage as u (user_id, item_id, game_id, games, wins) values (uid, used_item, gid, 1, case when won then 1 else 0 end)
    on conflict (user_id, item_id) do update set games = u.games + 1, wins = u.wins + excluded.wins;
  end if;

  after := public._economy_after_reward(uid, gid, gx, glx, gc, won, st, ctx);

  detail := coalesce(ctx, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('group', grp, 'match', case when outside then sid end,
    'short', case when short then true end, 'halved', case when halved then true end)) || jsonb_build_object(
    'game_id', gid, 'status', st, 'place', place, 'drivers', players, 'won', won, 'first_today', first, 'capped', capped, 'truncated', trunc,
    'streak', streak, 'config_version', cfg.version, 'game_xp', gx, 'global_xp', glx,
    'xp_x100', mx, 'coin_x100', mc,
    'level_before', coalesce((xr->>'level_before')::int, gp.level), 'level_after', coalesce((xr->>'level_after')::int, gp.level),
    'global_level_before', coalesce((glr->>'level_before')::int, public._scope_level(uid, 'global')),
    'global_level_after', coalesce((glr->>'level_after')::int, public._scope_level(uid, 'global')),
    'items', coalesce(after->'items', '[]'::jsonb), 'achievements', coalesce(after->'achievements', '[]'::jsonb));
  insert into public.reward_events (user_id, source, session_id, xp, coins, day, detail, game_id, config_version, global_xp)
  values (uid, src, case when outside then null else sid end, gx, gc, today, detail, gid, cfg.version, glx);
  return detail;
end;
$function$;

create or replace function public.leaderboard_get(scope text, board text default 'xp', period text default 'all', lim integer default 50, off integer default 0)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  src  text;
  col  text;
  n    int := greatest(1, least(coalesce(lim, 50), 100));
  o    int := greatest(0, coalesce(off, 0));
  wk   text := public._economy_week(public._economy_day());
  sid  text;
  entries jsonb;
  my_value bigint;
  my_rank  int;
begin
  perform public._check_rate('economy_read');
  if not exists (select 1 from public.economy_scopes s where s.id = scope) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if board not in ('xp', 'wins', 'coins') or period not in ('all', 'week', 'season') then raise exception 'invalid_board' using errcode = 'P0001'; end if;
  perform public._seasons_roll();
  col := case board when 'xp' then 'xp' when 'wins' then 'wins' else 'coins_earned' end;
  if period = 'all' then
    if scope = 'global' and board = 'xp' then
      src := 'select user_id, xp::bigint as value, public._reward_level(xp) as lvl from public.reward_profiles';
    elsif scope = 'global' and board = 'coins' then
      src := 'select user_id, earned_play::bigint as value, null::int as lvl from public.wallets';
    elsif scope <> 'global' and board = 'xp' then
      src := format('select user_id, xp::bigint as value, level as lvl from public.game_player_progress where game_id = %L', scope);
    elsif scope <> 'global' and board = 'wins' then
      src := format('select user_id, wins::bigint as value, level as lvl from public.game_player_progress where game_id = %L', scope);
    else
      raise exception 'invalid_board' using errcode = 'P0001';
    end if;
  elsif period = 'week' then
    src := format('select user_id, %I::bigint as value, null::int as lvl from public.weekly_progress where game_id = %L and week_key = %L', col, scope, wk);
  else
    select s.id into sid from public.seasons s where s.game_id = scope and s.status = 'active';
    if sid is null then
      return jsonb_build_object('scope', scope, 'board', board, 'period', period, 'season', null, 'entries', '[]'::jsonb, 'me', null);
    end if;
    src := format('select user_id, %I::bigint as value, null::int as lvl from public.season_progress where season_id = %L', col, sid);
  end if;
  execute format($q$
    select coalesce(jsonb_agg(jsonb_build_object('rank', t.rank, 'user', public._game_profile(t.user_id), 'value', t.value, 'level', t.lvl) order by t.rank), '[]'::jsonb)
    from (select s.user_id, s.value, s.lvl, (%s + row_number() over (order by s.value desc, s.user_id))::int as rank
          from (select * from (%s) q where q.value > 0 order by q.value desc, q.user_id limit %s offset %s) s) t$q$, o, src, n, o) into entries;
  execute format('select value from (%s) q where q.user_id = %L', src, me) into my_value;
  if coalesce(my_value, 0) > 0 then
    execute format('select count(*) + 1 from (%s) q where q.value > %s or (q.value = %s and q.user_id < %L)', src, my_value, my_value, me) into my_rank;
  end if;
  return jsonb_build_object('scope', scope, 'board', board, 'period', period, 'season', sid, 'week', case when period = 'week' then wk end,
                            'entries', entries, 'me', case when my_rank is null then null else jsonb_build_object('rank', my_rank, 'value', my_value) end);
end;
$$;

create or replace function public._season_close(sid text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.seasons;
  r record;
begin
  update public.seasons set status = 'ended' where id = sid and status = 'active' returning * into s;
  if not found then return; end if;
  -- The final ranking is archived (kept forever); items and coins already earned are never touched.
  insert into public.season_results (season_id, user_id, game_id, rank, xp, wins)
  select p.season_id, p.user_id, p.game_id, (row_number() over (order by p.xp desc, p.wins desc, p.user_id))::int, p.xp, p.wins
  from public.season_progress p where p.season_id = sid and p.xp > 0
  on conflict (season_id, user_id) do nothing;
  -- Rewards by rank band, booked once per user (idempotency keys), in user-id order (the same lock order as gifts: no deadlocks).
  for r in
    select x.user_id, x.rank, w.coins, w.xp, w.item_id
    from public.season_results x join public.season_rewards w on w.season_id = x.season_id and x.rank between w.rank_from and w.rank_to
    where x.season_id = sid and x.rewarded_at is null
    order by x.user_id
  loop
    perform public._economy_ensure_user(r.user_id);
    perform public._wallet_apply(r.user_id, r.coins, 'season_reward', s.game_id, 'season:' || sid, jsonb_build_object('season', sid, 'rank', r.rank));
    perform public._xp_pair(r.user_id, s.game_id, r.xp, 'season_reward', 'season:' || sid);
    if r.item_id is not null then perform public._item_grant(r.user_id, r.item_id, 'event', 'season:' || sid); end if;
    update public.season_results set rewarded_at = now() where season_id = sid and user_id = r.user_id;
  end loop;
end;
$$;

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

create or replace function public.okey_leaderboard(period text default 'all', scope text default 'global', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz := case period when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
begin
  if period not in ('all', 'week', 'month') or scope not in ('global', 'friends') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', t.rk, 'user', public._game_profile(t.user_id), 'user_id', t.user_id,
                                                       'total_score', t.wins, 'wins', t.wins, 'games', t.games, 'is_me', t.user_id = me) order by t.rk, t.user_id), '[]'::jsonb)
    from (
      select p.user_id, count(*) filter (where p.won)::int as wins, count(*)::int as games,
             rank() over (order by count(*) filter (where p.won) desc, count(*) asc) as rk
        from public.okey_game_players p join public.okey_games g on g.id = p.game_id
       where g.complete and not g.with_bots and p.user_id is not null and g.ended_at >= since
         and (p.user_id = me or not public.is_blocked_between(me, p.user_id))
         and (scope = 'global' or p.user_id = me or public.are_friends(me, p.user_id))
       group by p.user_id
       order by wins desc, games asc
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

create or replace function public._bond_matches(me uuid, other uuid)
returns table (session_id uuid, game_id text, played_at timestamptz, versus text, points integer, total integer)
language sql stable security definer set search_path = '' as $$
  with shared as (
    select a.session_id, a.game_id, a.created_at, public._game_versus(a.outcome, a.rank, b.outcome, b.rank) as versus,
           not (coalesce((a.metadata ->> 'left')::boolean, false) or coalesce((b.metadata ->> 'left')::boolean, false)) as stayed
      from public.game_results a join public.game_results b on b.session_id = a.session_id and b.user_id = other
     where a.user_id = me
  ), daily as (
    select s.*, s.stayed and row_number() over (partition by s.stayed, (s.created_at at time zone 'Europe/Istanbul')::date order by s.created_at, s.session_id) <= 10 as counts
      from shared s
  ), scored as (
    select d.*, case when not d.counts then 0
        else 10 + case when d.versus = 'together' then 5 else 0 end
                + case when row_number() over (partition by d.counts, d.game_id order by d.created_at, d.session_id) = 1 then 5 else 0 end end as pts
      from daily d
  )
  select x.session_id, x.game_id, x.created_at, x.versus, x.pts, (sum(x.pts) over (order by x.created_at, x.session_id))::integer from scored x;
$$;

create or replace function public._place_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.game_rooms; m text; val integer; w date; was uuid; is_now uuid; low boolean;
begin
  select * into g from public.game_rooms where id = new.room_id;
  if g.place is null or g.spot is null then return null; end if;
  if coalesce((new.metadata ->> 'left')::boolean, false) then return null; end if;
  select s.metric into m from public.place_spots s where s.venue_id = g.place and s.spot = g.spot;
  if m is null then return null; end if;
  -- a host may change the settings at the table; a best time or score counts with the machine's own settings only
  if m <> 'wins' and g.settings is distinct from public._game_settings(g.game_id, (select s.settings from public.place_spots s where s.venue_id = g.place and s.spot = g.spot)) then return null; end if;
  low := m = 'time';
  if m = 'wins' then
    if new.outcome <> 'win' then return null; end if;
    w := public._place_week(); val := 1;
  else
    w := date '1970-01-01';
    if m = 'time' then select (s.state -> 'runs' -> new.user_id::text ->> 'time_ms')::integer into val from public.game_sessions s where s.id = new.session_id;
    else val := new.score; end if;
    if val is null or val <= 0 then return null; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('place_record:' || g.place || ':' || g.game_id, 0));
  was := public._place_first(g.place, g.game_id, w, low);
  insert into public.place_records as r (venue_id, game_id, week, user_id, value) values (g.place, g.game_id, w, new.user_id, val)
  on conflict (venue_id, game_id, week, user_id) do update set
    value = case when m = 'wins' then r.value + 1 when low then least(r.value, excluded.value) else greatest(r.value, excluded.value) end,
    at = case when m = 'wins' or (low and excluded.value < r.value) or (not low and excluded.value > r.value) then now() else r.at end;
  is_now := public._place_first(g.place, g.game_id, w, low);
  if was is not null and is_now is distinct from was and is_now = new.user_id and not public.is_blocked_between(was, is_now) then
    perform public._notify(was, 'place_record_beaten', jsonb_build_object('venue_id', g.place, 'game_id', g.game_id, 'metric', m, 'actor_id', is_now,
        'name', (select coalesce(nullif(p.display_name, ''), p.username) from public.profiles p where p.id = is_now)),
      'place:' || g.place || ':' || g.game_id || ':' || new.session_id::text);
  end if;
  return null;
exception when others then return null; -- a finished match is never lost over a board
end;
$$;

create or replace function public.economy_public_profile(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  p  public.reward_profiles;
begin
  if target is distinct from me and not public.can_view_profile(target) then return null; end if;
  select * into p from public.reward_profiles where user_id = target;
  return jsonb_build_object(
    'level', public._reward_level(coalesce(p.xp, 0)), 'xp', coalesce(p.xp, 0),
    'worn', (select coalesce(jsonb_object_agg(e.slot, e.item_id), '{}'::jsonb) from public.game_equipped_items e where e.user_id = target and e.game_id = 'global'),
    'careers', (select coalesce(jsonb_agg(jsonb_build_object('game_id', g.game_id, 'level', g.level, 'xp', g.xp, 'games', g.games_played, 'wins', g.wins) order by g.xp desc), '[]'::jsonb)
                from public.game_player_progress g where g.user_id = target and g.games_played > 0),
    'showcase', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'game_id', i.game_id, 'category', i.category_id, 'rarity', i.rarity, 'meta', i.meta) order by s.slot), '[]'::jsonb)
                 from public.profile_showcase s join public.game_items i on i.id = s.item_id where s.user_id = target),
    'rare', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'rarity', i.rarity, 'meta', i.meta) order by i.rarity desc, i.id), '[]'::jsonb)
             from (select i2.* from public.game_item_ownership o join public.game_items i2 on i2.id = o.item_id
                   where o.user_id = target and i2.rarity in ('epic', 'legendary') and i2.category_id like '%badge%' limit 12) i),
    'achievements', (select count(*) from public.user_achievements a where a.user_id = target and a.unlocked_at is not null));
end;
$$;

create or replace function public._security_scan_games(daykey text) returns void
language sql security definer set search_path = '' as $$
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'game_cheating', 'medium', w.user_id, 'user', w.user_id::text, jsonb_build_object('sign', 'given_away', 'count', count(*), 'by', l.user_id, 'game_id', w.game_id),
         'given:' || w.user_id::text || ':' || l.user_id::text || ':' || w.game_id || ':' || daykey
    from public.game_results w
    join public.game_results l on l.session_id = w.session_id and l.user_id <> w.user_id and coalesce((l.metadata->>'left')::boolean, false)
    join public.game_sessions s on s.id = w.session_id and cardinality(s.players) = 2
   where w.outcome = 'win' and s.completed_at > now() - interval '1 day'
   group by w.user_id, l.user_id, w.game_id having count(*) >= coalesce(public._limit('sec_given_wins'), 6)
  on conflict (dedupe_key) do nothing;
$$;

drop trigger if exists game_results_a_match on public.game_results;
drop trigger if exists okey_game_players_match on public.okey_game_players;
drop function if exists public.game_stats(uuid), public.game_stats_of(text, uuid), public.game_matches(uuid, text, boolean, integer, timestamptz), public.can_view_game_stats(uuid);
drop function if exists public._stats_sum(uuid, boolean, text), public._stats_who(uuid), public._match_noted(), public._okey_match_noted(), public._match_note(public.game_results, boolean),
  public._okey_match_note(public.okey_game_players, boolean), public._match_stats(public.game_sessions, uuid), public._match_quick(public.game_sessions, uuid, boolean),
  public._match_real(public.game_sessions, uuid), public._match_side(public.game_sessions, uuid);
drop table if exists public.player_matches;
alter table public.reward_profiles drop column if exists room_xp;
alter table public.wallets drop column if exists room_coins;
alter table public.game_player_progress drop column if exists room_xp, drop column if exists room_wins;
alter table public.weekly_progress drop column if exists room_xp, drop column if exists room_wins, drop column if exists room_coins;
alter table public.season_progress drop column if exists room_xp, drop column if exists room_wins, drop column if exists room_coins;
alter table public.user_privacy_settings drop column if exists show_game_stats;
update public.economy_settings set int_value = 3000 where key = 'global_daily_coin_cap' and int_value = 1500;
delete from public.economy_settings where key in ('same_group_paid_games', 'room_coin_games', 'same_group_counted_games');
