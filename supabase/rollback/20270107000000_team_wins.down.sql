-- Rollback of 20270107000000_team_wins.sql: the function of 20260901000000_games_phase7.sql again.
create or replace function public._game_finish(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s      public.game_sessions;
  active uuid[];
  res    jsonb;
begin
  update public.game_sessions set status = 'completed', phase = 'done', deadline = null, completed_at = now()
    where id = sid and status = 'in_progress' returning * into s;
  if not found then return; end if;
  active := public._game_active(s.id);
  with t as (
    select p as uid, coalesce((s.state->'scores'->>p::text)::int, 0) as sc, (p = any (active)) as present
    from unnest(s.players) p
  ), r as (
    select t.*, rank() over (order by present desc, sc desc) as rk,
           count(*) filter (where present) over (partition by present, sc) as same
    from t
  )
  insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata)
  select s.id, r.uid, s.game_id, s.room_id, r.sc, r.rk,
         case when not r.present then 'loss'
              when r.rk = 1 and r.same = 1 then 'win'
              when r.rk = 1 then 'draw'
              else 'loss' end,
         greatest(0, extract(epoch from (now() - s.started_at))::int),
         jsonb_build_object('left', not r.present, 'players', cardinality(s.players))
  from r
  on conflict (session_id, user_id) do nothing;
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome) order by x.rank), '[]'::jsonb)
    into res from public.game_results x where x.session_id = s.id;
  update public.game_sessions set version = version + 1 where id = s.id returning * into s;
  insert into public.game_events (session_id, seq, type, payload) values (s.id, s.version, 'GAME_COMPLETED', jsonb_build_object('results', res));
  update public.game_rooms set status = 'completed', updated_at = now(), last_activity_at = now() where id = s.room_id and status = 'in_progress';
  perform public._game_emit(s.room_id, 'completed');
end;
$$;
