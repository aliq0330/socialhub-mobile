-- Undo of 20270112000000_land_city.sql: the plan of 20270110000000_land.sql again.
-- A plot in a neighbourhood that does not exist in the old plan is given up; its owner's next one costs no moving fee and the home itself is kept.
delete from public.land_claims c where not exists (
  select 1 from (values (true, 'a', 18), (true, 'b', 10), (true, 'c', 18), (false, 'a', 20), (false, 'b', 20), (false, 'c', 14)) v(main, letter, plots)
   where v.main = (c.area_id like 'i1-%') and right(c.area_id, 1) = v.letter and c.no <= v.plots);
update public.land_history h set come_back = true where not exists (select 1 from public.land_claims c where c.owner_id = h.owner_id);
delete from public.land_areas where right(id, 1) not in ('a', 'b', 'c');
update public.land_areas set kind = case right(id, 1) when 'c' then 'sea' else 'town' end, plots = case right(id, 1) when 'c' then 14 else 20 end, price = case right(id, 1) when 'c' then 900 else 0 end where island > 1;
alter table public.land_areas drop column if exists opened_at;
alter table public.land_areas drop constraint if exists land_areas_id_check;
alter table public.land_areas add constraint land_areas_id_check check (id ~ '^i[1-9][0-9]{0,3}-[abc]$');
alter table public.land_areas drop constraint if exists land_areas_kind_check;
alter table public.land_areas add constraint land_areas_kind_check check (kind in ('town', 'hill', 'sea'));

create or replace function public._land_open(n integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.land_areas (id, island, kind, plots, price, front_from, front_price)
  select format('i%s-%s', n, v.letter), n, v.kind, v.plots, v.price, v.front_from, v.front_price
    from (values (true, 'a', 'town', 18, 0, null::integer, null::integer), (true, 'b', 'hill', 10, 500, null, null), (true, 'c', 'sea', 18, 800, 13, 1200),
                 (false, 'a', 'town', 20, 0, null, null), (false, 'b', 'town', 20, 0, null, null), (false, 'c', 'sea', 14, 900, null, null)
         ) v(main, letter, kind, plots, price, front_from, front_price)
   where v.main = (n = 1)
  on conflict (id) do nothing;
$$;
create or replace function public._land_grow() returns void
language plpgsql security definer set search_path = '' as $$
declare last integer; town integer; every integer; used integer; used_town integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('land:grow', 0));
  select max(island), sum(plots) filter (where kind = 'town'), sum(plots) into last, town, every from public.land_areas;
  select count(*), count(*) filter (where a.kind = 'town') into used, used_town from public.land_claims c join public.land_areas a on a.id = c.area_id;
  if town - used_town < 6 or used > every * 0.85 then perform public._land_open(last + 1); end if;
end;
$$;
create or replace function public.land_map() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'price', a.price, 'front_from', a.front_from, 'front_price', a.front_price,
        'taken', (select coalesce(jsonb_agg(c.no order by c.no), '[]'::jsonb) from public.land_claims c where c.area_id = a.id)) order by a.island, a.id), '[]'::jsonb) from public.land_areas a),
    'styles', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'price', s.price,
        'owned', s.price = 0 or exists (select 1 from public.land_style_owners o where o.owner_id = me and o.style = s.id)) order by s.sort), '[]'::jsonb) from public.land_styles s),
    'mine', public._land_mine(me),
    'fee', case when exists (select 1 from public.land_history h where h.owner_id = me and not h.come_back) then coalesce(public._setting('land_move_fee'), 0) else 0 end,
    'coins', coalesce((select balance from public.wallets where user_id = me), 0));
end;
$$;
