-- SocialHub land: plots on the world map, who lives where, what a home looks like from outside, and knocking at a door.
--
-- Apply AFTER 20270109000000_games_wave8.sql. Idempotent, additive. To undo: supabase/rollback/20270110000000_land.down.sql
--
-- Design (docs/WORLD-MAP.md):
--   * A plot is a neighbourhood (`i1-a`) and a number. Where it lies is the app's layout (src/features/map/engine/layout.ts); the server only knows how many
--     plots there are and what they cost. A test compares the two.
--   * One plot per person. The first one in an ordinary neighbourhood is free; better places have a price, moving costs a fee. Coins go through the ledger.
--   * The home itself is the one of the homes module (`homes`): this only says where it stands and how it looks from far away. Giving up or losing a plot never
--     touches the home.
--   * Clients never touch the tables: RLS is on without policies or grants, every access is a SECURITY DEFINER function.
--   * Somebody I may not see (blocked either way, a closed profile, or a hidden name) is an unnamed house. The answer does not say which of these it is.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('land_take',  20, 3600, 'plots taken or given up per user per hour'),
  ('land_look', 120, 3600, 'changes of the outside of a home per user per hour'),
  ('home_knock', 12,  600, 'doors knocked at per user per ten minutes')
on conflict (action) do nothing;
insert into public.economy_settings (key, int_value, note) values
  ('land_move_fee', 250, 'coins for moving to another plot, on top of the price of the place')
on conflict (key) do nothing;

create table if not exists public.land_areas (
  id          text primary key check (id ~ '^i[1-9][0-9]{0,3}-[abc]$'),
  island      integer not null check (island between 1 and 9999),
  kind        text not null check (kind in ('town', 'hill', 'sea')),
  plots       integer not null check (plots between 1 and 60),
  price       integer not null check (price >= 0),
  -- plots from this number on stand in the front row
  front_from  integer,
  front_price integer check (front_price >= 0)
);
comment on table public.land_areas is 'Neighbourhoods of the world map that are open. Prices may be edited with SQL (service role); the number of plots belongs to the layout in the app.';

create table if not exists public.land_styles (
  id    text primary key check (id ~ '^[a-z]{2,20}$'),
  price integer not null check (price >= 0),
  sort  integer not null default 0
);
insert into public.land_styles (id, price, sort) values
  ('own', 0, 1), ('cottage', 0, 2), ('villa', 0, 3), ('tower', 0, 4), ('treehouse', 900, 5), ('lighthouse', 1200, 6), ('dome', 1500, 7), ('castle', 2500, 8)
on conflict (id) do nothing;
create table if not exists public.land_style_owners (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  style    text not null references public.land_styles (id),
  primary key (owner_id, style)
);

create table if not exists public.land_claims (
  owner_id     uuid primary key references public.profiles (id) on delete cascade,
  area_id      text not null references public.land_areas (id),
  no           integer not null check (no > 0),
  style        text not null default 'cottage' references public.land_styles (id),
  roof         smallint not null default 0 check (roof between 0 and 9),
  -- my name is not shown on the map to people who are not my friends
  hidden       boolean not null default false,
  -- the outline of the owner's own home (features/homes engine/mini.ts) and the version it was made of
  mini         jsonb check (mini is null or (jsonb_typeof(mini) = 'object' and octet_length(mini::text) <= 6144)),
  mini_version integer,
  request      uuid,
  taken_at     timestamptz not null default now(),
  -- told that the plot will be given to somebody else
  warned_at    timestamptz,
  unique (area_id, no)
);
-- Who had a plot before: the first one is free once.
create table if not exists public.land_history (
  owner_id   uuid primary key references public.profiles (id) on delete cascade,
  -- the plot was taken back after a long absence: the next one costs no moving fee
  come_back  boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.homes add column if not exists knock boolean not null default true;
comment on column public.homes.knock is 'May people the home is not open to knock at the door?';
create table if not exists public.home_knocks (
  owner_id    uuid not null references public.homes (owner_id) on delete cascade,
  guest_id    uuid not null references public.profiles (id) on delete cascade,
  asked_at    timestamptz not null default now(),
  let_in      boolean,
  answered_at timestamptz,
  -- how long the open door lasts
  until       timestamptz,
  primary key (owner_id, guest_id)
);
create index if not exists home_knocks_guest_idx on public.home_knocks (guest_id);

do $$
declare t text;
begin
  foreach t in array array['land_areas', 'land_styles', 'land_style_owners', 'land_claims', 'land_history', 'home_knocks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Islands
-- ---------------------------------------------------------------------------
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
select public._land_open(1);

-- The next island opens before people run out of free ground.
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

create or replace function public._land_cost(uid uuid, area text, plot integer) returns integer
language sql stable security definer set search_path = '' as $$
  select (case when a.front_from is not null and plot >= a.front_from then a.front_price else a.price end)
       + (case when exists (select 1 from public.land_history h where h.owner_id = uid and not h.come_back) then coalesce(public._setting('land_move_fee'), 0) else 0 end)
    from public.land_areas a where a.id = area and plot between 1 and a.plots;
$$;

create or replace function public._land_mine(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('area', c.area_id, 'no', c.no, 'style', c.style, 'roof', c.roof, 'hidden', c.hidden, 'mini', c.mini, 'mini_version', c.mini_version,
      'home_version', (select h.version from public.homes h where h.owner_id = uid), 'warned', c.warned_at is not null)
    from public.land_claims c where c.owner_id = uid;
$$;

create or replace function public._home_people(owner uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.home_rooms hr join public.room_participants q on q.room_id = hr.room_id
   where hr.owner_id = owner and q.left_at is null and q.last_seen_at > now() - public.room_stale_after();
$$;

-- ---------------------------------------------------------------------------
-- Reading the map: a short overview of everything, and one neighbourhood in detail when somebody comes near it
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Taking, dressing and giving up a plot
-- ---------------------------------------------------------------------------
-- `expected`: what the app showed. Paid only when the plot is really mine afterwards; the same request again is answered, not paid again.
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

-- How my home looks on the map. What is null stays.
create or replace function public.land_look(new_style text default null, new_roof integer default null, new_hidden boolean default null, new_mini jsonb default null, new_mini_version integer default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); s public.land_styles;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if new_roof is not null and new_roof not between 0 and 9 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_mini is not null and (jsonb_typeof(new_mini) <> 'object' or octet_length(new_mini::text) > 6144) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('land_look');
  if new_style is not null then
    select * into s from public.land_styles where id = new_style;
    if not found then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    if s.price > 0 and not exists (select 1 from public.land_style_owners o where o.owner_id = me and o.style = s.id) then raise exception 'not_owned' using errcode = 'P0001'; end if;
  end if;
  update public.land_claims set style = coalesce(new_style, style), roof = coalesce(new_roof, roof), hidden = coalesce(new_hidden, hidden),
         mini = coalesce(new_mini, mini), mini_version = case when new_mini is null then mini_version else new_mini_version end
   where owner_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public._land_mine(me);
end;
$$;

create or replace function public.land_style_buy(wanted text, request uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); s public.land_styles;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if request is null or expected is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  select * into s from public.land_styles where id = wanted;
  if not found or s.price = 0 then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- mine already (a second tap, a lost answer): nothing to pay
  if exists (select 1 from public.land_style_owners o where o.owner_id = me and o.style = s.id) then return public.land_map(); end if;
  if s.price <> expected then raise exception 'price_changed' using errcode = 'P0001'; end if;
  perform public._check_rate('store_purchase');
  perform public._wallet_apply(me, -s.price, 'store_purchase', null, 'landstyle:' || s.id, jsonb_build_object('land_style', s.id, 'request', request));
  insert into public.land_style_owners (owner_id, style) values (me, s.id);
  return public.land_map();
end;
$$;

-- ---------------------------------------------------------------------------
-- Knocking
-- ---------------------------------------------------------------------------
-- As before (20270108000000_homes.sql), and for whom the owner opened the door after a knock, while that lasts.
create or replace function public._home_open_to(owner uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and (owner = uid or exists (
    select 1 from public.homes h
     where h.owner_id = owner and not public.is_blocked_between(owner, uid)
       and (h.access = 'public' or (h.access = 'friends' and public.are_friends(owner, uid))
            or exists (select 1 from public.home_knocks k where k.owner_id = owner and k.guest_id = uid and k.let_in and k.until > now()))));
$$;
create or replace function public._home_json(h public.homes, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owner_id', h.owner_id, 'owner_name', coalesce(nullif(btrim(p.display_name), ''), p.username), 'name', h.name,
    'access', h.access, 'guest_use', h.guest_use, 'version', h.version, 'doc', h.doc, 'state', h.state, 'updated_at', h.updated_at,
    'can_edit', h.owner_id = uid, 'can_use', h.owner_id = uid or h.guest_use, 'knock', h.knock)
  from public.profiles p where p.id = h.owner_id;
$$;

-- Closing the home takes back every door opened after a knock.
create or replace function public._home_knocks_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.access is distinct from old.access then delete from public.home_knocks where owner_id = new.owner_id and let_in; end if;
  return new;
end;
$$;
drop trigger if exists homes_knocks_end on public.homes;
create trigger homes_knocks_end before update of access on public.homes for each row execute function public._home_knocks_end();

create or replace function public.home_knock_setting(allowed boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if allowed is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.homes set knock = allowed where owner_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return allowed;
end;
$$;

-- open: go in; waiting: the owner has been asked; refused: not now (for an hour); none: nobody asked, or the knock faded away.
create or replace function public.home_knock_state(owner uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 'none'
    when owner <> (select auth.uid()) and exists (select 1 from public.homes h where h.owner_id = owner) and public._home_visible(owner, (select auth.uid())) then 'open'
    else coalesce((select case when k.let_in is null and k.asked_at > now() - interval '10 minutes' then 'waiting'
                               when not k.let_in and k.answered_at > now() - interval '1 hour' then 'refused' end
                     from public.home_knocks k where k.owner_id = owner and k.guest_id = (select auth.uid())), 'none') end;
$$;

create or replace function public.home_knock(owner uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); h public.homes; st text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if owner is null or owner = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  st := public.home_knock_state(owner);
  if st <> 'none' then return st; end if;
  select * into h from public.homes where owner_id = owner;
  -- a home that is not there, one without knocking and one of somebody who blocked me sound the same
  if not found or not h.knock or public.is_blocked_between(owner, me) then raise exception 'home_closed' using errcode = 'P0001'; end if;
  perform public._check_rate('home_knock');
  insert into public.home_knocks (owner_id, guest_id) values (owner, me)
  on conflict (owner_id, guest_id) do update set asked_at = now(), let_in = null, answered_at = null, until = null;
  if public._notification_wanted(owner, 'venue_invites') then
    perform public._notify(owner, 'home_knock', jsonb_build_object('sender_name', public._shown_name(me), 'user_id', me),
      'homeknock:' || me::text || ':' || floor(extract(epoch from now()) / 600)::text);
  end if;
  return 'waiting';
end;
$$;

-- Who stands at my door.
create or replace function public.home_knocks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._person_json(k.guest_id) || jsonb_build_object('asked_at', k.asked_at) order by k.asked_at)
    from public.home_knocks k where k.owner_id = me and k.let_in is null and k.asked_at > now() - interval '10 minutes' and not public.is_blocked_between(me, k.guest_id)), '[]'::jsonb);
end;
$$;

create or replace function public.home_answer(guest uuid, open_door boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); k public.home_knocks;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if open_door is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.home_knocks set let_in = open_door, answered_at = now(), until = case when open_door then now() + interval '2 hours' end
   where owner_id = me and guest_id = guest and let_in is null and asked_at > now() - interval '30 minutes' and not public.is_blocked_between(me, guest) returning * into k;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if open_door then
    perform public._notify(guest, 'home_door_open', jsonb_build_object('friend_name', public._shown_name(me), 'user_id', me), 'homedoor:' || me::text || ':' || floor(extract(epoch from k.asked_at))::text);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Land of people who no longer come: told after 90 days, free again 14 days later. The home itself is kept.
-- ---------------------------------------------------------------------------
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
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('socialhub-land-sweep', '17 2 * * *', 'select public.land_sweep()');
  end if;
end $$;

do $$
declare
  internal text[] := array['public._land_open(integer)', 'public._land_grow()', 'public._land_cost(uuid,text,integer)', 'public._land_mine(uuid)', 'public._home_people(uuid)',
    'public._home_open_to(uuid,uuid)', 'public._home_json(public.homes,uuid)', 'public._home_knocks_end()', 'public.land_sweep()'];
  clients text[] := array['public.land_map()', 'public.land_area(text)', 'public.land_take(text,integer,uuid,integer,boolean)', 'public.land_leave()',
    'public.land_look(text,integer,boolean,jsonb,integer)', 'public.land_style_buy(text,uuid,integer)', 'public.home_knock_setting(boolean)', 'public.home_knock_state(uuid)',
    'public.home_knock(uuid)', 'public.home_knocks()', 'public.home_answer(uuid,boolean)'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
end $$;
