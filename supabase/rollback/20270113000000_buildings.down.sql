-- Undo of 20270113000000_buildings.sql: detached houses only.
-- Whoever lives on the ground of a building (or the first above it) keeps the plot as a house; everybody else gives up the place, their next one costs no moving fee.
-- Nobody loses a home, only where it stood. The building chats stay as ordinary groups.
drop trigger if exists land_claims_building_left on public.land_claims;
do $$
begin
  if to_regclass('public.land_buildings') is not null then
    with keep as (select distinct on (building_id) owner_id from public.land_claims where building_id is not null order by building_id, floor),
         gone as (delete from public.land_claims c where c.building_id is not null and c.owner_id not in (select owner_id from keep) returning c.owner_id)
    update public.land_history h set come_back = true where h.owner_id in (select owner_id from gone);
    update public.land_claims set building_id = null, floor = null where building_id is not null;
  end if;
end $$;
drop function if exists public.building_get(uuid), public.building_create(text, integer, integer, uuid), public.building_change(uuid, text, integer, integer), public.flat_look(integer, integer),
  public.building_invite(uuid, uuid), public.building_ask(uuid, integer), public.building_answer(uuid, uuid, boolean), public.building_decline(uuid),
  public.building_move_in(uuid, integer, uuid, integer), public.building_vote(uuid, boolean), public.building_chat(text);

create or replace function public._land_mine(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('area', c.area_id, 'no', c.no, 'style', c.style, 'roof', c.roof, 'hidden', c.hidden, 'mini', c.mini, 'mini_version', c.mini_version,
      'home_version', (select h.version from public.homes h where h.owner_id = uid), 'warned', c.warned_at is not null)
    from public.land_claims c where c.owner_id = uid;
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
create or replace function public.land_area(area text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.land_areas a where a.id = area) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(case
        when x.known then jsonb_build_object('no', x.no, 'style', x.style, 'roof', x.roof, 'mini', case when x.style = 'own' then x.mini end, 'owner_id', x.owner_id,
          'owner_name', public._shown_name(x.owner_id), 'username', x.username, 'owner_avatar', x.avatar_url, 'mine', x.owner_id = me, 'friend', x.friend,
          'built', x.has_home, 'home', case when x.has_home and x.visible then x.home_name end, 'can_visit', x.has_home and x.visible, 'can_knock', x.has_home and not x.visible and x.knock,
          'people', case when x.visible then public._home_people(x.owner_id) else 0 end)
        else jsonb_build_object('no', x.no, 'hidden', true) end order by x.no)
      from (
        select c.no, c.style, c.roof, c.mini, c.owner_id, p.username, p.avatar_url, h.owner_id is not null as has_home, h.name as home_name, coalesce(h.knock, false) as knock,
               public.are_friends(c.owner_id, me) as friend, public._home_visible(c.owner_id, me) as visible,
               c.owner_id = me or (not public.is_blocked_between(c.owner_id, me)
                 and (public.are_friends(c.owner_id, me) or (not c.hidden
                        -- the rule of the people search: a name is shown unless the profile is private
                        and coalesce((select v.profile_visibility from public.user_privacy_settings v where v.user_id = c.owner_id), 'friends') <> 'private'))) as known
          from public.land_claims c join public.profiles p on p.id = c.owner_id left join public.homes h on h.owner_id = c.owner_id
         where c.area_id = area) x), '[]'::jsonb);
end;
$$;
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
create or replace function public.land_take(area text, plot integer, request uuid, expected integer, hide boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  c    public.land_claims;
  cost integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if request is null or expected is null or area is null or plot is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  select * into c from public.land_claims where owner_id = me for update;
  if found and c.request = request then return public.land_map(); end if;
  -- a request that was paid once is not a ticket for another move
  if exists (select 1 from public.wallet_transactions w where w.user_id = me and w.idempotency_key = 'land:' || request::text) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('land_take');
  cost := public._land_cost(me, area, plot);
  if cost is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.owner_id is not null and c.area_id = area and c.no = plot then raise exception 'already_yours' using errcode = 'P0001'; end if;
  if exists (select 1 from public.land_claims x where x.area_id = area and x.no = plot) then raise exception 'plot_taken' using errcode = 'P0001'; end if;
  if cost <> expected then raise exception 'price_changed' using errcode = 'P0001'; end if;
  begin
    if c.owner_id is null then
      insert into public.land_claims (owner_id, area_id, no, style, hidden, request)
      values (me, area, plot, case when exists (select 1 from public.homes h where h.owner_id = me) then 'own' else 'cottage' end, coalesce(hide, false), request);
    else
      update public.land_claims set area_id = area, no = plot, hidden = coalesce(hide, hidden), request = land_take.request, taken_at = now(), warned_at = null where owner_id = me;
    end if;
  exception when unique_violation then
    -- somebody else was a moment faster: nothing is paid
    raise exception 'plot_taken' using errcode = 'P0001';
  end;
  if cost > 0 then
    perform public._wallet_apply(me, -cost, 'store_purchase', null, 'land:' || request::text, jsonb_build_object('land', area, 'no', plot, 'request', request));
  end if;
  insert into public.land_history (owner_id) values (me) on conflict (owner_id) do update set come_back = false, updated_at = now();
  perform public._land_grow();
  return public.land_map();
end;
$$;
create or replace function public.land_leave() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate('land_take');
  delete from public.land_claims where owner_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public.land_map();
end;
$$;
create or replace function public.land_sweep() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in
    select c.owner_id, c.warned_at, greatest(c.taken_at, coalesce((select p.last_seen_at from public.user_presence p where p.user_id = c.owner_id), c.taken_at)) as seen
      from public.land_claims c for update of c
  loop
    if r.warned_at is not null and r.seen > r.warned_at then
      update public.land_claims set warned_at = null where owner_id = r.owner_id;
    elsif r.warned_at is null and r.seen < now() - interval '90 days' then
      update public.land_claims set warned_at = now() where owner_id = r.owner_id;
      perform public._notify(r.owner_id, 'land_expiring', jsonb_build_object('days', 14), 'landexp:' || to_char(now(), 'YYYYMMDD'));
    elsif r.warned_at < now() - interval '14 days' then
      delete from public.land_claims where owner_id = r.owner_id;
      update public.land_history set come_back = true, updated_at = now() where owner_id = r.owner_id;
      perform public._notify(r.owner_id, 'land_freed', '{}'::jsonb, 'landfree:' || to_char(now(), 'YYYYMMDD'));
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

drop function if exists public._building_left(), public._building_list(uuid), public._land_person(public.land_claims, uuid), public._building_name(public.land_buildings),
  public._building_open_to(public.land_buildings, uuid), public._floor_free(public.land_buildings, integer), public._floor_cost(uuid, text, integer), public._land_lock(text[]);
drop index if exists public.land_claims_house_idx, public.land_claims_flat_idx, public.land_claims_place_idx;
alter table public.land_claims drop constraint if exists land_claims_floor_of_building;
alter table public.land_claims drop column if exists building_id, drop column if exists floor, drop column if exists balcony, drop column if exists windows, drop column if exists leave_at;
alter table public.land_claims drop constraint if exists land_claims_area_id_no_key;
alter table public.land_claims add constraint land_claims_area_id_no_key unique (area_id, no);
drop table if exists public.land_votes, public.land_deals, public.land_buildings;
