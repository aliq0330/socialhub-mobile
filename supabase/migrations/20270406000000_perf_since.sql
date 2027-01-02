-- The staff panel's page "3D performance" by the hour: the last hour, the last day and so on, and when each game was last measured.
-- `admin_perf_summary(days)` stays for apps that have not been updated yet.
create or replace function public.admin_perf_since(hours integer default 336) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
  h integer := greatest(1, least(coalesce(hours, 336), 2160));
begin
  if role is null then return public._deny('admin_perf_since', 'admin'); end if;
  return (
    with raw as (
      select e.install_id, e.occurred_at, e.props ->> 'area' as area, coalesce(e.props ->> 'chip', 'unknown') as chip, e.props ->> 'level' as level,
             case when jsonb_typeof(e.props -> 'fps') = 'number' then (e.props ->> 'fps')::numeric end as fps,
             case when jsonb_typeof(e.props -> 'want') = 'number' then (e.props ->> 'want')::numeric end as want,
             case when jsonb_typeof(e.props -> 'ms') = 'number' then (e.props ->> 'ms')::numeric end as ms,
             case when jsonb_typeof(e.props -> 'stops') = 'number' then (e.props ->> 'stops')::numeric end as stops,
             case when jsonb_typeof(e.props -> 'load') = 'number' then nullif((e.props ->> 'load')::numeric, 0) end as load
        from public.analytics_events e
       where e.name = 'perf_sample' and e.platform <> 'web' and e.occurred_at > now() - make_interval(hours => h)
    ), rows as (
      select * from raw where area is not null and fps is not null and want > 0
    ), chips as (
      select r.area, r.chip, count(*) as n, avg(r.fps) as fps, avg(r.stops) as stops,
             avg(case when r.fps < r.want * 0.8 then 1.0 else 0 end) as slow,
             mode() within group (order by r.level) as level,
             row_number() over (partition by r.area order by avg(case when r.fps < r.want * 0.8 then 1.0 else 0 end) desc, avg(r.fps), r.chip) as place
        from rows r group by r.area, r.chip
    ), areas as (
      select r.area, count(*) as n, count(distinct r.install_id) as installs, max(r.occurred_at) as last, avg(r.fps) as fps, avg(r.stops) as stops,
             avg(case when r.fps < r.want * 0.8 then 1.0 else 0 end) as slow,
             percentile_cont(0.9) within group (order by r.ms) as ms, percentile_cont(0.5) within group (order by r.load) as load
        from rows r group by r.area
    )
    select jsonb_build_object('hours', h,
      'samples', (select count(*) from rows),
      'installs', (select count(distinct install_id) from rows),
      'areas', coalesce((select jsonb_agg(jsonb_build_object(
          'area', a.area, 'samples', a.n, 'installs', a.installs, 'fps', round(a.fps, 1), 'slow', round(a.slow * 100), 'stops', round(a.stops, 1),
          'ms', round(a.ms::numeric), 'load', round(a.load::numeric), 'last', a.last,
          'chips', (select jsonb_agg(jsonb_build_object('chip', c.chip, 'samples', c.n, 'fps', round(c.fps, 1), 'slow', round(c.slow * 100), 'stops', round(c.stops, 1), 'level', c.level) order by c.place)
                      from chips c where c.area = a.area and c.place <= 12)
        ) order by a.slow desc, a.stops desc nulls last, a.fps, a.area) from areas a), '[]'::jsonb)));
end;
$$;

revoke execute on function public.admin_perf_since(integer) from public, anon, authenticated;
grant execute on function public.admin_perf_since(integer) to authenticated;
