-- Coin balance (docs/GAME-CHIPS.md section "Coins", docs/PHASE-8-ECONOMY.md): one hour of play brings about the same coins in every game.
--
-- Until now every game but racing paid the same 8 / 12 / 4 coins for a match, whether it takes three minutes or half an hour.
--   * Three groups, fixed per game (never by the length of one match, so playing slowly earns nothing): short games keep their numbers,
--     medium games pay 14 / 20 / 5, long games 25 / 35 / 8 (taking part / winning / per player behind). A new VERSION of each config: past rewards
--     keep the version they were booked with. Nobody earns less than before.
--   * A medium game that ends within 3 minutes and a long one within 5 pay the coins of a short game (somebody gave up at once).
--   * More than 10 matches a day with exactly the same people: half the coins, never none.
--   * Daily missions: 20 coins each, five a day over all games (weekly and one-time missions stay as they are).
--   * XP does not change anywhere. No coins, goods or past rewards are touched.
--   * Okey gets a config of its own; its results come from the Okey server (20270125000000_game_chips.sql books them).
--
-- Additive: no function changes its signature, the old app keeps working. Safe to run twice.
-- Rollback: supabase/rollback/20270124000000_coin_balance.down.sql.

-- ---------------------------------------------------------------------------
-- Settings and columns
-- ---------------------------------------------------------------------------
insert into public.economy_settings (key, int_value, note) values
  ('daily_mission_claims', 5, 'daily missions one user may claim per day, all games together'),
  ('same_group_full_games', 10, 'matches a day with exactly the same people that pay full coins; later ones pay half')
on conflict (key) do nothing;

alter table public.game_reward_configs
  add column if not exists full_play_seconds integer not null default 0 check (full_play_seconds between 0 and 7200),
  add column if not exists short_coin_participation integer check (short_coin_participation between 0 and 10000),
  add column if not exists short_coin_win integer check (short_coin_win between 0 and 10000),
  add column if not exists short_coin_rank integer check (short_coin_rank between 0 and 10000);
comment on column public.game_reward_configs.full_play_seconds is 'A match shorter than this pays the short_coin_* numbers (when they are set) instead of coin_*.';

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- The same people in any order give the same word.
create or replace function public._players_key(players uuid[]) returns text
language sql immutable set search_path = '' as $$
  select md5(string_agg(p::text, ',' order by p)) from unnest(players) p;
$$;

create or replace function public._daily_missions_claimed(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.user_mission_progress x join public.missions m on m.id = x.mission_id
  where x.user_id = uid and m.period = 'daily' and x.period_key = public._mission_key('daily') and x.claimed_at is not null;
$$;
revoke all on function public._players_key(uuid[]) from public, anon, authenticated;
revoke all on function public._daily_missions_claimed(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The numbers
-- ---------------------------------------------------------------------------
do $$
declare g text;
begin
  foreach g in array array['battleship', 'golf', 'word_chain', 'pool', 'mangala', 'colorstorm', 'pisti', 'domino', 'checkers', 'bluff', 'categories', 'sketch', 'forbidden', 'starship'] loop
    if (select full_play_seconds from public.game_reward_configs where game_id = g and is_active) = 0 then
      perform public.game_reward_config_publish(g, jsonb_build_object('coin_participation', 14, 'coin_win', 20, 'coin_rank', 5,
        'full_play_seconds', 180, 'short_coin_participation', 8, 'short_coin_win', 12, 'short_coin_rank', 4, 'note', 'medium game (coin balance)'));
    end if;
  end loop;
  foreach g in array array['backgammon', 'ludo', 'vampire', 'batak', 'king', 'rummy51', 'chess', 'estate'] loop
    if (select full_play_seconds from public.game_reward_configs where game_id = g and is_active) = 0 then
      perform public.game_reward_config_publish(g, jsonb_build_object('coin_participation', 25, 'coin_win', 35, 'coin_rank', 8,
        'full_play_seconds', 300, 'short_coin_participation', 8, 'short_coin_win', 12, 'short_coin_rank', 4, 'note', 'long game (coin balance)'));
    end if;
  end loop;
end $$;

insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
  coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, full_play_seconds, short_coin_participation, short_coin_win, short_coin_rank, note)
values ('okey', 1, true, 25, 40, 15, 0, 25, 0, 25, 35, 8, 4, 60, 20, 300, 8, 12, 4, 'long game (coin balance); four real people')
on conflict (game_id, version) do nothing;

update public.missions set reward_coins = 20 where period = 'daily' and reward_coins <> 20;

-- ---------------------------------------------------------------------------
-- Functions (as before, plus the new rules)
-- ---------------------------------------------------------------------------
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

create or replace function public.mission_claim(mission text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := public._game_me();
  m   public.missions;
  key text;
  p   public.user_mission_progress;
  its text[];
  ach text[];
begin
  perform public._check_rate('economy_claim');
  select * into m from public.missions x where x.id = mission and x.is_active
    and (x.starts_at is null or x.starts_at <= now()) and (x.ends_at is null or x.ends_at > now());
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  key := public._mission_key(m.period);
  select * into p from public.user_mission_progress x where x.user_id = me and x.mission_id = m.id and x.period_key = key for update;
  if not found or p.completed_at is null then raise exception 'not_completed' using errcode = 'P0001'; end if;
  if p.claimed_at is not null then raise exception 'already_claimed' using errcode = 'P0001'; end if;
  -- Daily missions pay for the first few of the day, over all games together. The wallet lock above keeps two claims from slipping through at once.
  if m.period = 'daily' and public._daily_missions_claimed(me) >= public._setting('daily_mission_claims') then
    raise exception 'daily_missions_done' using errcode = 'P0001';
  end if;
  update public.user_mission_progress set claimed_at = now() where user_id = me and mission_id = m.id and period_key = key;
  perform public._xp_pair(me, m.game_id, m.reward_xp, 'mission_reward', m.id || ':' || key);
  perform public._wallet_apply(me, m.reward_coins, 'mission_reward', m.game_id, 'mission:' || m.id || ':' || key,
                               jsonb_build_object('mission', m.id, 'period', key));
  if m.reward_item is not null then perform public._item_grant(me, m.reward_item, 'mission', m.id); end if;
  perform public._period_add(me, m.game_id, 0, 0, 0, m.reward_coins);
  ach := public._achievement_check(me, array[m.game_id, 'global']);
  its := public._economy_check_unlocks(me, array[m.game_id, 'global']);
  return jsonb_build_object('ok', true, 'xp', m.reward_xp, 'coins', m.reward_coins, 'item', m.reward_item,
                            'achievements', to_jsonb(ach), 'items', to_jsonb(its),
                            'balance', (select balance from public.wallets where user_id = me));
end;
$function$;

create or replace function public.mission_list(scope text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me    uuid := public._game_me();
  today date := public._economy_day();
begin
  return jsonb_build_object('daily', jsonb_build_object('claimed', public._daily_missions_claimed(me), 'cap', public._setting('daily_mission_claims')),
    'missions', (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'game_id', m.game_id, 'kind', m.kind, 'period', m.period, 'target', m.target, 'item_filter', m.item_filter,
        'progress', coalesce(p.progress, 0), 'completed', p.completed_at is not null, 'claimed', p.claimed_at is not null,
        'reward_xp', m.reward_xp, 'reward_coins', m.reward_coins, 'reward_item', m.reward_item,
        'starts_at', m.starts_at, 'ends_at', m.ends_at,
        'resets_at', case m.period
            when 'daily' then ((today + 1)::timestamp at time zone 'Europe/Istanbul')
            when 'weekly' then ((date_trunc('week', today::timestamp) + interval '7 days') at time zone 'Europe/Istanbul')
            else m.ends_at end)
      order by m.period, m.sort_order, m.id), '[]'::jsonb)
    from public.missions m
    left join public.user_mission_progress p on p.user_id = me and p.mission_id = m.id and p.period_key = public._mission_key(m.period)
    where m.is_active and (scope is null or m.game_id = scope)
      and (m.starts_at is null or m.starts_at <= now()) and (m.ends_at is null or m.ends_at > now())));
end;
$function$;

create or replace function public.economy_me()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me    uuid := public._game_me();
  p     public.reward_profiles;
  w     public.wallets;
  lvl   int;
  today date := public._economy_day();
  ls    public.daily_login_state;
begin
  perform public._economy_ensure_user(me);
  select * into p from public.reward_profiles where user_id = me;
  select * into w from public.wallets where user_id = me;
  select * into ls from public.daily_login_state where user_id = me;
  lvl := public._reward_level(p.xp);
  return jsonb_build_object(
    'wallet', jsonb_build_object('balance', w.balance, 'total_earned', w.total_earned, 'total_spent', w.total_spent),
    'global', jsonb_build_object('level', lvl, 'xp', p.xp, 'level_xp', public._reward_level_xp(lvl),
                                 'next_level_xp', case when lvl >= 99 then null else public._reward_level_xp(lvl + 1) end,
                                 'streak_days', case when p.last_race_day >= today - 1 then p.streak_days else 0 end, 'best_streak', p.best_streak),
    'careers', (select coalesce(jsonb_agg(jsonb_build_object('game_id', g.game_id, 'xp', g.xp, 'games', g.games_played, 'wins', g.wins,
                  'cfg', public._cfg_next(g.game_id, g.xp)) order by g.xp desc), '[]'::jsonb)
                from public.game_player_progress g where g.user_id = me),
    'games', (select coalesce(jsonb_agg(c.game_id order by c.game_id), '[]'::jsonb) from public.game_reward_configs c where c.is_active and c.eligible),
    'worn', (select coalesce(jsonb_object_agg(e.slot, e.item_id), '{}'::jsonb) from public.game_equipped_items e where e.user_id = me and e.game_id = 'global'),
    'login_claimable', ls.last_day is distinct from today,
    -- what can really be taken: daily missions count only as far as today's limit
    'missions_ready', (select count(*) filter (where m.period <> 'daily')
                              + least(count(*) filter (where m.period = 'daily'), greatest(0, public._setting('daily_mission_claims') - public._daily_missions_claimed(me)))
                       from public.user_mission_progress x join public.missions m on m.id = x.mission_id
                       where x.user_id = me and x.completed_at is not null and x.claimed_at is null and x.period_key = public._mission_key(m.period) and m.is_active),
    'gifts_unseen', (select count(*) from public.user_gifts g where g.recipient_id = me and g.seen_at is null),
    'showcase', (select coalesce(jsonb_agg(s.item_id order by s.slot), '[]'::jsonb) from public.profile_showcase s where s.user_id = me));
end;
$function$;

create or replace function public.game_my_reward(sid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('xp', e.xp, 'coins', e.coins, 'detail', e.detail)
  from public.reward_events e
  where (e.session_id = sid or (e.session_id is null and e.game_id = 'okey' and e.detail->>'match' = sid::text)) and e.user_id = public._game_me() and e.source in ('game', 'racing')
  order by e.id limit 1;
$function$;
