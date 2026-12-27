-- What two people played together (docs/GAMES-TOGETHER.md): every match both finished with how it ended between them, and their bond points.
--  * Nothing new is stored. The points are counted from game_results, which only the server writes and nobody can change, so matches from before
--    this migration count too, a client can add nothing, and points never go down.
--  * A match gives 10; 5 more when both won it on the same side; 5 more for the first match of a game they had not played together.
--    Only the first 10 matches of a day (Europe/Istanbul) count, and only when neither of them left early.
--  * Points are told to the two of them only, and only while they are friends. The names of the levels live in the app (games/engine/bond.ts).
-- Safe to run twice. Rollback: supabase/rollback/20270214000000_together.down.sql

-- How one match ended between me and somebody else.
create or replace function public._game_versus(my_outcome text, my_rank integer, their_outcome text, their_rank integer) returns text
language sql immutable set search_path = '' as $$
  select case
    when my_outcome = 'win' and their_outcome = 'win' then 'together'
    when my_outcome = 'win' then 'me'
    when their_outcome = 'win' then 'other'
    when my_rank < their_rank then 'me'
    when their_rank < my_rank then 'other'
    else 'draw' end;
$$;

-- Every match two people share, with the points it gave them and their sum up to it.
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

-- The numbers of two people: how many matches, who was ahead, game by game, and their bond (null when they are not friends).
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
      'points', case when public.are_friends(me, other) then coalesce(sum(m.points), 0) end,
      'games', coalesce((select jsonb_agg(jsonb_build_object('game_id', p.game_id, 'count', p.n, 'ahead_me', p.mine, 'ahead_other', p.theirs, 'together', p.both_won)
                                          order by p.n desc, p.last_at desc) from per p), '[]'::jsonb))
      from m);
end;
$$;

-- Those matches, newest first, a page at a time, in the shape of game_history.
create or replace function public.together_matches(other uuid, lim integer default 30, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me      uuid := public._game_me();
  friends boolean;
begin
  if other is null or other = me or public.is_blocked_between(me, other) then raise exception 'not_found' using errcode = 'P0001'; end if;
  friends := public.are_friends(me, other);
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'session_id', x.session_id, 'game_id', x.game_id, 'room_id', r.room_id, 'room_name', g.name,
      'score', r.score, 'rank', r.rank, 'outcome', r.outcome, 'duration_seconds', r.duration_seconds, 'played_at', x.played_at,
      'opponents', (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(o.user_id), 'score', o.score, 'rank', o.rank) order by o.rank), '[]'::jsonb)
                    from public.game_results o where o.session_id = x.session_id and o.user_id <> me),
      'versus', x.versus, 'their_score', b.score, 'their_rank', b.rank, 'points', case when friends then x.points end
    ) order by x.played_at desc, x.session_id), '[]'::jsonb)
    from (select * from public._bond_matches(me, other) y order by y.played_at desc, y.session_id
          limit greatest(1, least(coalesce(lim, 30), 60)) offset greatest(0, coalesce(off, 0))) x
    join public.game_results r on r.session_id = x.session_id and r.user_id = me
    join public.game_results b on b.session_id = x.session_id and b.user_id = other
    join public.game_rooms g on g.id = r.room_id);
end;
$$;

-- After a match: what it gave me with each friend who played it, and where that brought us.
create or replace function public.together_after(sid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.game_results r where r.session_id = sid and r.user_id = me) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(o.user_id), 'gained', b.points, 'points', b.total) order by b.points desc, b.total desc, o.user_id), '[]'::jsonb)
    from public.game_results o cross join lateral (select y.points, y.total from public._bond_matches(me, o.user_id) y where y.session_id = sid) b
    where o.session_id = sid and o.user_id <> me and public.are_friends(me, o.user_id) and not public.is_blocked_between(me, o.user_id));
end;
$$;

-- The info page of a chat counts who was ahead in the same way as the list: a match won on the same side is for nobody alone.
create or replace function public.conversation_overview(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  other uuid;
  res   jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  select jsonb_build_object(
      'messages', count(*) filter (where m.type <> 'system'),
      'media', count(*) filter (where m.type in ('image', 'video')),
      'files', count(*) filter (where m.type in ('file', 'audio')),
      'first_at', min(m.created_at) filter (where m.type <> 'system'))
    into res from public.messages m where m.conversation_id = cid and m.deleted_at is null;

  select c.user_id into other from public.conversation_members c join public.conversations v on v.id = c.conversation_id
   where c.conversation_id = cid and v.type = 'direct' and c.user_id <> me limit 1;
  -- Only what both of us were part of, and nothing once one of us blocked the other.
  if other is not null and not public.is_blocked_between(me, other) then
    res := res
      || jsonb_build_object('friends_since', (select f.responded_at from public.friendships f
           where f.user_low = least(me, other) and f.user_high = greatest(me, other) and f.status = 'accepted'))
      || (select jsonb_build_object('games', count(*), 'ahead_me', count(*) filter (where v.versus = 'me'), 'ahead_other', count(*) filter (where v.versus = 'other'))
            from (select public._game_versus(a.outcome, a.rank, b.outcome, b.rank) as versus
                    from public.game_results a join public.game_results b on b.session_id = a.session_id and b.user_id = other where a.user_id = me) v);
  end if;
  return res;
end;
$$;

revoke execute on function public._game_versus(text, integer, text, integer), public._bond_matches(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.together_summary(uuid), public.together_matches(uuid, integer, integer), public.together_after(uuid) from public, anon;
grant execute on function public.together_summary(uuid), public.together_matches(uuid, integer, integer), public.together_after(uuid) to authenticated;
