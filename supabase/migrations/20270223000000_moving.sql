-- Catpa: moving house, put right (docs/WORLD-MAP.md, "Apartment buildings"; the audit of 2026-12-28 is PROJECT_PROGRESS.md section 10gn).
--
-- Apply AFTER 20270222000000_home_street.sql. Idempotent. To undo: supabase/rollback/20270223000000_moving.down.sql
--
--   * Whoever has to leave a building pays no moving fee, also when they go by themselves within the 14 days.
--   * One function, `_building_settle`, brings a building in order after every change of its people, votes or community: who has to leave, who manages, whose
--     building it is. A neighbour who moves in later does not save somebody from a vote that is already through.
--   * Who leaves a community has 14 days in its building; its manager must be a member. A building without any member left is an ordinary building again.
--   * A building without a name carries its manager's name, and only for those who may know that name.
--   * The yes of a manager ends with their time as manager, and lasts 14 days from the yes.
--   * New: another empty floor of my building, handing over the management, a building with one person back to a house, hiding the name while moving in, a vote
--     about a neighbour whose name I may not see.
--   * Changes of places wait for each other (one lock) instead of getting stuck, also in the nightly clean-up.

alter table public.land_claims add column if not exists leave_why text check (leave_why in ('vote', 'club'));
-- since when somebody has to leave: neighbours who came later do not count in that vote
alter table public.land_claims add column if not exists leave_since timestamptz;
update public.land_claims set leave_why = 'vote', leave_since = leave_at - interval '14 days' where leave_at is not null and leave_why is null;
-- there is no balcony on the ground floor
update public.land_claims set balcony = 0 where floor = 0 and balcony > 0;

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
-- One change of places at a time, on the whole map: it takes some milliseconds and is rare, while a lock for every plot let two people who moved at once wait for
-- each other. The names of the plots are no longer needed. Order for whoever takes more than one lock: wallet, this one, rate limits.
create or replace function public._land_lock(places text[] default null) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('land:plots', 0));
$$;

-- The place of somebody, after the lock; empty when there is none.
create or replace function public._plot_of(uid uuid) returns public.land_claims
language plpgsql security definer set search_path = '' as $$
declare c public.land_claims;
begin
  perform public._land_lock();
  select * into c from public.land_claims where owner_id = uid;
  return c;
end;
$$;

-- Moving costs a fee for whoever had a place before; not after a long absence, and not for somebody who has to leave.
create or replace function public._move_fee(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.land_history h where h.owner_id = uid and not h.come_back)
               and not exists (select 1 from public.land_claims c where c.owner_id = uid and c.leave_at is not null)
    then coalesce(public._setting('land_move_fee'), 0) else 0 end;
$$;

create or replace function public._land_cost(uid uuid, area text, plot integer) returns integer
language sql stable security definer set search_path = '' as $$
  select (case when a.front_from is not null and plot >= a.front_from then a.front_price else a.price end)
       + public._move_fee(uid)
    from public.land_areas a where a.id = area and plot between 1 and a.plots;
$$;

create or replace function public._floor_cost(uid uuid, area text, plot integer) returns integer
language sql stable security definer set search_path = '' as $$
  select (case when a.front_from is not null and plot >= a.front_from then a.front_price else a.price end) / 2
       + public._move_fee(uid)
    from public.land_areas a where a.id = area and plot between 1 and a.plots;
$$;

-- May I know who lives here? The rules of 20270110000000_land.sql; neighbours of one building know each other.
create or replace function public._land_known(c public.land_claims, me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select c.owner_id = me or (not public.is_blocked_between(c.owner_id, me)
        and (public.are_friends(c.owner_id, me) or (not c.hidden
               and coalesce((select v.profile_visibility from public.user_privacy_settings v where v.user_id = c.owner_id), 'friends') <> 'private')
             or exists (select 1 from public.land_claims n where n.owner_id = me and n.building_id = c.building_id)));
$$;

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
      public._land_known(c, me) as known) x
   where p.id = c.owner_id;
$$;

-- Its own name, or that of its manager for whoever may know them (or has their yes); null = a building without a name.
create or replace function public._building_name(b public.land_buildings, me uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(b.name, (select public._shown_name(c.owner_id) from public.land_claims c where c.owner_id = b.manager_id
    and (public._land_known(c, me) or (not public.is_blocked_between(c.owner_id, me)
         and exists (select 1 from public.land_deals d where d.building_id = b.id and d.person_id = me and d.manager_ok)))));
$$;

-- Does this person manage the building? Of a community's building only as long as they are a member.
create or replace function public._building_manages(b public.land_buildings, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(b.manager_id = uid and (b.community_id is null or public._cm_role(b.community_id, uid) is not null), false);
$$;

-- Brings a building in order after its people, votes or community have changed.
create or replace function public._building_settle(building uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.land_buildings; r record; heir uuid; why text;
begin
  select * into b from public.land_buildings where id = building for update;
  if not found then return; end if;
  -- nobody of the community lives here any more (or it was closed): an ordinary building
  if b.community_id is not null and not exists (select 1 from public.land_claims c where c.building_id = b.id and public._cm_role(b.community_id, c.owner_id) is not null) then
    update public.land_buildings set community_id = null where id = b.id returning * into b;
  end if;
  if not exists (select 1 from public.land_claims c where c.building_id = b.id and c.owner_id = b.manager_id) or not public._building_manages(b, b.manager_id) then
    -- whoever has lived here longest and may stay
    select c.owner_id into heir from public.land_claims c where c.building_id = b.id
     order by (b.community_id is null or public._cm_role(b.community_id, c.owner_id) is not null) desc, (c.leave_at is null) desc, c.taken_at, c.floor limit 1;
    if heir is null then return; end if;
    update public.land_buildings set manager_id = heir where id = b.id returning * into b;
  end if;
  for r in
    select c.owner_id, c.leave_at, c.leave_why, (select count(*) from public.land_claims n where n.building_id = b.id) as people,
           (select count(*) from public.land_votes v where v.building_id = b.id and v.target_id = c.owner_id) as votes,
           (select count(*) from public.land_claims n where n.building_id = b.id and n.taken_at <= c.leave_since) as then_people,
           (select count(*) from public.land_votes v join public.land_claims n on n.owner_id = v.voter_id and n.building_id = b.id and n.taken_at <= c.leave_since
             where v.building_id = b.id and v.target_id = c.owner_id) as then_votes
      from public.land_claims c where c.building_id = b.id order by c.owner_id
  loop
    why := case when b.community_id is not null and public._cm_role(b.community_id, r.owner_id) is null then 'club'
                when r.votes * 2 > r.people or (r.leave_at is not null and r.then_votes * 2 > r.then_people) then 'vote' end;
    if why is null then
      update public.land_claims set leave_at = null, leave_why = null, leave_since = null where owner_id = r.owner_id and leave_at is not null;
    elsif r.leave_at is null then
      update public.land_claims set leave_at = now() + interval '14 days', leave_why = why, leave_since = now() where owner_id = r.owner_id;
      -- not to an account that is being deleted right now
      if exists (select 1 from auth.users u where u.id = r.owner_id) then
        perform public._notify(r.owner_id, case why when 'club' then 'building_club' else 'building_leave' end,
          jsonb_build_object('building_name', public._building_name(b, r.owner_id), 'building_id', b.id, 'days', 14), 'bleave:' || b.id::text || ':' || why || ':' || to_char(now(), 'YYYYMMDD'));
      end if;
    elsif r.leave_why is distinct from why then
      update public.land_claims set leave_why = why where owner_id = r.owner_id;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- When a building has to be brought in order
-- ---------------------------------------------------------------------------
-- Somebody left it, in whatever way: moved, gave the floor up, was away too long, had to go, deleted the account.

create or replace function public._building_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.land_buildings;
begin
  if old.building_id is null or (tg_op = 'UPDATE' and new.building_id is not distinct from old.building_id) then return null; end if;
  select * into b from public.land_buildings where id = old.building_id for update;
  if not found then return null; end if;
  delete from public.land_votes v where v.building_id = b.id and (v.target_id = old.owner_id or v.voter_id = old.owner_id);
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
  if not exists (select 1 from public.land_claims c where c.building_id = b.id) then
    delete from public.land_buildings where id = b.id;
  else
    perform public._building_settle(b.id);
  end if;
  return null;
end;
$$;

-- A new manager: hears of it, and decides anew. Whom the old one had invited is no longer invited, whoever asked waits for the new one's yes.
create or replace function public._building_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.manager_id is not null and new.manager_id is distinct from old.manager_id then
    delete from public.land_deals where building_id = new.id and kind = 'invite';
    update public.land_deals set manager_ok = false where building_id = new.id and manager_ok;
    if exists (select 1 from auth.users u where u.id = new.manager_id) then
      perform public._notify(new.manager_id, 'building_manager', jsonb_build_object('building_name', public._building_name(new, new.manager_id), 'building_id', new.id),
        'bman:' || new.id::text || ':' || extract(epoch from now())::bigint::text);
    end if;
  end if;
  if new.community_id is null and old.community_id is not null then perform public._building_settle(new.id); end if;
  return null;
end;
$$;
drop trigger if exists land_buildings_changed on public.land_buildings;
create trigger land_buildings_changed after update of manager_id, community_id on public.land_buildings for each row execute function public._building_changed();

-- Somebody came into a community, left it, was taken out or banned.
create or replace function public._building_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.community_members; r record;
begin
  m := case when tg_op = 'DELETE' then old else new end;
  -- an account that is being deleted: `_building_left` does the rest
  if not exists (select 1 from auth.users u where u.id = m.user_id) then return null; end if;
  if not exists (select 1 from public.land_buildings b where b.community_id = m.community_id) then return null; end if;
  perform public._land_lock();
  for r in select b.id from public.land_buildings b join public.land_claims c on c.building_id = b.id where b.community_id = m.community_id and c.owner_id = m.user_id loop
    perform public._building_settle(r.id);
  end loop;
  return null;
end;
$$;
drop trigger if exists community_members_building on public.community_members;
create trigger community_members_building after insert or delete or update of status on public.community_members for each row execute function public._building_member();

create or replace function public._building_club_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform public._land_lock();
  for r in select b.id from public.land_buildings b where b.community_id = new.id loop
    perform public._building_settle(r.id);
  end loop;
  return null;
end;
$$;
drop trigger if exists communities_building on public.communities;
create trigger communities_building after update of closed_at on public.communities for each row when (new.closed_at is not null and old.closed_at is null) execute function public._building_club_closed();

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

create or replace function public._land_mine(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('area', c.area_id, 'no', c.no, 'style', c.style, 'roof', c.roof, 'hidden', c.hidden, 'mini', c.mini, 'mini_version', c.mini_version,
      'home_version', (select h.version from public.homes h where h.owner_id = uid), 'warned', c.warned_at is not null,
      'building', c.building_id, 'floor', c.floor, 'balcony', c.balcony, 'windows', c.windows, 'leave_at', c.leave_at, 'leave_why', c.leave_why)
    from public.land_claims c where c.owner_id = uid;
$$;

create or replace function public._building_list(me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'area', b.area_id, 'no', b.no, 'name', public._building_name(b, me), 'shape', b.shape, 'colour', b.colour, 'floors', b.floors,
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
    -- agreements that wait for me: I was invited, or the manager said yes, and there is a floor
    'deals', (select coalesce(jsonb_agg(jsonb_build_object('building', b.id, 'area', b.area_id, 'no', b.no, 'name', public._building_name(b, me), 'kind', d.kind, 'from', public._shown_name(b.manager_id)) order by d.created_at), '[]'::jsonb)
      from public.land_deals d join public.land_buildings b on b.id = d.building_id where d.person_id = me and d.manager_ok and public._building_open_to(b, me) and public._floor_free(b, null) is not null),
    -- people who asked me for a floor
    'asks', (select count(*) from public.land_deals d join public.land_buildings b on b.id = d.building_id where public._building_manages(b, me) and not d.manager_ok
      and public._building_open_to(b, d.person_id) and public._floor_free(b, null) is not null),
    -- a friend is shown to a friend, also with a hidden name (as in land_area); who is blocked is no friend
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('area', x.area_id, 'no', x.no, 'id', x.owner_id, 'name', public._shown_name(x.owner_id), 'avatar', x.avatar_url) order by x.taken_at desc), '[]'::jsonb)
      from (select c.area_id, c.no, c.owner_id, c.taken_at, p.avatar_url
              from public.friendships f
              join public.land_claims c on c.owner_id = case when f.requester_id = me then f.addressee_id else f.requester_id end
              join public.profiles p on p.id = c.owner_id
             where f.status = 'accepted' and me in (f.requester_id, f.addressee_id) and not public.is_blocked_between(c.owner_id, me)
             order by c.taken_at desc limit 80) x),
    'fee', public._move_fee(me),
    'coins', coalesce((select balance from public.wallets where user_id = me), 0));
end;
$$;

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
  boss := public._building_manages(b, me);
  open_ := not live and public._building_open_to(b, me);
  if open_ then select * into d from public.land_deals x where x.building_id = b.id and x.person_id = me; end if;
  floor_ := public._floor_free(b, d.floor);
  select count(*) into people from public.land_claims where building_id = b.id;
  return jsonb_build_object('id', b.id, 'area', b.area_id, 'no', b.no, 'name', public._building_name(b, me), 'own_name', b.name, 'shape', b.shape, 'colour', b.colour, 'floors', b.floors,
    'community', (select jsonb_build_object('id', m.id, 'name', m.name, 'avatar_path', m.avatar_path) from public.communities m
                   where m.id = b.community_id and m.closed_at is null and (m.visibility = 'public' or public._cm_role(m.id, me) is not null)),
    'members_only', b.community_id is not null and public._cm_role(b.community_id, me) is null,
    'live_here', live, 'manage', boss,
    'manager_floor', (select c.floor from public.land_claims c where c.building_id = b.id and c.owner_id = b.manager_id),
    'flats', (select coalesce(jsonb_agg(public._land_person(c, me)
        || case when live then jsonb_build_object('since', c.taken_at, 'leave_at', c.leave_at, 'leave_why', c.leave_why, 'votes', (select count(*) from public.land_votes v where v.building_id = b.id and v.target_id = c.owner_id),
             'voted', exists (select 1 from public.land_votes v where v.building_id = b.id and v.target_id = c.owner_id and v.voter_id = me)) else '{}'::jsonb end order by c.floor), '[]'::jsonb)
      from public.land_claims c where c.building_id = b.id),
    -- so many votes put somebody out
    'votes_needed', people / 2 + 1,
    'open', open_, 'full', floor_ is null,
    -- the agreement card: this floor, for this price
    'offer', case when floor_ is not null then jsonb_build_object('floor', floor_, 'new', floor_ >= b.floors, 'cost', public._floor_cost(me, b.area_id, b.no)) end,
    'deal', case when d.person_id is not null then jsonb_build_object('kind', d.kind, 'ok', d.manager_ok) end,
    'deals', case when boss then (select coalesce(jsonb_agg(jsonb_build_object('person', public._person_json(x.person_id), 'kind', x.kind, 'ok', x.manager_ok, 'floor', public._floor_free(b, x.floor)) order by x.manager_ok, x.created_at), '[]'::jsonb)
      from public.land_deals x where x.building_id = b.id and public._building_open_to(b, x.person_id)) else '[]'::jsonb end,
    -- only members can live in a community's building: which of my friends are
    'club_friends', case when boss and b.community_id is not null then (select coalesce(jsonb_agg(m.user_id), '[]'::jsonb) from public.community_members m
      where m.community_id = b.community_id and m.status = 'active' and public.are_friends(me, m.user_id)) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Moving
-- ---------------------------------------------------------------------------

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
             building_id = null, floor = null, balcony = 0, leave_at = null, leave_why = null, leave_since = null where owner_id = me;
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
declare me uuid := (select auth.uid()); c public.land_claims;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  c := public._plot_of(me);
  if c.owner_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('land_take');
  delete from public.land_claims where owner_id = me;
  -- whoever had to go pays no fee for the next place
  if c.leave_at is not null then update public.land_history set come_back = true, updated_at = now() where owner_id = me; end if;
  return public.land_map();
end;
$$;

drop function if exists public.building_move_in(uuid, integer, uuid, integer);
create or replace function public.building_move_in(building uuid, at_floor integer, request uuid, expected integer, hide boolean default null) returns jsonb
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
    insert into public.land_claims (owner_id, area_id, no, style, hidden, request, building_id, floor)
    values (me, b.area_id, b.no, case when exists (select 1 from public.homes h where h.owner_id = me) then 'own' else 'cottage' end, coalesce(hide, false), request, b.id, f);
  else
    update public.land_claims set area_id = b.area_id, no = b.no, request = building_move_in.request, taken_at = now(), warned_at = null, building_id = b.id, floor = f, hidden = coalesce(hide, hidden),
           balcony = 0, leave_at = null, leave_why = null, leave_since = null where owner_id = me;
  end if;
  if cost > 0 then
    perform public._wallet_apply(me, -cost, 'store_purchase', null, 'land:' || request::text, jsonb_build_object('land', b.area_id, 'no', b.no, 'floor', f, 'request', request));
  end if;
  update public.land_buildings set floors = greatest(floors, f + 1) where id = b.id;
  insert into public.land_history (owner_id) values (me) on conflict (owner_id) do update set come_back = false, updated_at = now();
  delete from public.land_deals where person_id = me;
  for r in select x.owner_id from public.land_claims x where x.building_id = b.id and x.owner_id <> me loop
    perform public._notify(r.owner_id, 'building_joined', jsonb_build_object('friend_name', public._shown_name(me), 'building_name', public._building_name(b, r.owner_id), 'building_id', b.id), 'bjoin:' || b.id::text || ':' || request::text);
  end loop;
  return public.land_map();
end;
$$;

-- Another empty floor of the building I live in; free. A new floor on top is only for somebody new.
create or replace function public.building_floor(at_floor integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.land_claims; b public.land_buildings;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  c := public._plot_of(me);
  if c.building_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into b from public.land_buildings where id = c.building_id for update;
  if at_floor is null or at_floor not between 0 and b.floors - 1 or at_floor = c.floor then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if c.leave_at is not null then raise exception 'not_possible' using errcode = 'P0001'; end if;
  if exists (select 1 from public.land_claims x where x.building_id = b.id and x.floor = at_floor) then raise exception 'floor_taken' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  update public.land_claims set floor = at_floor, balcony = case when at_floor = 0 then 0 else balcony end where owner_id = me;
  return public.land_map();
end;
$$;

-- A building in which nobody else lives becomes my house again.
create or replace function public.building_dissolve() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.land_claims;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  c := public._plot_of(me);
  if c.building_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform 1 from public.land_buildings where id = c.building_id for update;
  if exists (select 1 from public.land_claims x where x.building_id = c.building_id and x.owner_id <> me) then raise exception 'not_possible' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  -- `_building_left` takes the building away
  update public.land_claims set building_id = null, floor = null, balcony = 0, leave_at = null, leave_why = null, leave_since = null where owner_id = me;
  return public.land_map();
end;
$$;

-- ---------------------------------------------------------------------------
-- Making and managing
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
  c := public._plot_of(me);
  if c.owner_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  if c.building_id is not null then raise exception 'in_building' using errcode = 'P0001'; end if;
  insert into public.land_buildings (area_id, no, founder_id, manager_id, name, shape, colour, community_id) values (c.area_id, c.no, me, me, nm, new_shape, new_colour, community) returning id into made;
  update public.land_claims set building_id = made, floor = 0, balcony = 0 where owner_id = me;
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
  select * into b from public.land_buildings where id = building for update;
  if not found or not public._building_manages(b, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.land_buildings set name = coalesce(nm, name), shape = coalesce(new_shape, shape), colour = coalesce(new_colour, colour) where id = building returning * into b;
  if nm is not null and b.conversation_id is not null then update public.conversations set title = nm, updated_at = now() where id = b.conversation_id; end if;
end;
$$;

-- Somebody else who lives here manages from now on.
create or replace function public.building_hand_over(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.land_claims; b public.land_buildings; x public.land_claims;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if person is null or person = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  c := public._plot_of(me);
  select * into b from public.land_buildings where id = c.building_id for update;
  if not found or not public._building_manages(b, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into x from public.land_claims where building_id = b.id and owner_id = person;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if x.leave_at is not null or public.is_blocked_between(me, person) then raise exception 'not_possible' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  update public.land_buildings set manager_id = person where id = b.id;
end;
$$;

create or replace function public.flat_look(new_balcony integer default null, new_windows integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if new_balcony not between 0 and 4 or new_windows not between 0 and 4 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('land_look');
  update public.land_claims set balcony = case when floor = 0 then 0 else coalesce(new_balcony, balcony) end, windows = coalesce(new_windows, windows) where owner_id = me and building_id is not null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._land_mine(me);
end;
$$;

create or replace function public.building_invite(building uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; f integer; had boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._land_lock();
  perform public._assert_not_restricted('social');
  select * into b from public.land_buildings where id = building;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public._building_manages(b, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if person is null or person = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- only people who know each other: friends, or members of the community the building belongs to
  if not (public.are_friends(me, person) or (b.community_id is not null and public._cm_role(b.community_id, me) is not null)) or not public._building_open_to(b, person) then
    raise exception 'not_possible' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.land_claims c where c.building_id = b.id and c.owner_id = person) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  f := public._floor_free(b, null);
  if f is null then raise exception 'building_full' using errcode = 'P0001'; end if;
  perform public._check_rate('building_deal');
  had := exists (select 1 from public.land_deals d where d.building_id = b.id and d.person_id = person and d.manager_ok);
  insert into public.land_deals (building_id, person_id, kind, floor, manager_ok) values (b.id, person, 'invite', f, true)
  on conflict (building_id, person_id) do update set manager_ok = true, created_at = now();
  if not had and public._notification_wanted(person, 'venue_invites') then
    perform public._notify(person, 'building_invite', jsonb_build_object('sender_name', public._shown_name(me), 'building_name', public._building_name(b, person), 'building_id', b.id),
      'binv:' || b.id::text || ':' || to_char(now(), 'YYYYMMDDHH24'));
  end if;
end;
$$;

create or replace function public.building_ask(building uuid, wished integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; f integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._land_lock();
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
    perform public._notify(b.manager_id, 'building_ask', jsonb_build_object('sender_name', public._shown_name(me), 'building_name', public._building_name(b, b.manager_id), 'building_id', b.id, 'user_id', me),
      'bask:' || b.id::text || ':' || me::text || ':' || to_char(now(), 'YYYYMMDD'));
  end if;
end;
$$;

create or replace function public.building_answer(building uuid, person uuid, agree boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; d public.land_deals;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._land_lock();
  if agree is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into b from public.land_buildings where id = building;
  if not found or not public._building_manages(b, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not agree then
    delete from public.land_deals where building_id = b.id and person_id = person returning * into d;
    if d.kind = 'ask' and not d.manager_ok and not public.is_blocked_between(me, person) and public._notification_wanted(person, 'venue_invites') then
      perform public._notify(person, 'building_no', jsonb_build_object('building_id', b.id), 'bno:' || b.id::text || ':' || to_char(now(), 'YYYYMMDD'));
    end if;
    return;
  end if;
  perform public._assert_not_restricted('social');
  -- somebody a neighbour has blocked meanwhile, or no floor left: no yes
  if not public._building_open_to(b, person) then raise exception 'not_possible' using errcode = 'P0001'; end if;
  if public._floor_free(b, null) is null then raise exception 'building_full' using errcode = 'P0001'; end if;
  update public.land_deals set manager_ok = true, created_at = now() where building_id = b.id and person_id = person and not manager_ok;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._notify(person, 'building_ok', jsonb_build_object('sender_name', public._shown_name(me), 'building_name', public._building_name(b, person), 'building_id', b.id),
    'bok:' || b.id::text || ':' || extract(epoch from now())::bigint::text);
end;
$$;

-- ---------------------------------------------------------------------------
-- Living together
-- ---------------------------------------------------------------------------
create or replace function public.building_vote(target uuid, out_ boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.land_claims;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if out_ is null or target is null or target = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  c := public._plot_of(me);
  if c.building_id is null or not exists (select 1 from public.land_claims x where x.owner_id = target and x.building_id = c.building_id) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('building_edit');
  if out_ then insert into public.land_votes (building_id, target_id, voter_id) values (c.building_id, target, me) on conflict do nothing;
  else delete from public.land_votes where building_id = c.building_id and target_id = target and voter_id = me; end if;
  perform public._building_settle(c.building_id);
end;
$$;

-- The same about whoever lives on a floor, also when I may not see who that is (they blocked me). `since` is what the bell panel said: never a vote about somebody
-- who has moved in there meanwhile.
create or replace function public.building_vote_at(at_floor integer, since timestamptz, out_ boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); who uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select x.owner_id into who from public.land_claims x join public.land_claims m on m.building_id = x.building_id where m.owner_id = me and x.floor = at_floor and x.taken_at = since;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public.building_vote(who, out_);
end;
$$;

create or replace function public.building_chat(title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); b public.land_buildings; cid uuid; t text := left(btrim(coalesce(title, '')), 80);
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if t = '' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  -- locked first: whoever is moving out at this moment does not stay in the group
  perform public._plot_of(me);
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

-- As before, with the lock; one pass, everything about somebody is read again before it is changed.
create or replace function public.land_sweep() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; c public.land_claims; seen timestamptz; n integer := 0;
begin
  perform public._land_lock();
  delete from public.land_deals where created_at < now() - interval '14 days';
  for r in
    select x.owner_id from public.land_claims x left join public.user_presence p on p.user_id = x.owner_id
     where x.leave_at < now() or x.warned_at is not null or greatest(x.taken_at, coalesce(p.last_seen_at, x.taken_at)) < now() - interval '90 days'
     order by x.owner_id
  loop
    c := public._plot_of(r.owner_id);
    if c.owner_id is null then continue; end if;
    seen := greatest(c.taken_at, coalesce((select p.last_seen_at from public.user_presence p where p.user_id = c.owner_id), c.taken_at));
    if c.leave_at < now() or (c.warned_at < now() - interval '14 days' and seen <= c.warned_at) then
      delete from public.land_claims where owner_id = c.owner_id;
      update public.land_history set come_back = true, updated_at = now() where owner_id = c.owner_id;
      perform public._notify(c.owner_id, 'land_freed', '{}'::jsonb, 'landfree:' || to_char(now(), 'YYYYMMDD'));
      n := n + 1;
    elsif c.warned_at is not null and seen > c.warned_at then
      update public.land_claims set warned_at = null where owner_id = c.owner_id;
    elsif c.warned_at is null and seen < now() - interval '90 days' then
      update public.land_claims set warned_at = now() where owner_id = c.owner_id;
      perform public._notify(c.owner_id, 'land_expiring', jsonb_build_object('days', 14), 'landexp:' || to_char(now(), 'YYYYMMDD'));
    end if;
  end loop;
  return n;
end;
$$;

drop function if exists public._building_name(public.land_buildings);
-- what the old rules left behind
select public._building_settle(b.id) from public.land_buildings b;

do $$
declare
  internal text[] := array['public._land_lock(text[])', 'public._plot_of(uuid)', 'public._move_fee(uuid)', 'public._land_known(public.land_claims,uuid)',
    'public._building_name(public.land_buildings,uuid)', 'public._building_manages(public.land_buildings,uuid)', 'public._building_settle(uuid)', 'public._building_left()',
    'public._building_changed()', 'public._building_member()', 'public._building_club_closed()', 'public._land_cost(uuid,text,integer)',
    'public._floor_cost(uuid,text,integer)', 'public._land_person(public.land_claims,uuid)', 'public._land_mine(uuid)', 'public._building_list(uuid)',
    'public.land_sweep()'];
  clients text[] := array['public.land_map()', 'public.land_take(text,integer,uuid,integer,boolean)', 'public.land_leave()', 'public.building_get(uuid)',
    'public.building_create(text,integer,integer,uuid)', 'public.building_change(uuid,text,integer,integer)', 'public.flat_look(integer,integer)', 'public.building_invite(uuid,uuid)',
    'public.building_ask(uuid,integer)', 'public.building_answer(uuid,uuid,boolean)', 'public.building_move_in(uuid,integer,uuid,integer,boolean)', 'public.building_floor(integer)',
    'public.building_dissolve()', 'public.building_hand_over(uuid)', 'public.building_vote(uuid,boolean)', 'public.building_vote_at(integer,timestamptz,boolean)',
    'public.building_chat(text)'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
end $$;
