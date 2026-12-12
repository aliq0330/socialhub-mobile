-- SocialHub Racing, phase 6: rewards (XP, levels, coins, a daily streak, achievements and unlockable paints), computed in SQL
-- from the server's own race results. docs/RACING-GAME.md §11, docs/HANDOFF-RACING.md (phase 6).
--
-- Design:
--  * Nothing a phone sends earns anything. When a racing session completes (game_sessions.status in_progress -> completed, which
--    only the server does: after the racing-verify Edge Function replayed every finisher's tape, after the time cap, or after the
--    others gave up / left), the trigger game_sessions_racing_award reads the session's server state (status and place of every
--    driver, written by _racing_close) and books one reward per driver into reward_events, once (unique per session and driver).
--  * The amounts are a pure function (_racing_reward, mirrored in src/features/rewards/engine/rewards.ts; both are checked against
--    the same table, supabase/verification/racing_rewards_table.json):
--      finished: XP 40 + 10 per lap + 20 per driver behind + 50 for the win (+25 for the first finished race of the day);
--                coins 10 + 5 per driver behind + 15 for the win.
--      gave up / out at the time cap: 10 XP, no coins. Left the room: nothing. A race needs at least 2 drivers.
--    After 20 rewarded races in one day (midnight Europe/Istanbul) the next races of that day still count as races but give
--    0 XP / 0 coins (`capped`): two accounts racing each other cannot farm without limit.
--  * Level from total XP: reaching level L needs 50 * L * (L - 1) XP (100, 300, 600, 1000, ...; at most level 99).
--  * Daily streak: days in a row (Europe/Istanbul) with at least one race; the best streak is kept for an achievement.
--  * Achievements are computed from the counters (no table): first race, first win, 10 podiums, 25 races, 10 wins,
--    a 7-day streak, level 10.
--  * Unlockable content: six extra paints for the racing cars (paint index 8..13 of src/features/games/racing/engine/vehicles.ts).
--    rewards_unlock(item) checks the level, takes the coins and stores the unlock under a row lock; racing_set_car now refuses
--    a locked paint (`item_locked`). Paints 0..7 stay free for everybody (nothing existing is taken away).
--  * Clients cannot read or write the reward tables. rewards_me() returns the caller's own progress; the race view returns the
--    caller's own reward of that race (`reward`).
-- Bodies copied from 20261214000000_racing_lobby.sql are unchanged except where the comments say: _racing_car_ok (paint range),
-- racing_set_car (locked paints), _racing_view (`reward`).
-- Depends on 20261214000000_racing_lobby.sql. Idempotent: safe to run twice. Rollback: supabase/rollback/20261215000000_racing_rewards.down.sql.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('reward_unlock', 20, 60, 'reward unlocks (spending coins) per user per minute')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Tables (no client access: functions below read and write them)
-- ---------------------------------------------------------------------------

create table if not exists public.reward_profiles (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  xp             integer not null default 0 check (xp >= 0),
  coins          integer not null default 0 check (coins >= 0),
  races          integer not null default 0 check (races >= 0),
  wins           integer not null default 0 check (wins >= 0),
  podiums        integer not null default 0 check (podiums >= 0),
  streak_days    integer not null default 0 check (streak_days >= 0),
  best_streak    integer not null default 0 check (best_streak >= 0),
  last_race_day  date,
  updated_at     timestamptz not null default now()
);
comment on table public.reward_profiles is 'XP, coins and race counters per user. Written only by the racing award trigger and rewards_unlock. No client access: rewards_me() reads.';

create table if not exists public.reward_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  source      text not null check (source in ('racing', 'unlock')),
  session_id  uuid references public.game_sessions (id) on delete set null,
  xp          integer not null check (xp between 0 and 100000),
  coins       integer not null check (coins between -100000 and 100000),
  day         date not null default ((now() at time zone 'Europe/Istanbul')::date),
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
comment on table public.reward_events is 'Every reward booked (race results) and every coin spent (unlocks). Immutable; no client access.';
create unique index if not exists reward_events_once_idx on public.reward_events (source, session_id, user_id) where session_id is not null;
create index if not exists reward_events_user_day_idx on public.reward_events (user_id, source, day);
create index if not exists reward_events_user_idx on public.reward_events (user_id, created_at desc);

create table if not exists public.reward_items (
  id             text primary key check (id ~ '^[a-z][a-z0-9_]{2,40}$'),
  kind           text not null check (kind in ('racing_paint')),
  ref            integer not null,
  level_required integer not null default 1 check (level_required between 1 and 99),
  cost_coins     integer not null default 0 check (cost_coins between 0 and 100000),
  sort_order     integer not null default 0
);
comment on table public.reward_items is 'Unlockable content (mirrored in src/features/rewards/engine/rewards.ts REWARD_ITEMS; a test compares them).';

create table if not exists public.reward_unlocks (
  user_id     uuid not null references auth.users (id) on delete cascade,
  item_id     text not null references public.reward_items (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
comment on table public.reward_unlocks is 'What each user unlocked. Written only by rewards_unlock; no client access.';

alter table public.reward_profiles enable row level security;
alter table public.reward_events enable row level security;
alter table public.reward_items enable row level security;
alter table public.reward_unlocks enable row level security;
revoke all on public.reward_profiles, public.reward_events, public.reward_items, public.reward_unlocks from anon, authenticated;

-- The six reward paints (vehicles.ts PAINTS[8..13]): gold, chrome, neon pink, neon cyan, lime, copper.
insert into public.reward_items (id, kind, ref, level_required, cost_coins, sort_order) values
  ('racing_paint_neon_pink', 'racing_paint', 10, 1, 60, 1),
  ('racing_paint_neon_cyan', 'racing_paint', 11, 1, 60, 2),
  ('racing_paint_chrome', 'racing_paint', 9, 2, 100, 3),
  ('racing_paint_gold', 'racing_paint', 8, 3, 150, 4),
  ('racing_paint_lime', 'racing_paint', 12, 4, 200, 5),
  ('racing_paint_copper', 'racing_paint', 13, 5, 300, 6)
on conflict (id) do update set kind = excluded.kind, ref = excluded.ref, level_required = excluded.level_required,
  cost_coins = excluded.cost_coins, sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- Pure rules (mirrored in src/features/rewards/engine/rewards.ts)
-- ---------------------------------------------------------------------------

create or replace function public._reward_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'daily_cap' then 20 when 'level_cap' then 99 end;
$$;

-- XP needed to reach a level: 50 * L * (L - 1).
create or replace function public._reward_level_xp(lvl integer) returns integer
language sql immutable set search_path = '' as $$
  select 50 * greatest(1, least(lvl, 99)) * (greatest(1, least(lvl, 99)) - 1);
$$;

-- The level of a total XP (1..99).
create or replace function public._reward_level(xp integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare l int;
begin
  if xp is null or xp < 100 then return 1; end if;
  l := greatest(1, floor((1 + sqrt(1 + xp / 12.5)) / 2)::int);
  while l > 1 and 50 * l * (l - 1) > xp loop l := l - 1; end loop;
  while l < 99 and 50 * (l + 1) * l <= xp loop l := l + 1; end loop;
  return least(l, 99);
end;
$$;

-- What one driver earns for one race (before the daily cap).
create or replace function public._racing_reward(st text, place integer, drivers integer, laps integer, first_today boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when st = 'finished' and place between 1 and drivers and drivers >= 2 then jsonb_build_object(
      'xp', 40 + 10 * laps + 20 * (drivers - place) + case when place = 1 then 50 else 0 end + case when first_today then 25 else 0 end,
      'coins', 10 + 5 * (drivers - place) + case when place = 1 then 15 else 0 end)
    when st = 'dnf' and drivers >= 2 then jsonb_build_object('xp', 10, 'coins', 0)
    else jsonb_build_object('xp', 0, 'coins', 0)
  end;
$$;

-- ---------------------------------------------------------------------------
-- The award: once per completed racing session, from the server's state
-- ---------------------------------------------------------------------------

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

drop trigger if exists game_sessions_racing_award on public.game_sessions;
create trigger game_sessions_racing_award after update of status on public.game_sessions
  for each row when (new.game_id = 'racing' and new.status = 'completed' and old.status = 'in_progress')
  execute function public._racing_award();

-- ---------------------------------------------------------------------------
-- Client functions
-- ---------------------------------------------------------------------------

-- My progress: level, XP, coins, counters, streak, achievements, the unlockable items (owned or not) and my last rewards.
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
    p.xp := 0; p.coins := 0; p.races := 0; p.wins := 0; p.podiums := 0; p.streak_days := 0; p.best_streak := 0;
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
    'achievements', jsonb_build_array(
      jsonb_build_object('id', 'first_race', 'progress', least(p.races, 1), 'goal', 1),
      jsonb_build_object('id', 'first_win', 'progress', least(p.wins, 1), 'goal', 1),
      jsonb_build_object('id', 'podiums_10', 'progress', least(p.podiums, 10), 'goal', 10),
      jsonb_build_object('id', 'races_25', 'progress', least(p.races, 25), 'goal', 25),
      jsonb_build_object('id', 'wins_10', 'progress', least(p.wins, 10), 'goal', 10),
      jsonb_build_object('id', 'streak_7', 'progress', least(p.best_streak, 7), 'goal', 7),
      jsonb_build_object('id', 'level_10', 'progress', least(lvl, 10), 'goal', 10)),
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

-- Unlocks one item: enough level and coins, not owned yet. The coins are taken under a row lock (two taps cannot spend twice).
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

-- ---------------------------------------------------------------------------
-- Racing: the reward paints in the lobby, and my reward in the race view
-- ---------------------------------------------------------------------------

-- As in 20261214000000_racing_lobby.sql, with the paint range 0..13 (PAINTS has 14 entries; 8..13 must be unlocked).
create or replace function public._racing_car_ok(vehicle text, paint integer) returns boolean
language sql immutable set search_path = '' as $$
  select vehicle in ('aurora_gt', 'vortex_r', 'nomad_x', 'falcon_s', 'pulse_e') and paint between 0 and 13;
$$;

-- Does this user own the reward item of a paint? Paints without an item (0..7) are free.
create or replace function public._racing_paint_owned(uid uuid, paint integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.reward_items i where i.kind = 'racing_paint' and i.ref = paint)
      or exists (select 1 from public.reward_items i join public.reward_unlocks x on x.item_id = i.id
                 where i.kind = 'racing_paint' and i.ref = paint and x.user_id = uid);
$$;

-- As in 20261214000000_racing_lobby.sql, plus: a reward paint the driver has not unlocked is refused (`item_locked`).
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

-- As in 20261214000000_racing_lobby.sql, plus `reward`: the viewer's own reward of this race (null until the race completed).
create or replace function public._racing_view(s public.game_sessions, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'start_at', s.state->'start_at',
    'cut_ms', (s.state->>'cut_ms')::int,
    'limit_ms', public._racing_const('limit_ms'),
    'settings', s.state->'settings',
    'runs', (select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', u.p, 'slot', u.n - 1, 'status', s.state->'runs'->u.p::text->>'status',
               'time_ms', (s.state->'runs'->u.p::text->>'time_ms')::int,
               'best_lap_ms', (s.state->'runs'->u.p::text->>'best_lap_ms')::int,
               'drift_score', (s.state->'runs'->u.p::text->>'drift_score')::int,
               'vehicle_id', s.state->'runs'->u.p::text->>'vehicle_id',
               'crossed_ms', (s.state->'runs'->u.p::text->>'crossed_ms')::int,
               'place', (s.state->'runs'->u.p::text->>'place')::int) order by u.n), '[]'::jsonb)
             from unnest(s.players) with ordinality u(p, n)),
    'scores', s.state->'scores',
    'cars', (select coalesce(jsonb_object_agg(c.user_id::text, jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)), '{}'::jsonb)
             from public.racing_lobby_cars c where c.room_id = s.room_id and c.user_id = any (s.players)),
    'reward', (select jsonb_build_object('xp', e.xp, 'coins', e.coins, 'detail', e.detail)
               from public.reward_events e where e.source = 'racing' and e.session_id = s.id and e.user_id = viewer)
  );
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public._reward_const(text), public._reward_level_xp(integer), public._reward_level(integer),
  public._racing_reward(text, integer, integer, integer, boolean), public._racing_award(),
  public._racing_car_ok(text, integer), public._racing_paint_owned(uuid, integer), public._racing_view(public.game_sessions, uuid),
  public.rewards_me(), public.rewards_unlock(text), public.racing_set_car(uuid, text, integer)
from public, anon, authenticated;

grant execute on function public.rewards_me(), public.rewards_unlock(text), public.racing_set_car(uuid, text, integer) to authenticated;
