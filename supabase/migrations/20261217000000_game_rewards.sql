-- Rewards for every server-judged game (trivia, word chain, memory, subway race; every game whose results `_game_finish` writes), not only
-- SocialHub Racing. Same rules as RULES.md J.10: the server books, a phone never sends an amount.
--
--  * A row of `game_results` (written once by `_game_finish`, after the game was judged) books ONE reward for that player and session
--    (`reward_events`, source 'game'; the existing unique index (source, session_id, user_id) makes it once). Racing keeps its own
--    trigger (its places come from verified replays): the new trigger skips game 'racing', so nothing is paid twice.
--  * Amounts are a pure function `_game_reward(place, players, won, first_today)`, mirrored in src/features/rewards/engine/rewards.ts
--    (`gameReward`) and compared through supabase/verification/game_rewards_table.json (SQL and TypeScript use the same table):
--      xp    = 25 + 15 * (players - place) + (won ? 40 : 0) + (first rewarded game today ? 25 : 0)
--      coins =  8 +  4 * (players - place) + (won ? 12 : 0)
--    `players` = people still in the game at the end; a player who left earns nothing (as in racing). Fewer than 2 players, or a game that
--    lasted under 15 seconds, pays nothing (no farming alone or by instant finishes). A draw for first place is not a win.
--  * Daily cap: 20 rewarded games per day (midnight Europe/Istanbul), counted on its own (source 'game'; racing keeps its 20): later games
--    count (games played, streak) but give 0 XP and 0 coins (`capped`).
--  * XP, coins, level, streak and the unlock shop are the same ones as racing's (`reward_profiles`); new counters `games` and `game_wins`
--    and two achievements (games_10, game_wins_5) are added to rewards_me(). The streak counts any rewarded-game day or race day.
--  * A failure inside the award can never undo a finished game: the trigger catches errors and only warns.
--  * game_my_reward(session) gives the caller their own reward of a game (for the results screen); null when none was booked.
--
-- Depends on 20260901000000_games_phase7.sql and 20261215000000_racing_rewards.sql. Idempotent: safe to run twice.
-- Rollback: supabase/rollback/20261217000000_game_rewards.down.sql (takes the XP and coins of game rewards back out).

alter table public.reward_events drop constraint if exists reward_events_source_check;
alter table public.reward_events add constraint reward_events_source_check check (source in ('racing', 'unlock', 'game'));

alter table public.reward_profiles add column if not exists games integer not null default 0 check (games >= 0);
alter table public.reward_profiles add column if not exists game_wins integer not null default 0 check (game_wins >= 0);
comment on table public.reward_profiles is 'XP, coins and race/game counters per user. Written only by the racing and game award triggers and rewards_unlock. No client access: rewards_me() reads.';

create or replace function public._reward_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'daily_cap' then 20 when 'level_cap' then 99 when 'game_daily_cap' then 20 end;
$$;

-- What one player earns for one game before the daily cap.
create or replace function public._game_reward(place integer, players integer, won boolean, first_today boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when players >= 2 and place between 1 and players then jsonb_build_object(
      'xp', 25 + 15 * (players - place) + case when won then 40 else 0 end + case when first_today then 25 else 0 end,
      'coins', 8 + 4 * (players - place) + case when won then 12 else 0 end)
    else jsonb_build_object('xp', 0, 'coins', 0)
  end;
$$;

-- The award: once per player and game, from the row `_game_finish` wrote.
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

drop trigger if exists game_results_award on public.game_results;
create trigger game_results_award after insert on public.game_results
  for each row when (new.game_id <> 'racing')
  execute function public._game_award();

-- My progress, now with the game counters (as in 20261215000000_racing_rewards.sql plus games, game_wins, game_daily_cap, games_today and
-- the achievements games_10 and game_wins_5 at the end of the list).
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

-- The caller's own reward of one finished game, or null when none was booked (left early, alone, too short, not finished). Racing is not
-- here: its result view already carries `reward` (_racing_view).
create or replace function public.game_my_reward(sid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('xp', e.xp, 'coins', e.coins, 'detail', e.detail)
  from public.reward_events e
  where e.session_id = sid and e.user_id = public._game_me() and e.source = 'game'
  order by e.id limit 1;
$$;

revoke execute on function
  public._reward_const(text), public._game_reward(integer, integer, boolean, boolean), public._game_award(),
  public.rewards_me(), public.game_my_reward(uuid)
from public, anon, authenticated;
grant execute on function public.rewards_me(), public.game_my_reward(uuid) to authenticated;
