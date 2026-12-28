-- Bond points given by the owner, on top of those counted from matches (docs/GAMES-TOGETHER.md). One row a pair; only SQL run by the
-- project's owner writes it: no client can read or change it. The points of each match stay as they were.
-- Safe to run twice. Rollback: supabase/rollback/20270226000000_bond_grants.down.sql

create table if not exists public.bond_grants (
  user_low   uuid not null references public.profiles (id) on delete cascade,
  user_high  uuid not null references public.profiles (id) on delete cascade,
  points     integer not null check (points > 0),
  created_at timestamptz not null default now(),
  primary key (user_low, user_high),
  check (user_low < user_high)
);
alter table public.bond_grants enable row level security;
revoke all on public.bond_grants from public, anon, authenticated;

create or replace function public._bond_granted(x uuid, y uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.points from public.bond_grants g where g.user_low = least(x, y) and g.user_high = greatest(x, y)), 0);
$$;
revoke execute on function public._bond_granted(uuid, uuid) from public, anon, authenticated;

create or replace function public.together_summary(other uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if other is null or other = me or public.is_blocked_between(me, other) or not exists (select 1 from public.profiles p where p.id = other) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return (
    with m as materialized (select * from public._bond_matches(me, other)),
    per as (select g.game_id, count(*) as n, count(*) filter (where g.versus = 'me') as mine, count(*) filter (where g.versus = 'other') as theirs,
                   count(*) filter (where g.versus = 'together') as both_won, max(g.played_at) as last_at from m g group by g.game_id)
    select jsonb_build_object(
      'user', public._game_profile(other),
      'count', count(*),
      'ahead_me', count(*) filter (where m.versus = 'me'),
      'ahead_other', count(*) filter (where m.versus = 'other'),
      'together', count(*) filter (where m.versus = 'together'),
      'draws', count(*) filter (where m.versus = 'draw'),
      'points', case when public.are_friends(me, other) then coalesce(sum(m.points), 0) + public._bond_granted(me, other) end,
      'games', coalesce((select jsonb_agg(jsonb_build_object('game_id', p.game_id, 'count', p.n, 'ahead_me', p.mine, 'ahead_other', p.theirs, 'together', p.both_won)
                                          order by p.n desc, p.last_at desc) from per p), '[]'::jsonb))
      from m);
end;
$$;

create or replace function public.together_after(sid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_results r where r.session_id = sid and r.user_id = me) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(o.user_id), 'gained', b.points, 'points', b.total + public._bond_granted(me, o.user_id)) order by b.points desc, b.total desc, o.user_id), '[]'::jsonb)
    from public.game_results o cross join lateral (select y.points, y.total from public._bond_matches(me, o.user_id) y where y.session_id = sid) b
    where o.session_id = sid and o.user_id <> me and public.are_friends(me, o.user_id) and not public.is_blocked_between(me, o.user_id));
end;
$$;

create or replace function public._bond_total(x uuid, y uuid) returns integer
language sql stable security definer set search_path = '' as $$ select coalesce(sum(m.points), 0)::integer + public._bond_granted(x, y) from public._bond_matches(x, y) m; $$;
