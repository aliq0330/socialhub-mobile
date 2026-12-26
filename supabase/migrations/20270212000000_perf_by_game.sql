-- How smoothly the 3D games and views run, and on which phones (docs/GAME-PERFORMANCE.md, docs/ANALYTICS_SPECIFICATION.md).
-- `perf_sample` may carry more numbers, and the staff panel (admins) gets the sums of them. Still no account, no install id leaves the database.

-- Keep in step with src/core/analytics/schema.ts (a test compares them).
insert into public.analytics_schema (name, props, note) values
  ('perf_sample', array['area', 'fps', 'ms', 'stops', 'load', 'chip', 'phone', 'level', 'auto', 'want', 'eased'], 'how smoothly a 3D view ran on which graphics chip')
on conflict (name) do update set props = excluded.props, note = excluded.note;

-- Slow: less than four fifths of the pictures the view wanted to show. A browser is left out: its numbers say nothing about a phone.
create or replace function public.admin_perf_summary(days integer default 14) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
  d integer := greatest(1, least(coalesce(days, 14), 90));
begin
  if role is null then return public._deny('admin_perf_summary', 'admin'); end if;
  return (
    with raw as (
      select e.install_id, e.props ->> 'area' as area, coalesce(e.props ->> 'chip', 'unknown') as chip, e.props ->> 'level' as level,
             case when jsonb_typeof(e.props -> 'fps') = 'number' then (e.props ->> 'fps')::numeric end as fps,
             case when jsonb_typeof(e.props -> 'want') = 'number' then (e.props ->> 'want')::numeric end as want,
             case when jsonb_typeof(e.props -> 'ms') = 'number' then (e.props ->> 'ms')::numeric end as ms,
             case when jsonb_typeof(e.props -> 'stops') = 'number' then (e.props ->> 'stops')::numeric end as stops,
             case when jsonb_typeof(e.props -> 'load') = 'number' then nullif((e.props ->> 'load')::numeric, 0) end as load
        from public.analytics_events e
       where e.name = 'perf_sample' and e.platform <> 'web' and e.occurred_at > now() - make_interval(days => d)
    ), rows as (
      select * from raw where area is not null and fps is not null and want > 0
    ), chips as (
      select r.area, r.chip, count(*) as n, avg(r.fps) as fps, avg(r.stops) as stops,
             avg(case when r.fps < r.want * 0.8 then 1.0 else 0 end) as slow,
             mode() within group (order by r.level) as level,
             row_number() over (partition by r.area order by avg(case when r.fps < r.want * 0.8 then 1.0 else 0 end) desc, avg(r.fps), r.chip) as place
        from rows r group by r.area, r.chip
    ), areas as (
      select r.area, count(*) as n, count(distinct r.install_id) as installs, avg(r.fps) as fps, avg(r.stops) as stops,
             avg(case when r.fps < r.want * 0.8 then 1.0 else 0 end) as slow,
             percentile_cont(0.9) within group (order by r.ms) as ms, percentile_cont(0.5) within group (order by r.load) as load
        from rows r group by r.area
    )
    select jsonb_build_object('days', d,
      'samples', (select count(*) from rows),
      'installs', (select count(distinct install_id) from rows),
      'areas', coalesce((select jsonb_agg(jsonb_build_object(
          'area', a.area, 'samples', a.n, 'installs', a.installs, 'fps', round(a.fps, 1), 'slow', round(a.slow * 100), 'stops', round(a.stops, 1),
          'ms', round(a.ms::numeric), 'load', round(a.load::numeric),
          'chips', (select jsonb_agg(jsonb_build_object('chip', c.chip, 'samples', c.n, 'fps', round(c.fps, 1), 'slow', round(c.slow * 100), 'stops', round(c.stops, 1), 'level', c.level) order by c.place)
                      from chips c where c.area = a.area and c.place <= 12)
        ) order by a.slow desc, a.stops desc nulls last, a.fps, a.area) from areas a), '[]'::jsonb)));
end;
$$;

revoke execute on function public.admin_perf_summary(integer) from public, anon, authenticated;
grant execute on function public.admin_perf_summary(integer) to authenticated;
