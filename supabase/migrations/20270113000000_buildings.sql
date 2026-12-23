-- SocialHub apartment buildings: up to seven homes on one plot (docs/WORLD-MAP.md, "Apartment buildings").
--
-- Apply AFTER 20270112000000_land_city.sql. Idempotent, additive. To undo: supabase/rollback/20270113000000_buildings.down.sql
--
-- Design:
--   * Whoever has a plot can make a building of it and lives on the ground floor. Every other floor is the place of one more person: a row of `land_claims`, so
--     "one place per person", prices, moving, long absence and visits are the same rules as before.
--   * No floor without both: the manager invites or says yes to somebody who asked, and that person then moves in with their own tap and pays only their own floor.
--   * Nobody is put out by one person: more than half of everybody who lives there has to vote for it, and then there are 14 days.
--   * The building stays while anybody lives in it. Its management goes to whoever has lived there longest. A floor that was left can be given to somebody new.
--   * A community building is made by an owner or admin of the community; only its members live there.
--   * Clients never touch the tables: RLS is on without policies or grants, every access is a SECURITY DEFINER function.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('building_deal', 30, 3600, 'invitations to and requests for a floor per user per hour'),
  ('building_edit', 60, 3600, 'changes of a building, a floor or a vote per user per hour')
on conflict (action) do nothing;

create table if not exists public.land_buildings (
  id              uuid primary key default gen_random_uuid(),
  area_id         text not null references public.land_areas (id),
  no              integer not null check (no > 0),
  founder_id      uuid references public.profiles (id) on delete set null,
  manager_id      uuid references public.profiles (id) on delete set null,
  name            text check (name is null or char_length(btrim(name)) between 2 and 40),
  shape           smallint not null default 0 check (shape between 0 and 3),
  colour          smallint not null default 0 check (colour between 0 and 9),
  community_id    uuid references public.communities (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  -- floors that were built; it never gets lower
  floors          smallint not null default 1 check (floors between 1 and 7),
  created_at      timestamptz not null default now(),
  unique (area_id, no)
);
create index if not exists land_buildings_community_idx on public.land_buildings (community_id) where community_id is not null;

alter table public.land_claims add column if not exists building_id uuid references public.land_buildings (id);
alter table public.land_claims add column if not exists floor smallint check (floor between 0 and 6);
alter table public.land_claims add column if not exists balcony smallint not null default 0 check (balcony between 0 and 4);
alter table public.land_claims add column if not exists windows smallint not null default 0 check (windows between 0 and 4);
-- voted out: until then the person may stay
alter table public.land_claims add column if not exists leave_at timestamptz;
alter table public.land_claims drop constraint if exists land_claims_floor_of_building;
alter table public.land_claims add constraint land_claims_floor_of_building check ((building_id is null) = (floor is null));
-- a plot is one house, or a building with one person on every floor
alter table public.land_claims drop constraint if exists land_claims_area_id_no_key;
create unique index if not exists land_claims_house_idx on public.land_claims (area_id, no) where building_id is null;
create unique index if not exists land_claims_flat_idx on public.land_claims (building_id, floor) where building_id is not null;
create index if not exists land_claims_place_idx on public.land_claims (area_id, no);

-- An agreement on its way: the manager invited somebody, or somebody asked. It is gone when the person has moved in.
create table if not exists public.land_deals (
  building_id uuid not null references public.land_buildings (id) on delete cascade,
  person_id   uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('invite', 'ask')),
  floor       smallint not null check (floor between 0 and 6),
  manager_ok  boolean not null,
  created_at  timestamptz not null default now(),
  primary key (building_id, person_id)
);
create index if not exists land_deals_person_idx on public.land_deals (person_id);
create table if not exists public.land_votes (
  building_id uuid not null references public.land_buildings (id) on delete cascade,
  target_id   uuid not null references public.profiles (id) on delete cascade,
  voter_id    uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (building_id, target_id, voter_id),
  check (target_id <> voter_id)
);

do $$
declare t text;
begin
  foreach t in array array['land_buildings', 'land_deals', 'land_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
-- One change at a time on a plot. Several plots are always locked in the same order.
create or replace function public._land_lock(places text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  for p in select distinct x from unnest(places) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended('plot:' || p, 0));
  end loop;
end;
$$;

-- A floor costs half of what the plot would; whoever had a place before pays the moving fee as well.
create or replace function public._floor_cost(uid uuid, area text, plot integer) returns integer
language sql stable security definer set search_path = '' as $$
  select (case when a.front_from is not null and plot >= a.front_from then a.front_price else a.price end) / 2
       + (case when exists (select 1 from public.land_history h where h.owner_id = uid and not h.come_back) then coalesce(public._setting('land_move_fee'), 0) else 0 end)
    from public.land_areas a where a.id = area and plot between 1 and a.plots;
$$;

-- The floor somebody can have: the wished one if it is empty, else the lowest empty one, else a new one on top; null when the building is full.
create or replace function public._floor_free(b public.land_buildings, wished integer) returns integer
language sql stable security definer set search_path = '' as $$
  select f from generate_series(0, least(b.floors, 6)) f
   where not exists (select 1 from public.land_claims c where c.building_id = b.id and c.floor = f)
   order by (f = wished) desc nulls last, f limit 1;
$$;

-- May this person live in this building? The answer never says what is in the way when it is a block.
create or replace function public._building_open_to(b public.land_buildings, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (b.community_id is null or public._cm_role(b.community_id, uid) is not null)
     and not exists (select 1 from public.land_claims c where c.building_id = b.id and public.is_blocked_between(c.owner_id, uid));
$$;

create or replace function public._building_name(b public.land_buildings) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(b.name, public._shown_name(coalesce(b.founder_id, b.manager_id)));
$$;

-- What somebody may know about whoever lives at a place (the rules of 20270110000000_land.sql); neighbours of one building know each other.
create or replace function public._land_person(c public.land_claims, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when x.known then jsonb_build_object('no', c.no, 'style', c.style, 'roof', c.roof, 'mini', case when c.style = 'own' then c.mini end, 'owner_id', c.owner_id,
        'owner_name', public._shown_name(c.owner_id), 'username', p.username, 'owner_avatar', p.avatar_url, 'mine', c.owner_id = me, 'friend', x.friend,
        'built', h.owner_id is not null, 'home', case when h.owner_id is not null and x.visible then h.name end, 'can_visit', h.owner_id is not null and x.visible,
        'can_knock', h.owner_id is not null and not x.visible and coalesce(h.knock, false), 'people', case when x.visible then public._home_people(c.owner_id) else 0 end)
      else jsonb_build_object('no', c.no, 'hidden', true) end
      || case when c.building_id is null then '{}'::jsonb else jsonb_build_object('building', c.building_id, 'floor', c.floor, 'balcony', c.balcony, 'windows', c.windows) end
    from public.profiles p
    left join public.homes h on h.owner_id = p.id
    cross join lateral (select public.are_friends(c.owner_id, me) as friend, public._home_visible(c.owner_id, me) as visible,
      c.owner_id = me or (not public.is_blocked_between(c.owner_id, me)
        and (public.are_friends(c.owner_id, me) or (not c.hidden
               and coalesce((select v.profile_visibility from public.user_privacy_settings v where v.user_id = c.owner_id), 'friends') <> 'private')
             or exists (select 1 from public.land_claims n where n.owner_id = me and n.building_id = c.building_id))) as known) x
   where p.id = c.owner_id;
$$;

-- ---------------------------------------------------------------------------
-- Somebody left a building, in whatever way: moved, gave the floor up, was away too long, was voted out, deleted the account
-- ---------------------------------------------------------------------------
create or replace function public._building_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.land_buildings; heir uuid;
begin
  if old.building_id is null or (tg_op = 'UPDATE' and new.building_id is not distinct from old.building_id) then return null; end if;
  select * into b from public.land_buildings where id = old.building_id for update;
  if not found then return null; end if;
  delete from public.land_votes v where v.building_id = b.id and (v.target_id = old.owner_id or v.voter_id = old.owner_id);
  -- a vote that has lost its majority with this no longer counts
  update public.land_claims c set leave_at = null where c.building_id = b.id and c.leave_at is not null
     and (select count(*) * 2 from public.land_votes v where v.building_id = b.id and v.target_id = c.owner_id) <= (select count(*) from public.land_claims n where n.building_id = b.id);
  if b.conversation_id is not null then
    update public.conversation_members set left_at = now(), left_reason = 'left' where conversation_id = b.conversation_id and user_id = old.owner_id and left_at is null;
    if found then
      if not exists (select 1 from public.conversation_members m where m.conversation_id = b.conversation_id and m.left_at is null) then
        update public.conversations set closed_at = now(), updated_at = now() where id = b.conversation_id;
        update public.land_buildings set conversation_id = null where id = b.id;
      elsif not exists (select 1 from public.conversation_members m where m.conversation_id = b.conversation_id and m.left_at is null and m.role = 'owner') then
        update public.conversation_members set role = 'owner' where conversation_id = b.conversation_id
           and user_id = (select m.user_id from public.conversation_members m where m.conversation_id = b.conversation_id and m.left_at is null order by m.joined_at, m.user_id limit 1);
      end if;
      perform public._emit('chat:' || b.conversation_id::text, 'membership', jsonb_build_object('user_id', old.owner_id, 'removed', true));
    end if;
  end if;
  select c.owner_id into heir from public.land_claims c where c.building_id = b.id order by c.taken_at, c.floor limit 1;
  if heir is null then
    delete from public.land_buildings where id = b.id;
  elsif b.manager_id is null or b.manager_id = old.owner_id then
    update public.land_buildings set manager_id = heir where id = b.id;
    perform public._notify(heir, 'building_manager', jsonb_build_object('building_name', public._building_name(b), 'building_id', b.id), 'bman:' || b.id::text || ':' || extract(epoch from now())::bigint::text);
  end if;
  return null;
end;
$$;
drop trigger if exists land_claims_building_left on public.land_claims;
create trigger land_claims_building_left after delete or update of building_id on public.land_claims for each row execute function public._building_left();

-- ---------------------------------------------------------------------------
-- The map again, now with buildings
-- ---------------------------------------------------------------------------
create or replace function public._land_mine(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('area', c.area_id, 'no', c.no, 'style', c.style, 'roof', c.roof, 'hidden', c.hidden, 'mini', c.mini, 'mini_version', c.mini_version,
      'home_version', (select h.version from public.homes h where h.owner_id = uid), 'warned', c.warned_at is not null,
      'building', c.building_id, 'floor', c.floor, 'balcony', c.balcony, 'windows', c.windows, 'leave_at', c.leave_at)
    from public.land_claims c where c.owner_id = uid;
$$;

create or replace function public._building_list(me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'area', b.area_id, 'no', b.no, 'name', public._building_name(b), 'shape', b.shape, 'colour', b.colour, 'floors', b.floors,
      'community', case when m.id is not null then jsonb_build_object('id', m.id, 'name', m.name, 'avatar_path', m.avatar_path) end,
      'flats', (select coalesce(jsonb_agg(jsonb_build_array(c.floor, c.balcony, c.windows) order by c.floor), '[]'::jsonb) from public.land_claims c where c.building_id = b.id)) order by b.created_at), '[]'::jsonb)
    from public.land_buildings b left join public.communities m on m.id = b.community_id and m.closed_at is null and (m.visibility = 'public' or public._cm_role(m.id, me) is not null);
$$;

create or replace function public.land_map() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'price', a.price, 'front_from', a.front_from, 'front_price', a.front_price,
        'new', a.island > 1 and a.opened_at > now() - interval '14 days',
        'taken', (select coalesce(jsonb_agg(distinct c.no), '[]'::jsonb) from public.land_claims c where c.area_id = a.id)) order by a.island, a.id), '[]'::jsonb) from public.land_areas a),
    'styles', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'price', s.price,
        'owned', s.price = 0 or exists (select 1 from public.land_style_owners o where o.owner_id = me and o.style = s.id)) order by s.sort), '[]'::jsonb) from public.land_styles s),
    'mine', public._land_mine(me),
    'buildings', public._building_list(me),
    -- agreements that wait for me: I was invited, or the manager said yes
    'deals', (select coalesce(jsonb_agg(jsonb_build_object('building', b.id, 'area', b.area_id, 'no', b.no, 'name', public._building_name(b), 'kind', d.kind, 'from', public._shown_name(b.manager_id)) order by d.created_at), '[]'::jsonb)
      from public.land_deals d join public.land_buildings b on b.id = d.building_id where d.person_id = me and d.manager_ok and public._building_open_to(b, me)),
    -- people who asked me for a floor
    'asks', (select count(*) from public.land_deals d join public.land_buildings b on b.id = d.building_id where b.manager_id = me and not d.manager_ok),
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
  return coalesce((select jsonb_agg(public._land_person(c, me) order by c.no, c.floor) from public.land_claims c where c.area_id = area), '[]'::jsonb);
end;
$$;

-- Plots count, not people.
create or replace function public._land_grow() returns void
language plpgsql security definer set search_path = '' as $$
declare last integer; town integer; every integer; used integer; used_town integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('land:grow', 0));
  select max(island), sum(plots) filter (where kind = 'town'), sum(plots) into last, town, every from public.land_areas;
  select count(*), count(*) filter (where kind = 'town') into used, used_town
    from (select distinct c.area_id, c.no, a.kind from public.land_claims c join public.land_areas a on a.id = c.area_id) x;
  if town - used_town < 12 or used > every * 0.85 then perform public._land_open(last + 1); end if;
end;
$$;

-- As in 20270110000000_land.sql; new: the plot is locked, and whoever lived in a building leaves it.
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
  select * into c from public.land_claims where owner_id = me;
  perform public._land_lock(array[area || ':' || plot, c.area_id || ':' || c.no]);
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
      update public.land_claims set area_id = area, no = plot, hidden = coalesce(hide, hidden), request = land_take.request, taken_at = now(), warned_at = null,
             building_id = null, floor = null, leave_at = null where owner_id = me;
    end if;
  exception when unique_violation then
    -- somebody else was a moment faster: nothing is paid
    raise exception 'plot_taken' using errcode = 'P0001';
  end;
  if cost > 0 then
    perform public._wallet_apply(me, -cost, 'store_purchase', null, 'land:' || request::text, jsonb_build_object('land', area, 'no', plot, 'request', request));
  end if;
  insert into public.land_history (owner_id) values (me) on conflict (owner_id) do update set come_back = false, updated_at = now();
  delete from public.land_deals where person_id = me;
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
  perform public._land_lock((select array[c.area_id || ':' || c.no] from public.land_claims c where c.owner_id = me));
  delete from public.land_claims where owner_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public.land_map();
end;
$$;

-- ---------------------------------------------------------------------------
-- A building in detail
-- ---------------------------------------------------------------------------
create or replace function public.building_get(building uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me     uuid := (select auth.uid());
  b      public.land_buildings;
  mine   public.land_claims;
  d      public.land_deals;
  boss   boolean;
  live   boolean;
  open_  boolean;
  floor_ integer;
  people integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into b from public.land_buildings where id = building;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.land_claims where owner_id = me;
  live := mine.building_id is not distinct from b.id and mine.owner_id is not null;
  boss := b.manager_id = me;
  open_ := not live and public._building_open_to(b, me);
  if open_ then select * into d from public.land_deals x where x.building_id = b.id and x.person_id = me; end if;
  floor_ := public._floor_free(b, d.floor);
  select count(*) into people from public.land_claims where building_id = b.id;
  return jsonb_build_object('id', b.id, 'area', b.area_id, 'no', b.no, 'name', public._building_name(b), 'own_name', b.name, 'shape', b.shape, 'colour', b.colour, 'floors', b.floors,
    'community', (select jsonb_build_object('id', m.id, 'name', m.name, 'avatar_path', m.avatar_path) from public.communities m
                   where m.id = b.community_id and m.closed_at is null and (m.visibility = 'public' or public._cm_role(m.id, me) is not null)),
    'members_only', b.community_id is not null and public._cm_role(b.community_id, me) is null,
    'live_here', live, 'manage', boss,
    'manager_floor', (select c.floor from public.land_claims c where c.building_id = b.id and c.owner_id = b.manager_id),
    'flats', (select coalesce(jsonb_agg(public._land_person(c, me)
        || case when live then jsonb_build_object('leave_at', c.leave_at, 'votes', (select count(*) from public.land_votes v where v.building_id = b.id and v.target_id = c.owner_id),
             'voted', exists (select 1 from public.land_votes v where v.building_id = b.id and v.target_id = c.owner_id and v.voter_id = me)) else '{}'::jsonb end order by c.floor), '[]'::jsonb)
      from public.land_claims c where c.building_id = b.id),
    -- so many votes put somebody out
    'votes_needed', people / 2 + 1,
    'open', open_, 'full', floor_ is null,
    -- the agreement card: this floor, for this price
    'offer', case when floor_ is not null then jsonb_build_object('floor', floor_, 'new', floor_ >= b.floors, 'cost', public._floor_cost(me, b.area_id, b.no)) end,
    'deal', case when d.person_id is not null then jsonb_build_object('kind', d.kind, 'ok', d.manager_ok) end,
    'deals', case when boss then (select coalesce(jsonb_agg(jsonb_build_object('person', public._person_json(x.person_id), 'kind', x.kind, 'ok', x.manager_ok, 'floor', public._floor_free(b, x.floor)) order by x.manager_ok, x.created_at), '[]'::jsonb)
      from public.land_deals x where x.building_id = b.id) else '[]'::jsonb end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Making and changing a building
-- ---------------------------------------------------------------------------
create or replace function public.building_create(new_name text, new_shape integer, new_colour integer, community uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.land_claims; nm text := nullif(btrim(coalesce(new_name, '')), ''); made uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(coalesce(nm, 'ok')) not between 2 and 40 or new_shape is null or new_shape not between 0 and 3 or new_colour is null or new_colour not between 0 and 9 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public._assert_not_restricted('social');
  if community is not null and coalesce(public._cm_role(community, me), '') not in ('owner', 'admin') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  select * into c from public.land_claims where owner_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._land_lock(array[c.area_id || ':' || c.no]);
  select * into c from public.land_claims where owner_id = me for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.building_id is not null then raise exception 'in_building' using errcode = 'P0001'; end if;
  insert into public.land_buildings (area_id, no, founder_id, manager_id, name, shape, colour, community_id) values (c.area_id, c.no, me, me, nm, new_shape, new_colour, community) returning id into made;
  update public.land_claims set building_id = made, floor = 0 where owner_id = me;
  return made;
end;
$$;

create or replace function public.building_change(building uuid, new_name text default null, new_shape integer default null, new_colour integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; nm text := nullif(btrim(coalesce(new_name, '')), '');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(coalesce(nm, 'ok')) not between 2 and 40 or new_shape not between 0 and 3 or new_colour not between 0 and 9 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  perform public._check_rate('building_edit');
  update public.land_buildings set name = coalesce(nm, name), shape = coalesce(new_shape, shape), colour = coalesce(new_colour, colour) where id = building and manager_id = me returning * into b;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if nm is not null and b.conversation_id is not null then update public.conversations set title = nm, updated_at = now() where id = b.conversation_id; end if;
end;
$$;

-- The outside of my own floor.
create or replace function public.flat_look(new_balcony integer default null, new_windows integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if new_balcony not between 0 and 4 or new_windows not between 0 and 4 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('land_look');
  update public.land_claims set balcony = coalesce(new_balcony, balcony), windows = coalesce(new_windows, windows) where owner_id = me and building_id is not null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._land_mine(me);
end;
$$;

-- ---------------------------------------------------------------------------
-- The agreement: both have to say yes
-- ---------------------------------------------------------------------------
create or replace function public.building_invite(building uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; f integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  select * into b from public.land_buildings where id = building;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if b.manager_id is distinct from me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if person is null or person = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- only people who know each other: friends, or members of the community the building belongs to
  if not (public.are_friends(me, person) or (b.community_id is not null and public._cm_role(b.community_id, me) is not null)) or not public._building_open_to(b, person) then
    raise exception 'not_possible' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.land_claims c where c.building_id = b.id and c.owner_id = person) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  f := public._floor_free(b, null);
  if f is null then raise exception 'building_full' using errcode = 'P0001'; end if;
  perform public._check_rate('building_deal');
  insert into public.land_deals (building_id, person_id, kind, floor, manager_ok) values (b.id, person, 'invite', f, true)
  on conflict (building_id, person_id) do update set manager_ok = true;
  if public._notification_wanted(person, 'venue_invites') then
    perform public._notify(person, 'building_invite', jsonb_build_object('sender_name', public._shown_name(me), 'building_name', public._building_name(b), 'building_id', b.id),
      'binv:' || b.id::text || ':' || to_char(now(), 'YYYYMMDD'));
  end if;
end;
$$;

create or replace function public.building_ask(building uuid, wished integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; f integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  select * into b from public.land_buildings where id = building;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.land_claims c where c.building_id = b.id and c.owner_id = me) then raise exception 'already_yours' using errcode = 'P0001'; end if;
  if not public._building_open_to(b, me) then raise exception 'not_possible' using errcode = 'P0001'; end if;
  f := public._floor_free(b, wished);
  if f is null then raise exception 'building_full' using errcode = 'P0001'; end if;
  perform public._check_rate('building_deal');
  insert into public.land_deals (building_id, person_id, kind, floor, manager_ok) values (b.id, me, 'ask', f, false) on conflict (building_id, person_id) do nothing;
  if found and b.manager_id is not null and public._notification_wanted(b.manager_id, 'venue_invites') then
    perform public._notify(b.manager_id, 'building_ask', jsonb_build_object('sender_name', public._shown_name(me), 'building_name', public._building_name(b), 'building_id', b.id, 'user_id', me),
      'bask:' || b.id::text || ':' || me::text || ':' || to_char(now(), 'YYYYMMDD'));
  end if;
end;
$$;

-- The manager's answer to somebody who asked; also takes an invitation back.
create or replace function public.building_answer(building uuid, person uuid, agree boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if agree is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into b from public.land_buildings where id = building and manager_id = me;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not agree then
    delete from public.land_deals where building_id = b.id and person_id = person;
    return;
  end if;
  update public.land_deals set manager_ok = true where building_id = b.id and person_id = person and not manager_ok;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._notify(person, 'building_ok', jsonb_build_object('sender_name', public._shown_name(me), 'building_name', public._building_name(b), 'building_id', b.id),
    'bok:' || b.id::text || ':' || extract(epoch from now())::bigint::text);
end;
$$;

-- No thank you, or: I no longer want to.
create or replace function public.building_decline(building uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.land_deals where building_id = building and person_id = (select auth.uid());
$$;

-- The second yes: the person moves in. `at_floor` and `expected` are what the card showed; if either has changed nothing happens and nothing is paid.
create or replace function public.building_move_in(building uuid, at_floor integer, request uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  b    public.land_buildings;
  c    public.land_claims;
  d    public.land_deals;
  f    integer;
  cost integer;
  r    record;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if request is null or expected is null or at_floor is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  select * into b from public.land_buildings where id = building;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.land_claims where owner_id = me;
  perform public._land_lock(array[b.area_id || ':' || b.no, c.area_id || ':' || c.no]);
  select * into b from public.land_buildings where id = building for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.land_claims where owner_id = me for update;
  if found and c.request = building_move_in.request then return public.land_map(); end if;
  if c.building_id = b.id then raise exception 'already_yours' using errcode = 'P0001'; end if;
  if exists (select 1 from public.wallet_transactions w where w.user_id = me and w.idempotency_key = 'land:' || request::text) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into d from public.land_deals where building_id = b.id and person_id = me;
  if not found or not d.manager_ok then raise exception 'no_deal' using errcode = 'P0001'; end if;
  if not public._building_open_to(b, me) then raise exception 'not_possible' using errcode = 'P0001'; end if;
  perform public._check_rate('land_take');
  f := public._floor_free(b, d.floor);
  if f is null then raise exception 'building_full' using errcode = 'P0001'; end if;
  cost := public._floor_cost(me, b.area_id, b.no);
  if f <> at_floor or cost <> expected then raise exception 'price_changed' using errcode = 'P0001'; end if;
  if c.owner_id is null then
    insert into public.land_claims (owner_id, area_id, no, style, request, building_id, floor)
    values (me, b.area_id, b.no, case when exists (select 1 from public.homes h where h.owner_id = me) then 'own' else 'cottage' end, request, b.id, f);
  else
    update public.land_claims set area_id = b.area_id, no = b.no, request = building_move_in.request, taken_at = now(), warned_at = null, building_id = b.id, floor = f, leave_at = null where owner_id = me;
  end if;
  if cost > 0 then
    perform public._wallet_apply(me, -cost, 'store_purchase', null, 'land:' || request::text, jsonb_build_object('land', b.area_id, 'no', b.no, 'floor', f, 'request', request));
  end if;
  update public.land_buildings set floors = greatest(floors, f + 1) where id = b.id;
  insert into public.land_history (owner_id) values (me) on conflict (owner_id) do update set come_back = false, updated_at = now();
  delete from public.land_deals where person_id = me;
  for r in select x.owner_id from public.land_claims x where x.building_id = b.id and x.owner_id <> me loop
    perform public._notify(r.owner_id, 'building_joined', jsonb_build_object('friend_name', public._shown_name(me), 'building_name', public._building_name(b), 'building_id', b.id), 'bjoin:' || b.id::text || ':' || request::text);
  end loop;
  return public.land_map();
end;
$$;

-- ---------------------------------------------------------------------------
-- Living together
-- ---------------------------------------------------------------------------
create or replace function public.building_vote(target uuid, out_ boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; c public.land_claims; votes integer; people integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if out_ is null or target is null or target = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select x.* into b from public.land_buildings x join public.land_claims m on m.building_id = x.id where m.owner_id = me for update of x;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.land_claims where owner_id = target and building_id = b.id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  if out_ then insert into public.land_votes (building_id, target_id, voter_id) values (b.id, target, me) on conflict do nothing;
  else delete from public.land_votes where building_id = b.id and target_id = target and voter_id = me; end if;
  select count(*) into votes from public.land_votes where building_id = b.id and target_id = target;
  select count(*) into people from public.land_claims where building_id = b.id;
  if votes * 2 > people then
    if c.leave_at is null then
      update public.land_claims set leave_at = now() + interval '14 days' where owner_id = target;
      perform public._notify(target, 'building_leave', jsonb_build_object('building_name', public._building_name(b), 'building_id', b.id, 'days', 14), 'bleave:' || b.id::text || ':' || to_char(now(), 'YYYYMMDD'));
    end if;
  else
    update public.land_claims set leave_at = null where owner_id = target and leave_at is not null;
  end if;
end;
$$;

-- The building's own group. It is made when somebody first opens it, and everybody comes in with their own tap: nobody is put into a chat.
create or replace function public.building_chat(title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; cid uuid; t text := left(btrim(coalesce(title, '')), 80);
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if t = '' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  select x.* into b from public.land_buildings x join public.land_claims m on m.building_id = x.id where m.owner_id = me for update of x;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select c.id into cid from public.conversations c where c.id = b.conversation_id and c.closed_at is null;
  if cid is null then
    perform public._check_rate('group_create');
    insert into public.conversations (type, title, created_by, max_members) values ('group', t, me, 20) returning id into cid;
    update public.land_buildings set conversation_id = cid where id = b.id;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (cid, me, 'owner', me);
    perform public._ensure_state(cid, me);
    perform public._system_message(cid, me, 'group_created');
  elsif not exists (select 1 from public.conversation_members m where m.conversation_id = cid and m.user_id = me and m.left_at is null) then
    -- whoever was taken out of the group by its owner does not come back in through this door
    if exists (select 1 from public.conversation_members m where m.conversation_id = cid and m.user_id = me and m.left_reason = 'removed') then raise exception 'not_possible' using errcode = 'P0001'; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (cid, me, 'member', me)
      on conflict (conversation_id, user_id) do update set left_at = null, left_reason = null, role = 'member', added_by = me, joined_at = now();
    perform public._ensure_state(cid, me);
    perform public._system_message(cid, me, 'building_joined');
  end if;
  return cid;
end;
$$;

-- As before, and: whoever was voted out leaves after 14 days, old agreements fade away.
create or replace function public.land_sweep() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  delete from public.land_deals where created_at < now() - interval '14 days';
  for r in select c.owner_id from public.land_claims c where c.leave_at < now() for update of c loop
    delete from public.land_claims where owner_id = r.owner_id;
    update public.land_history set come_back = true, updated_at = now() where owner_id = r.owner_id;
    perform public._notify(r.owner_id, 'land_freed', '{}'::jsonb, 'landfree:' || to_char(now(), 'YYYYMMDD'));
    n := n + 1;
  end loop;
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

do $$
declare
  internal text[] := array['public._land_lock(text[])', 'public._floor_cost(uuid,text,integer)', 'public._floor_free(public.land_buildings,integer)', 'public._building_open_to(public.land_buildings,uuid)',
    'public._building_name(public.land_buildings)', 'public._land_person(public.land_claims,uuid)', 'public._building_left()', 'public._land_mine(uuid)', 'public._building_list(uuid)', 'public._land_grow()', 'public.land_sweep()'];
  clients text[] := array['public.land_map()', 'public.land_area(text)', 'public.land_take(text,integer,uuid,integer,boolean)', 'public.land_leave()', 'public.building_get(uuid)',
    'public.building_create(text,integer,integer,uuid)', 'public.building_change(uuid,text,integer,integer)', 'public.flat_look(integer,integer)', 'public.building_invite(uuid,uuid)',
    'public.building_ask(uuid,integer)', 'public.building_answer(uuid,uuid,boolean)', 'public.building_decline(uuid)', 'public.building_move_in(uuid,integer,uuid,integer)',
    'public.building_vote(uuid,boolean)', 'public.building_chat(text)'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
end $$;
