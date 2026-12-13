-- Rollback of 20261218000000_economy_phase8.sql (phase 8: progression, game economy, rewards ecosystem).
-- Order: triggers off -> phase-6/7 numbers rebuilt from the new tables (coins, counters, paint ownership) -> old function bodies back ->
-- phase-8 functions and tables dropped. The legacy tables (reward_profiles, reward_events, reward_items, reward_unlocks) are kept and
-- stay usable by the phase-6/7 code. What is NOT restored: items, missions, achievements, gifts, seasons, ledgers (they existed only in
-- phase 8 and are dropped with their tables); coin balances and global XP ARE kept (coins are copied back into reward_profiles.coins).
-- Run the verification script first on a copy: supabase/verification/local_economy.py exercises this file and a re-apply.

begin;

drop trigger if exists world_event_participants_mission on public.world_event_participants;
drop trigger if exists games_economy_scope on public.games;

-- 1. The phase-6/7 columns come back to life from the phase-8 numbers.
update public.reward_profiles r set coins = w.balance from public.wallets w where w.user_id = r.user_id;
update public.reward_profiles r set
  races   = coalesce((select g.games_played from public.game_player_progress g where g.user_id = r.user_id and g.game_id = 'racing'), 0),
  wins    = coalesce((select g.wins from public.game_player_progress g where g.user_id = r.user_id and g.game_id = 'racing'), 0),
  podiums = coalesce((select g.podiums from public.game_player_progress g where g.user_id = r.user_id and g.game_id = 'racing'), 0),
  games     = coalesce((select sum(g.games_played) from public.game_player_progress g where g.user_id = r.user_id and g.game_id <> 'racing'), 0),
  game_wins = coalesce((select sum(g.wins) from public.game_player_progress g where g.user_id = r.user_id and g.game_id <> 'racing'), 0);
-- Paints owned through phase 8 (bought, earned by level, gifted) are phase-6 unlocks again.
insert into public.reward_unlocks (user_id, item_id)
select o.user_id, o.item_id from public.game_item_ownership o
where o.item_id in (select ri.id from public.reward_items ri)
on conflict do nothing;

-- 2. The phase-6/7 function bodies (verbatim from 20261215000000_racing_rewards.sql / 20261217000000_game_rewards.sql).

-- _racing_paint_owned
create or replace function public._racing_paint_owned(uid uuid, paint integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.reward_items i where i.kind = 'racing_paint' and i.ref = paint)
      or exists (select 1 from public.reward_items i join public.reward_unlocks x on x.item_id = i.id
                 where i.kind = 'racing_paint' and i.ref = paint and x.user_id = uid);
$$;

-- racing_set_car
create or replace function public.racing_set_car(room uuid, vehicle text, paint integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  perform public._check_rate('racing_car');
  if vehicle is null or paint is null or not public._racing_car_ok(vehicle, paint) then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  if not public._racing_paint_owned(me, paint) then raise exception 'item_locked' using errcode = 'P0001'; end if;
  -- FOR SHARE: a start (game_start / _game_autostart lock the room FOR UPDATE) waits for this, or this sees the room started.
  select * into r from public.game_rooms where id = room for share;
  if not found or r.game_id <> 'racing' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if r.status <> 'waiting' then raise exception 'already_started' using errcode = 'P0001'; end if;
  insert into public.racing_lobby_cars (room_id, user_id, vehicle_id, paint) values (room, me, vehicle, paint)
  on conflict (room_id, user_id) do update set vehicle_id = excluded.vehicle_id, paint = excluded.paint, updated_at = now()
  where (racing_lobby_cars.vehicle_id, racing_lobby_cars.paint) is distinct from (excluded.vehicle_id, excluded.paint);
  if found then perform public._game_emit(room, 'lobby'); end if;
end;
$$;

-- rewards_unlock
create or replace function public.rewards_unlock(item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  it public.reward_items;
  p  public.reward_profiles;
begin
  perform public._check_rate('reward_unlock');
  select * into it from public.reward_items where id = item;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.reward_profiles (user_id) values (me) on conflict (user_id) do nothing;
  select * into p from public.reward_profiles where user_id = me for update;
  if exists (select 1 from public.reward_unlocks x where x.user_id = me and x.item_id = it.id) then
    raise exception 'already_owned' using errcode = 'P0001';
  end if;
  if public._reward_level(p.xp) < it.level_required then raise exception 'level_too_low' using errcode = 'P0001'; end if;
  if p.coins < it.cost_coins then raise exception 'not_enough_coins' using errcode = 'P0001'; end if;
  update public.reward_profiles set coins = p.coins - it.cost_coins, updated_at = now() where user_id = me;
  insert into public.reward_unlocks (user_id, item_id) values (me, it.id);
  insert into public.reward_events (user_id, source, xp, coins, detail)
  values (me, 'unlock', 0, -it.cost_coins, jsonb_build_object('item', it.id));
  return jsonb_build_object('ok', true, 'item', it.id, 'coins', p.coins - it.cost_coins);
end;
$$;

-- rewards_me
create or replace function public.rewards_me() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  p     public.reward_profiles;
  today date := (now() at time zone 'Europe/Istanbul')::date;
  lvl   int;
  cur   int;
begin
  select * into p from public.reward_profiles where user_id = me;
  if not found then
    p.xp := 0; p.coins := 0; p.races := 0; p.wins := 0; p.podiums := 0; p.streak_days := 0; p.best_streak := 0; p.games := 0; p.game_wins := 0;
  end if;
  lvl := public._reward_level(p.xp);
  cur := case when p.last_race_day >= today - 1 then p.streak_days else 0 end;
  return jsonb_build_object(
    'level', lvl,
    'xp', p.xp,
    'level_xp', public._reward_level_xp(lvl),
    'next_level_xp', case when lvl >= 99 then null else public._reward_level_xp(lvl + 1) end,
    'coins', p.coins,
    'races', p.races,
    'wins', p.wins,
    'podiums', p.podiums,
    'streak_days', cur,
    'best_streak', p.best_streak,
    'daily_cap', public._reward_const('daily_cap'),
    'races_today', (select count(*) from public.reward_events e where e.user_id = me and e.source = 'racing' and e.day = today),
    'games', p.games,
    'game_wins', p.game_wins,
    'game_daily_cap', public._reward_const('game_daily_cap'),
    'games_today', (select count(*) from public.reward_events e where e.user_id = me and e.source = 'game' and e.day = today),
    'achievements', jsonb_build_array(
      jsonb_build_object('id', 'first_race', 'progress', least(p.races, 1), 'goal', 1),
      jsonb_build_object('id', 'first_win', 'progress', least(p.wins, 1), 'goal', 1),
      jsonb_build_object('id', 'podiums_10', 'progress', least(p.podiums, 10), 'goal', 10),
      jsonb_build_object('id', 'races_25', 'progress', least(p.races, 25), 'goal', 25),
      jsonb_build_object('id', 'wins_10', 'progress', least(p.wins, 10), 'goal', 10),
      jsonb_build_object('id', 'streak_7', 'progress', least(p.best_streak, 7), 'goal', 7),
      jsonb_build_object('id', 'level_10', 'progress', least(lvl, 10), 'goal', 10),
      jsonb_build_object('id', 'games_10', 'progress', least(p.games, 10), 'goal', 10),
      jsonb_build_object('id', 'game_wins_5', 'progress', least(p.game_wins, 5), 'goal', 5)),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', i.id, 'kind', i.kind, 'ref', i.ref, 'level_required', i.level_required, 'cost_coins', i.cost_coins,
                'owned', exists (select 1 from public.reward_unlocks x where x.user_id = me and x.item_id = i.id))
                order by i.sort_order, i.id), '[]'::jsonb) from public.reward_items i),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('source', e.source, 'xp', e.xp, 'coins', e.coins, 'detail', e.detail,
                 'created_at', e.created_at) order by e.created_at desc, e.id desc), '[]'::jsonb)
               from (select * from public.reward_events y where y.user_id = me order by y.created_at desc, y.id desc limit 5) e)
  );
end;
$$;

-- game_my_reward
create or replace function public.game_my_reward(sid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('xp', e.xp, 'coins', e.coins, 'detail', e.detail)
  from public.reward_events e
  where e.session_id = sid and e.user_id = public._game_me() and e.source = 'game'
  order by e.id limit 1;
$$;

-- _racing_award
create or replace function public._racing_award() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n         int := cardinality(new.players);
  laps      int := coalesce((new.state->'settings'->>'laps')::int, 1);
  today     date := (now() at time zone 'Europe/Istanbul')::date;
  u         uuid;
  r         jsonb;
  st        text;
  place     int;
  booked    int;
  first     boolean;
  capped    boolean;
  rw        jsonb;
  gx        int;
  gc        int;
  p         public.reward_profiles;
  streak    int;
begin
  if n < 2 then return null; end if;
  foreach u in array new.players loop
    r := new.state->'runs'->u::text;
    st := r->>'status';
    place := (r->>'place')::int;
    continue when st is null or st not in ('finished', 'dnf');
    continue when st = 'finished' and place is null;
    continue when exists (select 1 from public.reward_events e where e.source = 'racing' and e.session_id = new.id and e.user_id = u);
    insert into public.reward_profiles (user_id) values (u) on conflict (user_id) do nothing;
    select * into p from public.reward_profiles where user_id = u for update;
    select count(*) into booked from public.reward_events e where e.user_id = u and e.source = 'racing' and e.day = today;
    capped := booked >= public._reward_const('daily_cap');
    first := st = 'finished' and not capped and not exists (
      select 1 from public.reward_events e where e.user_id = u and e.source = 'racing' and e.day = today and e.detail->>'status' = 'finished');
    rw := public._racing_reward(st, place, n, laps, first);
    gx := case when capped then 0 else (rw->>'xp')::int end;
    gc := case when capped then 0 else (rw->>'coins')::int end;
    streak := case when p.last_race_day = today then greatest(p.streak_days, 1)
                   when p.last_race_day = today - 1 then p.streak_days + 1
                   else 1 end;
    update public.reward_profiles set
      xp = p.xp + gx, coins = p.coins + gc, races = p.races + 1,
      wins = p.wins + case when st = 'finished' and place = 1 then 1 else 0 end,
      podiums = p.podiums + case when st = 'finished' and place <= 3 then 1 else 0 end,
      streak_days = streak, best_streak = greatest(p.best_streak, streak), last_race_day = today, updated_at = now()
    where user_id = u;
    insert into public.reward_events (user_id, source, session_id, xp, coins, day, detail)
    values (u, 'racing', new.id, gx, gc, today, jsonb_build_object(
      'status', st, 'place', place, 'drivers', n, 'laps', laps,
      'track', new.state->'settings'->>'track', 'mode', new.state->'settings'->>'mode',
      'first_today', first, 'capped', capped, 'streak', streak,
      'level_before', public._reward_level(p.xp), 'level_after', public._reward_level(p.xp + gx)));
  end loop;
  return null;
end;
$$;

-- _game_award
create or replace function public._game_award() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  today  date := (now() at time zone 'Europe/Istanbul')::date;
  n      int;
  booked int;
  first  boolean;
  capped boolean;
  won    boolean;
  rw     jsonb;
  gx     int;
  gc     int;
  p      public.reward_profiles;
  streak int;
begin
  begin
    if coalesce((new.metadata->>'left')::boolean, false) or new.duration_seconds < 15 then return null; end if;
    -- All rows of this game are written by one statement, so every player's row is visible here.
    select count(*) into n from public.game_results r
      where r.session_id = new.session_id and not coalesce((r.metadata->>'left')::boolean, false);
    if n < 2 or new.rank > n then return null; end if;
    if exists (select 1 from public.reward_events e where e.source = 'game' and e.session_id = new.session_id and e.user_id = new.user_id) then
      return null;
    end if;
    insert into public.reward_profiles (user_id) values (new.user_id) on conflict (user_id) do nothing;
    select * into p from public.reward_profiles where user_id = new.user_id for update;
    select count(*) into booked from public.reward_events e where e.user_id = new.user_id and e.source = 'game' and e.day = today;
    capped := booked >= public._reward_const('game_daily_cap');
    first := not capped and booked = 0;
    won := new.outcome = 'win';
    rw := public._game_reward(new.rank, n, won, first);
    gx := case when capped then 0 else (rw->>'xp')::int end;
    gc := case when capped then 0 else (rw->>'coins')::int end;
    streak := case when p.last_race_day = today then greatest(p.streak_days, 1)
                   when p.last_race_day = today - 1 then p.streak_days + 1
                   else 1 end;
    update public.reward_profiles set
      xp = p.xp + gx, coins = p.coins + gc, games = p.games + 1, game_wins = p.game_wins + case when won then 1 else 0 end,
      streak_days = streak, best_streak = greatest(p.best_streak, streak), last_race_day = today, updated_at = now()
    where user_id = new.user_id;
    insert into public.reward_events (user_id, source, session_id, xp, coins, day, detail)
    values (new.user_id, 'game', new.session_id, gx, gc, today, jsonb_build_object(
      'game_id', new.game_id, 'status', 'finished', 'place', new.rank, 'drivers', n, 'won', won,
      'first_today', first, 'capped', capped, 'streak', streak,
      'level_before', public._reward_level(p.xp), 'level_after', public._reward_level(p.xp + gx)));
  exception when others then
    raise warning 'game award failed for session %: %', new.session_id, sqlerrm;
  end;
  return null;
end;
$$;


-- 3. Phase-8 functions (every overload), then tables.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = any (array['_ach_value', '_achievement_check', '_cfg_next', '_economy_after_reward', '_economy_check_unlocks', '_economy_day', '_economy_ensure_user', '_economy_scope_sync', '_economy_week', '_event_join_mission', '_has_achievement', '_item_grant', '_item_json', '_level_of', '_level_xp', '_login_streak_for', '_mission_event', '_mission_key', '_period_add', '_racing_vehicle_owned', '_reward_book_session', '_reward_calc', '_rule_state', '_scope_level', '_season_close', '_seasons_roll', '_setting', '_wallet_apply', '_wallet_lock', '_xp_apply', '_xp_pair', 'achievement_list', 'daily_login_claim', 'daily_login_status', 'economy_admin_adjust', 'economy_event_grant', 'economy_items', 'economy_me', 'economy_public_profile', 'game_career', 'game_reward_config_publish', 'gift_catalog_list', 'gift_history', 'gift_mark_seen', 'gift_send', 'inventory_equip', 'inventory_unequip', 'leaderboard_get', 'mission_claim', 'mission_list', 'season_close', 'season_info', 'showcase_set', 'store_purchase', 'wallet_history']::text[]) loop
    execute 'drop function if exists ' || r.sig || ' cascade';
  end loop;
end $$;


drop index if exists public.reward_events_game_day_idx;
drop index if exists public.reward_profiles_xp_idx;
drop index if exists public.wallets_earned_play_idx;

alter table public.reward_events drop column if exists game_id, drop column if exists config_version, drop column if exists global_xp;

drop table if exists public.profile_showcase,
  public.user_gifts,
  public.gift_catalog,
  public.season_results,
  public.season_rewards,
  public.season_progress,
  public.seasons,
  public.weekly_progress,
  public.daily_login_claims,
  public.daily_login_state,
  public.daily_login_rewards,
  public.user_achievements,
  public.achievements,
  public.user_mission_progress,
  public.missions,
  public.store_purchases,
  public.game_store_products,
  public.game_item_usage,
  public.game_equipped_items,
  public.game_item_ownership,
  public.game_unlock_rules,
  public.game_items,
  public.game_item_categories,
  public.economy_flags,
  public.xp_transactions,
  public.wallet_transactions,
  public.wallets,
  public.game_player_progress,
  public.reward_multipliers,
  public.game_reward_configs,
  public.economy_settings,
  public.economy_scopes cascade;

delete from public.chat_limits where action in ('economy_claim', 'store_purchase', 'inventory_equip', 'gift_send', 'economy_read');

delete from public.notification_events where type = 'gift_received';

commit;
