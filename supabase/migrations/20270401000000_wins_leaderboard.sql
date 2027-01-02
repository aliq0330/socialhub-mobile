-- A ranking by wins for every game. Until now the page had four games; the others have no points of a match that could be added up, only who won.
-- The same rules as okey_leaderboard: matches with real people that count (player_matches.ranked), nobody blocked. No table is changed.
create or replace function public.game_wins_leaderboard(game text, period text default 'all', scope text default 'global', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz := case period when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
begin
  if game is null or period is null or scope is null or period not in ('all', 'week', 'month') or scope not in ('global', 'friends') then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', t.rk, 'user', public._game_profile(t.user_id), 'user_id', t.user_id,
                                                       'total_score', t.wins, 'wins', t.wins, 'games', t.games, 'is_me', t.user_id = me) order by t.rk, t.user_id), '[]'::jsonb)
    from (
      select p.user_id, count(*) filter (where p.outcome = 'win')::int as wins, count(*)::int as games,
             rank() over (order by count(*) filter (where p.outcome = 'win') desc, count(*) asc) as rk
        from public.player_matches p
       where p.game_id = game_wins_leaderboard.game and p.ranked and p.played_at >= since
         and (p.user_id = me or not public.is_blocked_between(me, p.user_id))
         and (game_wins_leaderboard.scope = 'global' or p.user_id = me or public.are_friends(me, p.user_id))
       group by p.user_id
      having count(*) filter (where p.outcome = 'win') > 0
       order by wins desc, games asc, p.user_id
       limit greatest(1, least(coalesce(lim, 50), 100))
    ) t);
end;
$$;
comment on function public.game_wins_leaderboard(text, text, text, integer) is 'Ranking of one game by wins in the period; fewer matches first when wins are equal.';
revoke execute on function public.game_wins_leaderboard(text, text, text, integer) from public, anon;
grant execute on function public.game_wins_leaderboard(text, text, text, integer) to authenticated;
