-- SocialHub land: many more plots (docs/WORLD-MAP.md). The main island gets five more neighbourhoods, the islands of homes seven instead of three.
--
-- Apply AFTER 20270111000000_games_wave9.sql. Idempotent. To undo: supabase/rollback/20270112000000_land_city.down.sql
--
--   * Every plot that is taken stays taken, with the same neighbourhood, number and price: the three old neighbourhoods of the main island are not touched.
--   * Islands from the second on have a new plan. If one is open already its neighbourhoods get the new size and price; the numbers on it stay valid.
--   * The next island opens earlier (12 free plots left in the ordinary neighbourhoods instead of 6).
--   * The overview also says where my friends live and when an island was opened.

alter table public.land_areas drop constraint if exists land_areas_id_check;
alter table public.land_areas add constraint land_areas_id_check check (id ~ '^i[1-9][0-9]{0,3}-[a-h]$');
alter table public.land_areas drop constraint if exists land_areas_kind_check;
alter table public.land_areas add constraint land_areas_kind_check check (kind in ('town', 'hill', 'sea', 'lake'));
alter table public.land_areas add column if not exists opened_at timestamptz not null default now();

create or replace function public._land_open(n integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.land_areas as old (id, island, kind, plots, price, front_from, front_price)
  select format('i%s-%s', n, v.letter), n, v.kind, v.plots, v.price, v.front_from, v.front_price
    from (values (true, 'a', 'town', 18, 0, null::integer, null::integer), (true, 'b', 'hill', 10, 500, null, null), (true, 'c', 'sea', 18, 800, 13, 1200),
                 (true, 'd', 'town', 26, 0, null, null), (true, 'e', 'sea', 26, 1000, null, null), (true, 'f', 'hill', 45, 650, null, null),
                 (true, 'g', 'lake', 29, 650, null, null), (true, 'h', 'town', 30, 0, null, null),
                 (false, 'a', 'town', 33, 0, null, null), (false, 'b', 'town', 33, 0, null, null), (false, 'c', 'town', 33, 0, null, null), (false, 'd', 'town', 33, 0, null, null),
                 (false, 'e', 'sea', 32, 900, null, null), (false, 'f', 'sea', 32, 900, null, null), (false, 'g', 'hill', 33, 600, null, null)
         ) v(main, letter, kind, plots, price, front_from, front_price)
   where v.main = (n = 1)
  on conflict (id) do update set kind = excluded.kind, plots = greatest(old.plots, excluded.plots), price = excluded.price, front_from = excluded.front_from, front_price = excluded.front_price
   where old.island > 1 and (old.kind, old.plots) is distinct from (excluded.kind, excluded.plots);
$$;
select public._land_open(i) from (select distinct island as i from public.land_areas union select 1) x order by i;

create or replace function public._land_grow() returns void
language plpgsql security definer set search_path = '' as $$
declare last integer; town integer; every integer; used integer; used_town integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('land:grow', 0));
  select max(island), sum(plots) filter (where kind = 'town'), sum(plots) into last, town, every from public.land_areas;
  select count(*), count(*) filter (where a.kind = 'town') into used, used_town from public.land_claims c join public.land_areas a on a.id = c.area_id;
  if town - used_town < 12 or used > every * 0.85 then perform public._land_open(last + 1); end if;
end;
$$;

create or replace function public.land_map() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'price', a.price, 'front_from', a.front_from, 'front_price', a.front_price,
        'new', a.island > 1 and a.opened_at > now() - interval '14 days',
        'taken', (select coalesce(jsonb_agg(c.no order by c.no), '[]'::jsonb) from public.land_claims c where c.area_id = a.id)) order by a.island, a.id), '[]'::jsonb) from public.land_areas a),
    'styles', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'price', s.price,
        'owned', s.price = 0 or exists (select 1 from public.land_style_owners o where o.owner_id = me and o.style = s.id)) order by s.sort), '[]'::jsonb) from public.land_styles s),
    'mine', public._land_mine(me),
    -- a friend is shown to a friend, also with a hidden name (as in land_area); who is blocked is no friend
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('area', x.area_id, 'no', x.no, 'id', x.owner_id, 'name', public._shown_name(x.owner_id), 'avatar', x.avatar_url) order by x.taken_at desc), '[]'::jsonb)
      from (select c.area_id, c.no, c.owner_id, c.taken_at, p.avatar_url
              from public.friendships f
              join public.land_claims c on c.owner_id = case when f.requester_id = me then f.addressee_id else f.requester_id end
              join public.profiles p on p.id = c.owner_id
             where f.status = 'accepted' and me in (f.requester_id, f.addressee_id) and not public.is_blocked_between(c.owner_id, me)
             order by c.taken_at desc limit 80) x),
    'fee', case when exists (select 1 from public.land_history h where h.owner_id = me and not h.come_back) then coalesce(public._setting('land_move_fee'), 0) else 0 end,
    'coins', coalesce((select balance from public.wallets where user_id = me), 0));
end;
$$;

do $$
begin
  revoke execute on function public._land_open(integer), public._land_grow(), public.land_map() from public, anon, authenticated;
  grant execute on function public.land_map() to authenticated;
end $$;
