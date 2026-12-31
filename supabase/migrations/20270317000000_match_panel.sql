-- Staff panel, Eşleşme (docs/GAME-HALLS.md): how quick match does in every game, and the numbers of the halls, changed without an update of the app.
-- Moderators look, only admins change; every change is in the audit log. Sums only: no name leaves this file.

/* The numbers a game begins with, and goes back to. */
create or replace function public._hall_standard(gid text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('wait_s', case when gid = 'starship' then 180 else 120 end, 'extra_s', 60, 'extras', 2, 'vote_s', 15, 'open_at', 2, 'alone_s', 120);
$$;

create or replace function public._hall_numbers(gid text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('wait_s', c.wait_s, 'extra_s', c.extra_s, 'extras', c.extras, 'vote_s', c.vote_s, 'open_at', c.open_at, 'alone_s', c.alone_s) from public.game_hall_conf c where c.game_id = gid;
$$;

create or replace function public.admin_match(days int default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  since timestamptz;
  res   jsonb;
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_match', 'moderator'); end if;
  if days is null or days not in (1, 7, 30) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- today = since midnight in Türkiye; otherwise that many days with today
  since := (date_trunc('day', now() at time zone 'Europe/Istanbul') - make_interval(days => days - 1)) at time zone 'Europe/Istanbul';
  with q as (
    select x.game_id, x.user_id, x.status, x.queued_at, x.matched_at from public.game_matchmaking_queue x where x.queued_at >= since
  ), search as (
    select q.game_id, count(*) as searches, count(distinct q.user_id) as people, count(*) filter (where q.status = 'matched') as found, count(*) filter (where q.status in ('cancelled', 'expired')) as gave_up,
           round(avg(extract(epoch from q.matched_at - q.queued_at)) filter (where q.status = 'matched' and q.matched_at is not null))::int as wait_s
      from q group by q.game_id
  ), hours as (
    select h.game_id, jsonb_agg(jsonb_build_object('hour', h.hour, 'n', h.n) order by h.n desc, h.hour) as list
      from (select q.game_id, extract(hour from q.queued_at at time zone 'Europe/Istanbul')::int as hour, count(*) as n from q group by 1, 2) h group by h.game_id
  ), l as (
    select x.* from public.game_hall_log x where x.at >= since
  ), halls as (
    select l.game_id,
      count(*) filter (where l.kind = 'start' and l.data->>'hall' = 'quick') as matches,
      round(avg((l.data->>'people')::numeric) filter (where l.kind = 'start' and l.data->>'hall' = 'quick'), 1) as real_people,
      count(*) filter (where l.kind = 'start' and l.data->>'hall' = 'quick' and (l.data->>'figures')::int > (l.data->>'people')::int) as with_bots,
      round(avg((l.data->>'waited')::numeric) filter (where l.kind = 'start' and l.data->>'hall' = 'quick'))::int as hall_s,
      count(*) filter (where l.kind = 'vote' and l.data->>'hall' = 'quick') as votes,
      coalesce(sum((l.data->>'bots')::int) filter (where l.kind = 'vote' and l.data->>'hall' = 'quick'), 0) as vote_bots,
      coalesce(sum((l.data->>'plain')::int) filter (where l.kind = 'vote' and l.data->>'hall' = 'quick'), 0) as vote_plain,
      coalesce(sum((l.data->>'more')::int) filter (where l.kind = 'vote' and l.data->>'hall' = 'quick'), 0) as vote_more,
      count(*) filter (where l.kind = 'left') as gone, count(*) filter (where l.kind = 'lost') as lost
      from l group by l.game_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('game_id', g.id, 'searches', coalesce(s.searches, 0), 'people', coalesce(s.people, 0), 'found', coalesce(s.found, 0), 'gave_up', coalesce(s.gave_up, 0),
      'wait_s', s.wait_s, 'hours', coalesce(h.list, '[]'::jsonb),
      'hall', case when c.game_id is null then null else jsonb_build_object('matches', coalesce(a.matches, 0), 'people', a.real_people, 'with_bots', coalesce(a.with_bots, 0), 'waited_s', a.hall_s, 'votes', coalesce(a.votes, 0),
        'bots', coalesce(a.vote_bots, 0), 'plain', coalesce(a.vote_plain, 0), 'more', coalesce(a.vote_more, 0), 'left', coalesce(a.gone, 0), 'lost', coalesce(a.lost, 0),
        'seats', g.max_players, 'numbers', public._hall_numbers(g.id), 'standard', public._hall_standard(g.id)) end)
      order by coalesce(s.searches, 0) desc, g.sort_order, g.id), '[]'::jsonb) into res
    from public.games g left join public.game_hall_conf c on c.game_id = g.id left join search s on s.game_id = g.id left join hours h on h.game_id = g.id left join halls a on a.game_id = g.id
   where g.is_active and g.max_players > 1 and (c.game_id is not null or s.game_id is not null);
  -- half a year is enough for the questions this page answers
  delete from public.game_hall_log x where x.at < now() - interval '180 days';
  return jsonb_build_object('days', days, 'games', res);
end;
$$;

/* The numbers of one game; nothing = the ones it began with. Halls that open from now on use them, a clock that runs already does not change. */
create or replace function public.admin_set_match(game text, numbers jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  was jsonb;
  v   jsonb;
  k   text;
begin
  if public._staff_gate('admin') is null then return public._deny('admin_set_match', 'admin'); end if;
  perform 1 from public.game_hall_conf x where x.game_id = game for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  was := public._hall_numbers(game);
  if numbers is not null and jsonb_typeof(numbers) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  for k in select jsonb_object_keys(coalesce(numbers, '{}'::jsonb)) loop
    if not (was ? k) or numbers->>k !~ '^\d{1,3}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  end loop;
  v := coalesce(was || numbers, public._hall_standard(game));
  if (v->>'open_at')::int > (select g.max_players from public.games g where g.id = game) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  begin
    update public.game_hall_conf x set wait_s = (v->>'wait_s')::int, extra_s = (v->>'extra_s')::int, extras = (v->>'extras')::int, vote_s = (v->>'vote_s')::int, open_at = (v->>'open_at')::int, alone_s = (v->>'alone_s')::int
     where x.game_id = game;
  exception when check_violation then raise exception 'invalid_input' using errcode = 'P0001';
  end;
  if v <> was then
    perform public._audit(me, 'match_settings', 'game', game, (select jsonb_build_object('from', jsonb_object_agg(e.key, was->e.key), 'to', jsonb_object_agg(e.key, e.value)) from jsonb_each(v) e where was->e.key is distinct from e.value));
  end if;
  return jsonb_build_object('numbers', public._hall_numbers(game));
end;
$$;

revoke all on function public._hall_standard(text), public._hall_numbers(text) from public, anon, authenticated;
revoke all on function public.admin_match(int), public.admin_set_match(text, jsonb) from public, anon;
grant execute on function public.admin_match(int), public.admin_set_match(text, jsonb) to authenticated;
