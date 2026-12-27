-- Weddings and the boutique (docs/PLACES.md section 7).
--  * Boutique: some garments cost coins. `wardrobe` says who owns what; a look with a garment that was not bought is not saved. What was free stays free.
--  * Two friends whose bond (points of the matches they played together) is high enough can get engaged: one proposes with a ring, the other answers.
--    A ring that is declined, taken back or not answered for a week comes back in coins.
--  * The couple books the hall, asks two witnesses and invites guests; each must own and wear wedding clothes. The ceremony runs step by step on the server's
--    clock: everybody in the room sees the same moment. "No" ends it kindly.
--  * Marriage is a game between friends, without any legal meaning: one badge on the profile. Either may end it at any time; ending the friendship or blocking ends it too.
-- Nothing is written by clients. No free text. Safe to run twice. Rollback: supabase/rollback/20270217000000_weddings.down.sql

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('wedding_propose', 5, 86400, 'marriage proposals per user per day'),
  ('wedding_action', 40, 60, 'wedding planning, ceremony and gifts per user per minute')
on conflict (action) do nothing;

-- ------------------------------------------------------------------ boutique
insert into public.place_prices (id, price, note) values
  ('wear_female_top_bridal_gown', 500, 'boutique'),
  ('wear_female_top_pearl_gown', 420, 'boutique'),
  ('wear_female_top_champagne_gown', 300, 'boutique'),
  ('wear_female_top_rose_gown', 380, 'boutique'),
  ('wear_female_top_emerald_gown', 260, 'boutique'),
  ('wear_female_top_midnight_gown', 360, 'boutique'),
  ('wear_female_top_black_blazer', 140, 'boutique'),
  ('wear_female_shoes_bridal_flats', 80, 'boutique'),
  ('wear_male_top_black_tuxedo', 420, 'boutique'),
  ('wear_male_top_wine_tuxedo', 420, 'boutique'),
  ('wear_male_top_groom_suit', 300, 'boutique'),
  ('wear_male_top_emerald_tuxedo', 360, 'boutique'),
  ('wear_male_bottom_black_dress_trousers', 90, 'boutique'),
  ('wear_male_shoes_white_oxfords', 80, 'boutique'),
  ('ring_silver', 150, 'a silver ring'), ('ring_gold', 400, 'a gold ring'), ('ring_diamond', 900, 'a ring with a diamond'),
  ('wedding_hall', 200, 'the wedding hall for two hours'),
  ('gift_flowers', 20, 'a bunch of flowers for the couple'), ('gift_gold', 40, 'a gold coin to pin on'), ('gift_bracelet', 120, 'a gold bracelet')
on conflict (id) do nothing;

create table if not exists public.wardrobe_items (
  item    text primary key,
  wedding boolean not null default false
);
insert into public.wardrobe_items (item, wedding) values
  ('female_top_bridal_gown', true),
  ('female_top_pearl_gown', true),
  ('female_top_champagne_gown', true),
  ('female_top_rose_gown', false),
  ('female_top_emerald_gown', false),
  ('female_top_midnight_gown', false),
  ('female_top_black_blazer', false),
  ('female_shoes_bridal_flats', false),
  ('male_top_black_tuxedo', true),
  ('male_top_wine_tuxedo', true),
  ('male_top_groom_suit', true),
  ('male_top_emerald_tuxedo', false),
  ('male_bottom_black_dress_trousers', false),
  ('male_shoes_white_oxfords', false)
on conflict (item) do update set wedding = excluded.wedding;
create table if not exists public.wardrobe (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  item      text not null references public.wardrobe_items(item),
  bought_at timestamptz not null default now(),
  primary key (user_id, item)
);
alter table public.wardrobe_items enable row level security;
alter table public.wardrobe enable row level security;
revoke all on public.wardrobe_items, public.wardrobe from anon, authenticated;

create or replace function public.wardrobe_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owned', (select coalesce(jsonb_agg(w.item order by w.bought_at), '[]'::jsonb) from public.wardrobe w where w.user_id = (select auth.uid())),
    'prices', (select coalesce(jsonb_object_agg(i.item, p.price), '{}'::jsonb) from public.wardrobe_items i join public.place_prices p on p.id = 'wear_' || i.item))
  where (select auth.uid()) is not null;
$$;

create or replace function public.wardrobe_buy(garment text, request uuid, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if request is null or not exists (select 1 from public.wardrobe_items i where i.item = garment) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  if not exists (select 1 from public.wardrobe w where w.user_id = me and w.item = garment) then
    perform public._place_pay(me, 'wear_' || garment, expected, 'wear:' || garment, jsonb_build_object('item', garment));
    insert into public.wardrobe (user_id, item) values (me, garment) on conflict do nothing;
  end if;
  return public.wardrobe_mine();
end;
$$;

-- A look is saved only with garments that are free or bought. What somebody already wears is never taken off them.
create or replace function public._wardrobe_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s text; worn text;
begin
  if new.creator_config is null or jsonb_typeof(new.creator_config) <> 'object' then return new; end if;
  foreach s in array array['top', 'bottom', 'shoes', 'hair'] loop
    worn := new.creator_config ->> s;
    if worn is null or (tg_op = 'UPDATE' and old.creator_config ->> s is not distinct from worn) then continue; end if;
    if exists (select 1 from public.wardrobe_items i where i.item = worn) and not exists (select 1 from public.wardrobe w where w.user_id = new.user_id and w.item = worn) then
      raise exception 'garment_not_owned' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists avatars_wardrobe on public.avatars;
create trigger avatars_wardrobe before insert or update of creator_config on public.avatars for each row execute function public._wardrobe_check();

create or replace function public._wears_wedding(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.avatars a join public.wardrobe_items i on i.item = a.creator_config ->> 'top' and i.wedding
                   join public.wardrobe w on w.user_id = a.user_id and w.item = i.item where a.user_id = uid);
$$;

-- ------------------------------------------------------------------ couples
create table if not exists public.proposals (
  id          uuid primary key,
  from_id     uuid not null references public.profiles(id) on delete cascade,
  to_id       uuid not null references public.profiles(id) on delete cascade,
  ring        text not null,
  paid        integer not null default 0,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'expired')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists proposals_one_open on public.proposals (from_id) where status = 'pending';
create index if not exists proposals_to on public.proposals (to_id) where status = 'pending';
create table if not exists public.couples (
  id         uuid primary key default gen_random_uuid(),
  a          uuid not null references public.profiles(id) on delete cascade,
  b          uuid not null references public.profiles(id) on delete cascade,
  ring       text not null,
  status     text not null default 'engaged' check (status in ('engaged', 'married', 'ended')),
  engaged_at timestamptz not null default now(),
  married_at timestamptz,
  ended_at   timestamptz
);
create index if not exists couples_a on public.couples (a);
create index if not exists couples_b on public.couples (b);
-- one living couple per person: the primary key says so
create table if not exists public.couple_members (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade
);
create index if not exists couple_members_couple on public.couple_members (couple_id);
create table if not exists public.weddings (
  id           uuid primary key,
  couple_id    uuid not null references public.couples(id) on delete cascade,
  planner      uuid not null references public.profiles(id) on delete cascade,
  paid         integer not null default 0,
  starts_at    timestamptz not null,
  witness_1    uuid references public.profiles(id) on delete set null,
  witness_2    uuid references public.profiles(id) on delete set null,
  access       text not null default 'friends' check (access in ('invite', 'friends', 'public')),
  room_id      uuid references public.virtual_rooms(id) on delete set null,
  status       text not null default 'planned' check (status in ('planned', 'open', 'done', 'cancelled')),
  step         text not null default 'gather',
  step_at      timestamptz not null default now(),
  signed_1     boolean not null default false,
  signed_2     boolean not null default false,
  bouquet_to   uuid references public.profiles(id) on delete set null,
  guests       integer not null default 0,
  created_at   timestamptz not null default now()
);
create unique index if not exists weddings_one_open on public.weddings (couple_id) where status in ('planned', 'open');
create index if not exists weddings_room on public.weddings (room_id);
create index if not exists weddings_public on public.weddings (starts_at) where status in ('planned', 'open') and access = 'public';
create table if not exists public.wedding_guests (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  primary key (wedding_id, user_id)
);
create index if not exists wedding_guests_user on public.wedding_guests (user_id);
create table if not exists public.wedding_gifts (
  id         uuid primary key,
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  from_id    uuid references public.profiles(id) on delete set null,
  item       text not null,
  created_at timestamptz not null default now()
);
create index if not exists wedding_gifts_wedding on public.wedding_gifts (wedding_id);
do $$ declare t text; begin
  foreach t in array array['proposals', 'couples', 'couple_members', 'weddings', 'wedding_guests', 'wedding_gifts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- The bond two people need: "Can Dost" (games/engine/bond.ts).
create or replace function public._wedding_need() returns integer language sql immutable set search_path = '' as $$ select 200 $$;
create or replace function public._bond_total(x uuid, y uuid) returns integer
language sql stable security definer set search_path = '' as $$ select coalesce(sum(m.points), 0)::integer from public._bond_matches(x, y) m; $$;

create or replace function public._couple_lock(x uuid, y uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('couple:' || least(x, y)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('couple:' || greatest(x, y)::text, 0));
end;
$$;

-- A proposal that led to nothing: the ring comes back.
create or replace function public._proposal_close(pid uuid, how text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.proposals;
begin
  update public.proposals set status = how, answered_at = now() where id = pid and status = 'pending' returning * into p;
  -- (not for somebody whose account is just being deleted)
  if found and p.paid > 0 and exists (select 1 from auth.users u where u.id = p.from_id) then
    perform public._wallet_apply(p.from_id, p.paid, 'store_purchase', null, 'ringback:' || pid::text, jsonb_build_object('place', p.ring, 'back', true));
  end if;
end;
$$;

create or replace function public._wedding_me(act text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate(act);
  return me;
end;
$$;

-- Friends one could marry: how far the bond is, and whether they are free.
create or replace function public.wedding_friends() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('person', public._person_json(x.other), 'points', x.points, 'taken', x.taken) order by x.taken, x.points desc), '[]'::jsonb)
  from (
    select f.other, public._bond_total((select auth.uid()), f.other) as points, exists (select 1 from public.couple_members m where m.user_id = f.other) as taken
      from (select case when r.requester_id = (select auth.uid()) then r.addressee_id else r.requester_id end as other
              from public.friendships r where r.status = 'accepted' and (select auth.uid()) in (r.requester_id, r.addressee_id)) f
     where not public.is_blocked_between((select auth.uid()), f.other)
  ) x;
$$;

create or replace function public.wedding_propose(target uuid, ring text, request uuid, expected integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); cost integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if request is null or target is null or target = me or ring not in ('ring_silver', 'ring_gold', 'ring_diamond') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  if exists (select 1 from public.proposals p where p.id = request and p.from_id = me) then return; end if;
  if public.is_blocked_between(me, target) or not public.are_friends(me, target) then raise exception 'not_friends' using errcode = 'P0001'; end if;
  perform public._couple_lock(me, target);
  if exists (select 1 from public.couple_members m where m.user_id = me) then raise exception 'already_couple' using errcode = 'P0001'; end if;
  if exists (select 1 from public.couple_members m where m.user_id = target) then raise exception 'partner_taken' using errcode = 'P0001'; end if;
  if exists (select 1 from public.proposals p where p.status = 'pending' and p.from_id = me) then raise exception 'proposal_open' using errcode = 'P0001'; end if;
  if exists (select 1 from public.proposals p where p.status = 'pending' and p.from_id = target and p.to_id = me) then raise exception 'proposal_waiting' using errcode = 'P0001'; end if;
  if public._bond_total(me, target) < public._wedding_need() then raise exception 'bond_too_low' using errcode = 'P0001'; end if;
  perform public._check_rate('wedding_propose');
  select p.price into cost from public.place_prices p where p.id = ring;
  perform public._place_pay(me, ring, expected, 'ring:' || request::text, jsonb_build_object('to', target));
  insert into public.proposals (id, from_id, to_id, ring, paid) values (request, me, target, ring, cost);
  perform public._notify(target, 'wedding_proposal', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me, 'proposal_id', request, 'ring', ring), 'proposal:' || request::text);
end;
$$;

create or replace function public.wedding_answer(proposal uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._wedding_me('wedding_action'); p public.proposals; cid uuid; o record;
begin
  select * into p from public.proposals x where x.id = proposal and me in (x.from_id, x.to_id);
  if not found or p.status <> 'pending' then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._couple_lock(p.from_id, p.to_id);
  if p.from_id = me then
    if yes then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    perform public._proposal_close(proposal, 'withdrawn');
    return;
  end if;
  if not yes then
    perform public._proposal_close(proposal, 'declined');
    perform public._notify(p.from_id, 'wedding_declined', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me), 'declined:' || proposal::text);
    return;
  end if;
  if not public.are_friends(me, p.from_id) or public.is_blocked_between(me, p.from_id) then raise exception 'not_friends' using errcode = 'P0001'; end if;
  if exists (select 1 from public.couple_members m where m.user_id = me) then raise exception 'already_couple' using errcode = 'P0001'; end if;
  if exists (select 1 from public.couple_members m where m.user_id = p.from_id) then raise exception 'partner_taken' using errcode = 'P0001'; end if;
  update public.proposals set status = 'accepted', answered_at = now() where id = proposal and status = 'pending';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.couples (a, b, ring) values (p.from_id, me, p.ring) returning id into cid;
  insert into public.couple_members (user_id, couple_id) values (p.from_id, cid), (me, cid);
  for o in select x.id from public.proposals x where x.status = 'pending' and (x.from_id in (me, p.from_id) or x.to_id in (me, p.from_id)) loop
    perform public._proposal_close(o.id, 'withdrawn');
  end loop;
  perform public._notify(p.from_id, 'wedding_accepted', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me), 'accepted:' || proposal::text);
end;
$$;

create or replace function public._couple_end(cid uuid, by_ uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.couples; w public.weddings;
begin
  update public.couples set status = 'ended', ended_at = now() where id = cid and status <> 'ended' returning * into c;
  if not found then return; end if;
  delete from public.couple_members where couple_id = cid;
  for w in update public.weddings set status = 'cancelled' where couple_id = cid and status in ('planned', 'open') returning * loop
    if w.paid > 0 and exists (select 1 from auth.users u where u.id = w.planner) then
      perform public._wallet_apply(w.planner, w.paid, 'store_purchase', null, 'hallback:' || w.id::text, '{"place": "wedding_hall", "back": true}'::jsonb);
    end if;
    if w.room_id is not null then perform public._shut_room(w.room_id); end if;
  end loop;
  if by_ is not null then
    perform public._notify(case when c.a = by_ then c.b else c.a end, case when c.married_at is null then 'wedding_engagement_ended' else 'wedding_ended' end, jsonb_build_object('sender_name', public._shown_name(by_), 'actor_id', by_), 'ended:' || cid::text);
  end if;
end;
$$;

create or replace function public.wedding_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._wedding_me('wedding_action'); cid uuid;
begin
  select m.couple_id into cid from public.couple_members m where m.user_id = me;
  if cid is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._couple_end(cid, me);
end;
$$;

-- No friends any more (removed, or blocked: that ends the friendship too): no couple any more either, without a word to the other.
create or replace function public._couple_unfriended() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select c.id from public.couples c where c.status <> 'ended' and ((c.a = old.requester_id and c.b = old.addressee_id) or (c.a = old.addressee_id and c.b = old.requester_id)) loop
    perform public._couple_end(r.id, null);
  end loop;
  for r in select p.id from public.proposals p where p.status = 'pending' and ((p.from_id = old.requester_id and p.to_id = old.addressee_id) or (p.from_id = old.addressee_id and p.to_id = old.requester_id)) loop
    perform public._proposal_close(r.id, 'withdrawn');
  end loop;
  return null;
end;
$$;
drop trigger if exists friendships_couple on public.friendships;
create trigger friendships_couple after delete on public.friendships for each row execute function public._couple_unfriended();

-- The other account was deleted: what was paid for it comes back (the same keys as above, so never twice).
create or replace function public._wedding_refund() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old); who uuid; paid integer := (to_jsonb(old) ->> 'paid')::integer;
begin
  who := coalesce(o ->> 'from_id', o ->> 'planner')::uuid;
  if paid > 0 and o ->> 'status' in ('pending', 'planned') and exists (select 1 from auth.users u where u.id = who) then
    perform public._wallet_apply(who, paid, 'store_purchase', null, case when o ? 'ring' then 'ringback:' else 'hallback:' end || (o ->> 'id'), jsonb_build_object('place', coalesce(o ->> 'ring', 'wedding_hall'), 'back', true));
  end if;
  return null;
end;
$$;
drop trigger if exists proposals_refund on public.proposals;
create trigger proposals_refund after delete on public.proposals for each row execute function public._wedding_refund();
drop trigger if exists weddings_refund on public.weddings;
create trigger weddings_refund after delete on public.weddings for each row execute function public._wedding_refund();

-- ------------------------------------------------------------------ planning
create or replace function public._wedding_known(w public.weddings, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.couples c where c.id = w.couple_id and (uid in (c.a, c.b)
      or (not public.is_blocked_between(uid, c.a) and not public.is_blocked_between(uid, c.b)
          and (uid in (w.witness_1, w.witness_2) or w.access = 'public' or exists (select 1 from public.wedding_guests g where g.wedding_id = w.id and g.user_id = uid)
               or (w.access = 'friends' and (public.are_friends(uid, c.a) or public.are_friends(uid, c.b)))))));
$$;

create or replace function public.wedding_plan(starts timestamptz, witness_a uuid, witness_b uuid, access_mode text, invited uuid[], request uuid, expected integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._wedding_me('wedding_action'); c public.couples; w public.weddings; g uuid; cost integer; fresh boolean := false; people uuid[];
begin
  select x.* into c from public.couples x join public.couple_members m on m.couple_id = x.id where m.user_id = me for update of x;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.status <> 'engaged' then raise exception 'already_couple' using errcode = 'P0001'; end if;
  if request is null or access_mode is null or access_mode not in ('invite', 'friends', 'public') or starts is null or starts < now() - interval '5 minutes' or starts > now() + interval '30 days'
     or coalesce(array_length(invited, 1), 0) > 60 then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  if witness_a is null or witness_b is null or witness_a = witness_b then raise exception 'witness_missing' using errcode = 'P0001'; end if;
  people := array(select distinct u from unnest(coalesce(invited, '{}'::uuid[]) || witness_a || witness_b) u where u not in (c.a, c.b));
  if witness_a in (c.a, c.b) or witness_b in (c.a, c.b) then raise exception 'witness_missing' using errcode = 'P0001'; end if;
  foreach g in array people loop
    if not (public.are_friends(g, c.a) or public.are_friends(g, c.b)) or public.is_blocked_between(g, c.a) or public.is_blocked_between(g, c.b) then
      raise exception 'not_friends' using errcode = 'P0001';
    end if;
  end loop;
  select * into w from public.weddings x where x.couple_id = c.id and x.status in ('planned', 'open') for update;
  if not found then
    select p.price into cost from public.place_prices p where p.id = 'wedding_hall';
    perform public._place_pay(me, 'wedding_hall', expected, 'hall:' || request::text, jsonb_build_object('couple', c.id));
    insert into public.weddings (id, couple_id, planner, paid, starts_at, witness_1, witness_2, access) values (request, c.id, me, cost, starts, witness_a, witness_b, access_mode) returning * into w;
    fresh := true;
  else
    -- while a hall is open its people are in it: the date stands
    if w.status = 'open' and exists (select 1 from public.virtual_rooms v where v.id = w.room_id and v.status <> 'closed') then raise exception 'wedding_running' using errcode = 'P0001'; end if;
    update public.weddings set starts_at = starts, witness_1 = witness_a, witness_2 = witness_b, access = access_mode, status = 'planned', room_id = null, step = 'gather', step_at = now(), signed_1 = false, signed_2 = false
     where id = w.id returning * into w;
  end if;
  delete from public.wedding_guests where wedding_id = w.id and not (user_id = any (people));
  insert into public.wedding_guests (wedding_id, user_id) select w.id, u from unnest(people) u on conflict do nothing;
  perform public._notify(case when c.a = me then c.b else c.a end, 'wedding_planned', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me, 'wedding_id', w.id, 'starts_at', w.starts_at), 'wplan:' || w.id::text || ':' || extract(epoch from w.starts_at)::bigint);
  foreach g in array people loop
    perform public._notify(g, case when g in (witness_a, witness_b) then 'wedding_witness' else 'wedding_invite' end,
      jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me, 'partner_id', case when c.a = me then c.b else c.a end, 'partner', public._shown_name(case when c.a = me then c.b else c.a end),
                         'wedding_id', w.id, 'starts_at', w.starts_at), 'winv:' || w.id::text || ':' || extract(epoch from w.starts_at)::bigint);
  end loop;
end;
$$;

create or replace function public._wedding_card(w public.weddings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', w.id, 'a', public._person_json(c.a), 'b', public._person_json(c.b), 'ring', c.ring, 'starts_at', w.starts_at, 'access', w.access, 'status', w.status, 'step', w.step,
    'witnesses', jsonb_build_array(public._person_json(w.witness_1), public._person_json(w.witness_2)),
    -- also after the "yes": the dance and the party belong to the wedding, and who left may come back
    'open', w.status in ('open', 'done') and exists (select 1 from public.virtual_rooms v where v.id = w.room_id and v.status <> 'closed'),
    'people', (select count(*) from public.room_participants p where p.room_id = w.room_id and p.left_at is null))
  from public.couples c where c.id = w.couple_id;
$$;

-- Everything the wedding page shows.
create or replace function public.wedding_home() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.couples; w public.weddings; o record; months integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  for o in select p.id from public.proposals p where p.status = 'pending' and me in (p.from_id, p.to_id) and p.created_at < now() - interval '7 days' loop
    perform public._proposal_close(o.id, 'expired');
  end loop;
  select x.* into c from public.couples x join public.couple_members m on m.couple_id = x.id where m.user_id = me;
  if c.id is not null then
    select * into w from public.weddings x where x.couple_id = c.id and x.status <> 'cancelled' order by x.created_at desc limit 1;
    if c.status = 'married' and extract(day from c.married_at at time zone 'Europe/Istanbul') = extract(day from now() at time zone 'Europe/Istanbul') then
      months := (extract(year from age(now(), c.married_at)) * 12 + extract(month from age(now(), c.married_at)))::integer;
      if months > 0 then
        perform public._notify(me, 'wedding_anniversary', jsonb_build_object('sender_name', public._shown_name(case when c.a = me then c.b else c.a end), 'actor_id', case when c.a = me then c.b else c.a end, 'months', months), 'wann:' || c.id::text || ':' || months);
      end if;
    end if;
  end if;
  return jsonb_build_object('now', now(), 'need', public._wedding_need(),
    'dressed', public._wears_wedding(me),
    'couple', case when c.id is not null then jsonb_build_object('id', c.id, 'status', c.status, 'ring', c.ring, 'partner', public._person_json(case when c.a = me then c.b else c.a end),
       'partner_dressed', public._wears_wedding(case when c.a = me then c.b else c.a end), 'engaged_at', c.engaged_at, 'married_at', c.married_at) end,
    'wedding', case when w.id is not null then public._wedding_card(w) || jsonb_build_object('paid', true, 'guests', (select coalesce(jsonb_agg(g.user_id), '[]'::jsonb) from public.wedding_guests g where g.wedding_id = w.id),
       'came', w.guests, 'gifts', (select coalesce(jsonb_object_agg(x.item, x.n), '{}'::jsonb) from (select g.item, count(*) as n from public.wedding_gifts g where g.wedding_id = w.id group by g.item) x)) end,
    'asked_me', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'person', public._person_json(p.from_id), 'ring', p.ring, 'at', p.created_at) order by p.created_at), '[]'::jsonb)
                   from public.proposals p where p.to_id = me and p.status = 'pending'),
    'asked', (select jsonb_build_object('id', p.id, 'person', public._person_json(p.to_id), 'ring', p.ring, 'at', p.created_at) from public.proposals p where p.from_id = me and p.status = 'pending'),
    'invitations', (select coalesce(jsonb_agg(public._wedding_card(x) order by x.starts_at), '[]'::jsonb) from (
        select z.* from public.weddings z where (z.status in ('planned', 'open') or (z.status = 'done' and exists (select 1 from public.virtual_rooms v where v.id = z.room_id and v.status <> 'closed'))) and z.starts_at > now() - interval '3 hours' and z.couple_id is distinct from c.id
          and (exists (select 1 from public.wedding_guests g where g.wedding_id = z.id and g.user_id = me) or (z.access <> 'invite' and z.starts_at < now() + interval '1 day'))
          and public._wedding_known(z, me) order by z.starts_at limit 30) x));
end;
$$;

-- What the profile shows: with whom, since when. Nobody sees it who may not see one of the two.
create or replace function public.couple_of(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', c.status, 'ring', c.ring, 'partner', public._person_json(case when c.a = target then c.b else c.a end), 'since', coalesce(c.married_at, c.engaged_at))
    from public.couple_members m join public.couples c on c.id = m.couple_id
   where m.user_id = target and (select auth.uid()) is not null
     and not public.is_blocked_between((select auth.uid()), c.a) and not public.is_blocked_between((select auth.uid()), c.b);
$$;

-- ------------------------------------------------------------------ the hall
create or replace function public.wedding_enter(wedding uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._wedding_me('wedding_action'); w public.weddings; c public.couples; rid uuid; g uuid;
begin
  select * into w from public.weddings x where x.id = wedding for update;
  if not found or w.status = 'cancelled' or not public._wedding_known(w, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.couples x where x.id = w.couple_id;
  if not exists (select 1 from public.virtual_rooms v where v.id = w.room_id and v.status <> 'closed') then
    if w.status = 'done' then raise exception 'room_closed' using errcode = 'P0001'; end if;
    if me not in (c.a, c.b) then raise exception 'wedding_not_open' using errcode = 'P0001'; end if;
    if now() < w.starts_at - interval '15 minutes' then raise exception 'wedding_early' using errcode = 'P0001'; end if;
    insert into public.virtual_rooms (venue_id, name, host_id, owner_id, max_capacity, access, kind, expires_at, request)
    values ('wedding-registry-office', left(public._shown_name(c.a), 27) || ' & ' || left(public._shown_name(c.b), 27),
            me, me, 60, 'invite', 'wedding', greatest(now(), w.starts_at) + interval '2 hours', gen_random_uuid())
    returning id into rid;
    update public.weddings set room_id = rid, status = 'open', step = 'gather', step_at = now(), signed_1 = false, signed_2 = false where id = w.id returning * into w;
    for g in select x.user_id from public.wedding_guests x where x.wedding_id = w.id union select case when c.a = me then c.b else c.a end loop
      perform public._notify(g, 'wedding_open', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me, 'partner', public._shown_name(case when c.a = me then c.b else c.a end), 'wedding_id', w.id), 'wopen:' || rid::text);
    end loop;
  end if;
  -- their own key (invited_by = themselves): the invitation was already checked above, and no second notice is sent
  insert into public.room_invites (room_id, user_id, invited_by) values (w.room_id, me, me) on conflict do nothing;
  return public._join_room(me, w.room_id, null);
end;
$$;

-- How long each step takes (seconds); null waits for somebody. src/features/places/engine/ceremony.ts has the same list.
create or replace function public._wedding_seconds(step text) returns integer language sql immutable set search_path = '' as $$
  select case step when 'entrance' then 24 when 'speech' then 14 when 'yes_a' then 6 when 'yes_b' then 6 when 'witness' then 25 when 'sign' then 9 when 'pronounce' then 10
                   when 'dance' then 50 when 'bouquet' then 14 when 'photo' then 20 when 'ask_a' then 120 when 'ask_b' then 120 end;
$$;
create or replace function public._wedding_next(step text) returns text language sql immutable set search_path = '' as $$
  select case step when 'entrance' then 'speech' when 'speech' then 'ask_a' when 'yes_a' then 'ask_b' when 'yes_b' then 'witness' when 'witness' then 'sign' when 'sign' then 'pronounce'
                   when 'pronounce' then 'dance' when 'dance' then 'bouquet' when 'bouquet' then 'photo' when 'photo' then 'party'
                   when 'ask_a' then 'gather' when 'ask_b' then 'gather' end;
$$;

-- Into a step at the moment `at_`: what happens there happens once.
create or replace function public._wedding_step(wid uuid, to_ text, at_ timestamptz) returns public.weddings
language plpgsql security definer set search_path = '' as $$
declare w public.weddings;
begin
  update public.weddings set step = to_, step_at = at_ where id = wid returning * into w;
  if to_ = 'pronounce' then
    update public.couples set status = 'married', married_at = now() where id = w.couple_id and status = 'engaged';
    update public.weddings set status = 'done', guests = (select count(distinct p.user_id) from public.room_participants p join public.couples c on c.id = w.couple_id where p.room_id = w.room_id and p.user_id not in (c.a, c.b))
     where id = wid returning * into w;
  elsif to_ = 'bouquet' then
    update public.weddings set bouquet_to = (select p.user_id from public.room_participants p join public.couples c on c.id = w.couple_id
       where p.room_id = w.room_id and p.left_at is null and p.user_id not in (c.a, c.b) order by random() limit 1) where id = wid returning * into w;
  end if;
  return w;
end;
$$;

create or replace function public._wedding_advance(wid uuid) returns public.weddings
language plpgsql security definer set search_path = '' as $$
declare w public.weddings; secs integer; tries integer := 0;
begin
  select * into w from public.weddings x where x.id = wid for update;
  loop
    tries := tries + 1;
    secs := public._wedding_seconds(w.step);
    exit when secs is null or w.step_at + make_interval(secs => secs) > now() or tries > 20;
    w := public._wedding_step(wid, public._wedding_next(w.step), w.step_at + make_interval(secs => secs));
  end loop;
  return w;
end;
$$;

create or replace function public._wedding_json(w public.weddings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._wedding_card(w) || jsonb_build_object('now', now(), 'step_at', w.step_at, 'signed', jsonb_build_array(w.signed_1, w.signed_2), 'bouquet_to', public._person_json(w.bouquet_to), 'married', w.status = 'done',
    'here', jsonb_build_array(public.in_room(w.room_id, c.a), public.in_room(w.room_id, c.b)), 'dressed', jsonb_build_array(public._wears_wedding(c.a), public._wears_wedding(c.b)),
    'gifts', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'from', public._person_json(g.from_id), 'item', g.item) order by g.created_at desc), '[]'::jsonb)
                from (select * from public.wedding_gifts y where y.wedding_id = w.id order by y.created_at desc limit 40) g))
  from public.couples c where c.id = w.couple_id;
$$;

create or replace function public.wedding_now(venue_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); wid uuid;
begin
  select x.id into wid from public.weddings x where x.room_id = venue_room and x.status in ('open', 'done');
  if wid is null then return null; end if;
  return public._wedding_json(public._wedding_advance(wid));
end;
$$;

create or replace function public.wedding_do(venue_room uuid, act text, item text default null, request uuid default null, expected integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); w public.weddings; c public.couples; mine text;
begin
  perform public._check_rate('wedding_action');
  select * into w from public.weddings x where x.room_id = venue_room and x.status in ('open', 'done') for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  w := public._wedding_advance(w.id);
  select * into c from public.couples x where x.id = w.couple_id;
  mine := case me when c.a then 'a' when c.b then 'b' end;
  if act = 'start' then
    if mine is null or w.step <> 'gather' or w.status <> 'open' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if not public.in_room(venue_room, c.a) or not public.in_room(venue_room, c.b) then raise exception 'partner_missing' using errcode = 'P0001'; end if;
    if not public._wears_wedding(c.a) or not public._wears_wedding(c.b) then raise exception 'not_dressed' using errcode = 'P0001'; end if;
    update public.weddings set signed_1 = false, signed_2 = false where id = w.id;
    w := public._wedding_step(w.id, 'entrance', now());
  elsif act in ('yes', 'no') then
    if mine is null or w.step <> 'ask_' || mine then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    w := public._wedding_step(w.id, case when act = 'yes' then 'yes_' || mine else 'gather' end, now());
  elsif act = 'witness' then
    if w.step <> 'witness' or me not in (w.witness_1, w.witness_2) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    update public.weddings set signed_1 = signed_1 or me = witness_1, signed_2 = signed_2 or me = witness_2 where id = w.id returning * into w;
    -- both have said it, or the other one is not here
    if (w.signed_1 or not public.in_room(venue_room, w.witness_1)) and (w.signed_2 or not public.in_room(venue_room, w.witness_2)) then w := public._wedding_step(w.id, 'sign', now()); end if;
  elsif act = 'skip' then
    if mine is null or w.step not in ('dance', 'bouquet', 'photo') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    w := public._wedding_step(w.id, public._wedding_next(w.step), now());
  elsif act = 'gift' then
    if mine is not null or request is null or item not in ('gift_flowers', 'gift_gold', 'gift_bracelet') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if public._place_pay(me, item, expected, 'wgift:' || request::text, jsonb_build_object('wedding', w.id)) then
      insert into public.wedding_gifts (id, wedding_id, from_id, item) values (request, w.id, me, item) on conflict do nothing;
      perform public._place_emit(venue_room, 'gift', jsonb_build_object('item', item, 'from', me));
    end if;
    return public._wedding_json(w);
  else
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  perform public._place_emit(venue_room, 'wedding', jsonb_build_object('step', w.step));
  return public._wedding_json(w);
end;
$$;

do $$ declare f text; begin
  foreach f in array array['_wardrobe_check()', '_wears_wedding(uuid)', '_wedding_need()', '_bond_total(uuid, uuid)', '_couple_lock(uuid, uuid)', '_proposal_close(uuid, text)', '_wedding_me(text)', '_couple_end(uuid, uuid)', '_couple_unfriended()', '_wedding_refund()',
    '_wedding_known(public.weddings, uuid)', '_wedding_card(public.weddings)', '_wedding_seconds(text)', '_wedding_next(text)', '_wedding_step(uuid, text, timestamptz)', '_wedding_advance(uuid)', '_wedding_json(public.weddings)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['wardrobe_mine()', 'wardrobe_buy(text, uuid, integer)', 'wedding_friends()', 'wedding_propose(uuid, text, uuid, integer)', 'wedding_answer(uuid, boolean)', 'wedding_leave()',
    'wedding_plan(timestamptz, uuid, uuid, text, uuid[], uuid, integer)', 'wedding_home()', 'couple_of(uuid)', 'wedding_enter(uuid)', 'wedding_now(uuid)', 'wedding_do(uuid, text, text, uuid, integer)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
