-- Rollback of 20261217000000_game_rewards.sql: drops the game award trigger and functions, takes the XP and coins that game rewards
-- gave back out of reward_profiles (never below 0), deletes the 'game' reward events, drops the games/game_wins counters and puts back
-- _reward_const and rewards_me of 20261215000000_racing_rewards.sql (copied unchanged). Racing rewards, unlocks and everything else stay.
-- A coin already spent on a paint is not refunded, so a balance can end at 0. Run it BEFORE the racing rewards rollback. Idempotent.

drop trigger if exists game_results_award on public.game_results;
drop function if exists public._game_award();
drop function if exists public._game_reward(integer, integer, boolean, boolean);
drop function if exists public.game_my_reward(uuid);

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'reward_events') then
    update public.reward_profiles p set
      xp = greatest(0, p.xp - g.xp), coins = greatest(0, p.coins - g.coins), updated_at = now()
    from (select user_id, sum(xp) as xp, sum(coins) as coins from public.reward_events where source = 'game' group by user_id) g
    where g.user_id = p.user_id;
    delete from public.reward_events where source = 'game';
  end if;
end $$;

alter table public.reward_events drop constraint if exists reward_events_source_check;
alter table public.reward_events add constraint reward_events_source_check check (source in ('racing', 'unlock'));
alter table public.reward_profiles drop column if exists games;
alter table public.reward_profiles drop column if exists game_wins;

create or replace function public._reward_const(k text) returns integer
language sql immutable set search_path = '' as $$
  select case k when 'daily_cap' then 20 when 'level_cap' then 99 end;
$$;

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

revoke execute on function public._reward_const(text), public.rewards_me() from public, anon, authenticated;
grant execute on function public.rewards_me() to authenticated;
