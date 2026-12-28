-- Catpa: two rules about leaving an apartment building, decided by the owner on 2026-12-28 (docs/WORLD-MAP.md, "Apartment buildings").
--
-- Apply AFTER 20270223000000_moving.sql. Idempotent. To undo: supabase/rollback/20270224000000_leaving.down.sql
--
--   * Whoever leaves a community of their own accord pays the moving fee for their next place like everybody else. Whoever is taken out or banned does not.
--   * A manager who has to leave hands over at once, not after the 14 days: to the neighbour who has lived there longest and stays.

-- The same moment as `leave_since` when the person left the community themselves. It counts only for that one leaving, so nobody has to clear it.
alter table public.land_claims add column if not exists leave_own timestamptz;

create or replace function public._leaves_own(c public.land_claims) returns boolean
language sql immutable security definer set search_path = '' as $$
  select coalesce(c.leave_at is not null and c.leave_why = 'club' and c.leave_own = c.leave_since, false);
$$;

create or replace function public._move_fee(uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.land_history h where h.owner_id = uid and not h.come_back)
               and not exists (select 1 from public.land_claims c where c.owner_id = uid and c.leave_at is not null and not public._leaves_own(c))
    then coalesce(public._setting('land_move_fee'), 0) else 0 end;
$$;

create or replace function public._land_mine(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('area', c.area_id, 'no', c.no, 'style', c.style, 'roof', c.roof, 'hidden', c.hidden, 'mini', c.mini, 'mini_version', c.mini_version,
      'home_version', (select h.version from public.homes h where h.owner_id = uid), 'warned', c.warned_at is not null,
      'building', c.building_id, 'floor', c.floor, 'balcony', c.balcony, 'windows', c.windows, 'leave_at', c.leave_at, 'leave_why', c.leave_why, 'leave_own', public._leaves_own(c))
    from public.land_claims c where c.owner_id = uid;
$$;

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
  -- a manager who has to leave does not decide any more: at once the one who has lived here longest among those who stay
  if exists (select 1 from public.land_claims c where c.owner_id = b.manager_id and c.leave_at is not null) then
    select c.owner_id into heir from public.land_claims c
     where c.building_id = b.id and c.leave_at is null and (b.community_id is null or public._cm_role(b.community_id, c.owner_id) is not null)
     order by c.taken_at, c.floor limit 1;
    if heir is not null then update public.land_buildings set manager_id = heir where id = b.id; end if;
  end if;
end;
$$;

create or replace function public._building_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.community_members; r record; stayed boolean;
begin
  m := case when tg_op = 'DELETE' then old else new end;
  -- an account that is being deleted: `_building_left` does the rest
  if not exists (select 1 from auth.users u where u.id = m.user_id) then return null; end if;
  if not exists (select 1 from public.land_buildings b where b.community_id = m.community_id) then return null; end if;
  perform public._land_lock();
  for r in select b.id from public.land_buildings b join public.land_claims c on c.building_id = b.id where b.community_id = m.community_id and c.owner_id = m.user_id loop
    select c.leave_at is null into stayed from public.land_claims c where c.owner_id = m.user_id;
    perform public._building_settle(r.id);
    -- who left of their own accord; not somebody whose neighbours had voted before
    if stayed and tg_op = 'DELETE' and (select auth.uid()) = m.user_id then
      update public.land_claims set leave_own = leave_since where owner_id = m.user_id and leave_why = 'club';
    end if;
  end loop;
  return null;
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
  if c.leave_at is not null and not public._leaves_own(c) then update public.land_history set come_back = true, updated_at = now() where owner_id = me; end if;
  return public.land_map();
end;
$$;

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
      if c.leave_at < now() and public._leaves_own(c) then
        perform public._notify(c.owner_id, 'building_left', '{}'::jsonb, 'bleft:' || to_char(now(), 'YYYYMMDD'));
      else
        update public.land_history set come_back = true, updated_at = now() where owner_id = c.owner_id;
        perform public._notify(c.owner_id, 'land_freed', '{}'::jsonb, 'landfree:' || to_char(now(), 'YYYYMMDD'));
      end if;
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

revoke execute on function public._leaves_own(public.land_claims) from public, anon, authenticated;
revoke execute on function public._move_fee(uuid) from public, anon, authenticated;
revoke execute on function public._land_mine(uuid) from public, anon, authenticated;
revoke execute on function public._building_settle(uuid) from public, anon, authenticated;
revoke execute on function public._building_member() from public, anon, authenticated;
revoke execute on function public.land_sweep() from public, anon, authenticated;
revoke execute on function public.land_leave() from public, anon;
grant execute on function public.land_leave() to authenticated;

-- managers who are already on their way out
select public._building_settle(b.id) from public.land_buildings b;
