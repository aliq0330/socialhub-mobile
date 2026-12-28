-- Two avatars on one profile (docs/PROFILE-PAIRS.md; the owner's decision, 2026-12-28).
--  * Two friends who are engaged, married, or whose bond is "Can Dost" or more may stand side by side on both their profiles: one asks, the other answers.
--  * One such picture per person at a time. Either may end it at any time, without a word to the other.
--  * It ends by itself with the friendship (a block ends that too) and with the engagement or marriage.
--  * How they stand (friends, engaged, married) is not stored: it follows what the two are today.
--  * Whoever may not see one of the two sees only the other one.
-- Nothing is written by clients. No free text. Safe to run twice. Rollback: supabase/rollback/20270228000000_profile_pairs.down.sql

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('pair_ask', 10, 86400, 'requests to stand on a profile together per user per day'),
  ('pair_action', 40, 60, 'answers to such requests per user per minute')
on conflict (action) do nothing;

create table if not exists public.profile_pair_asks (
  id         uuid primary key,
  from_id    uuid not null references public.profiles(id) on delete cascade,
  to_id      uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
-- one open question per person: an answered or withdrawn one is deleted
create unique index if not exists profile_pair_asks_one on public.profile_pair_asks (from_id);
create index if not exists profile_pair_asks_to on public.profile_pair_asks (to_id);
create table if not exists public.profile_pairs (
  id         uuid primary key default gen_random_uuid(),
  a          uuid not null references public.profiles(id) on delete cascade,
  b          uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (a <> b)
);
-- one pair per person: the unique indexes say so for each side, the lock in the functions for both together
create unique index if not exists profile_pairs_a on public.profile_pairs (a);
create unique index if not exists profile_pairs_b on public.profile_pairs (b);
do $$ declare t text; begin
  foreach t in array array['profile_pair_asks', 'profile_pairs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- What the two are today: 'married', 'engaged' or 'friends', and since when a couple.
create or replace function public._pair_kind(x uuid, y uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('kind', c.status, 'since', coalesce(c.married_at, c.engaged_at)) from public.couples c
      where c.status <> 'ended' and ((c.a = x and c.b = y) or (c.a = y and c.b = x)) limit 1),
    '{"kind": "friends", "since": null}'::jsonb);
$$;
create or replace function public._pair_other(uid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when p.a = uid then p.b else p.a end from public.profile_pairs p where uid in (p.a, p.b) limit 1;
$$;
-- May these two stand together? Null: yes; otherwise why not.
create or replace function public._pair_refusal(x uuid, y uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_blocked_between(x, y) or not public.are_friends(x, y) then 'not_friends'
    when public._pair_kind(x, y) ->> 'kind' = 'friends' and public._bond_total(x, y) < public._wedding_need() then 'bond_too_low'
  end;
$$;

-- With whom somebody stands on their profile. Nothing for a viewer who may not see one of the two.
create or replace function public.pair_of(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('partner', public._person_json(o.other)) || public._pair_kind(target, o.other)
    from (select public._pair_other(target) as other) o
   where (select auth.uid()) is not null and o.other is not null and public.can_view_profile(target) and public.can_view_profile(o.other);
$$;

-- On somebody's page: may I ask them now?
create or replace function public.pair_may(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.uid()) <> target and public._pair_other((select auth.uid())) is null and public._pair_other(target) is null
    and public._pair_refusal((select auth.uid()), target) is null, false);
$$;

-- My own page: with whom I stand, who asks me, whom I asked.
create or replace function public.pair_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pair', (select jsonb_build_object('partner', public._person_json(o.other)) || public._pair_kind(m.me, o.other) from (select public._pair_other(m.me) as other) o where o.other is not null),
    'asked_me', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'person', public._person_json(q.from_id)) || public._pair_kind(q.from_id, q.to_id) order by q.created_at desc), '[]'::jsonb)
                   from public.profile_pair_asks q where q.to_id = m.me and not public.is_blocked_between(m.me, q.from_id)),
    'asked', (select jsonb_build_object('id', q.id, 'person', public._person_json(q.to_id)) || public._pair_kind(q.from_id, q.to_id) from public.profile_pair_asks q where q.from_id = m.me))
  from (select (select auth.uid()) as me) m where m.me is not null;
$$;

-- My friends, the nearest first: how far the bond is, whether they already stand with somebody.
create or replace function public.pair_friends() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('need', public._wedding_need(), 'friends', coalesce(jsonb_agg(
      jsonb_build_object('person', public._person_json(x.other), 'points', x.points, 'taken', x.taken) || x.k order by (x.k ->> 'kind' = 'friends'), x.points desc, x.other), '[]'::jsonb))
  from (
    select f.other, public._bond_total((select auth.uid()), f.other) as points, public._pair_other(f.other) is not null as taken, public._pair_kind((select auth.uid()), f.other) as k
      from (select case when r.requester_id = (select auth.uid()) then r.addressee_id else r.requester_id end as other
              from public.friendships r where r.status = 'accepted' and (select auth.uid()) in (r.requester_id, r.addressee_id)) f
     where not public.is_blocked_between((select auth.uid()), f.other)
     order by (public._pair_kind((select auth.uid()), f.other) ->> 'kind' = 'friends'), points desc, f.other limit 50
  ) x;
$$;

create or replace function public.pair_ask(target uuid, request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); why text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if request is null or target is null or target = me then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  perform public._couple_lock(me, target);
  if exists (select 1 from public.profile_pair_asks q where q.id = request and q.from_id = me) then return; end if;
  why := public._pair_refusal(me, target);
  if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  if public._pair_other(me) is not null then raise exception 'pair_mine' using errcode = 'P0001'; end if;
  if public._pair_other(target) is not null then raise exception 'pair_taken' using errcode = 'P0001'; end if;
  if exists (select 1 from public.profile_pair_asks q where q.from_id = me) then raise exception 'pair_open' using errcode = 'P0001'; end if;
  if exists (select 1 from public.profile_pair_asks q where q.from_id = target and q.to_id = me) then raise exception 'pair_waiting' using errcode = 'P0001'; end if;
  perform public._check_rate('pair_ask');
  insert into public.profile_pair_asks (id, from_id, to_id) values (request, me, target);
  perform public._notify(target, 'pair_ask', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me), 'pair_ask:' || request::text);
end;
$$;

-- The one who was asked says yes or no; the one who asked can only take it back (yes = false).
create or replace function public.pair_answer(ask uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); q public.profile_pair_asks; why text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate('pair_action');
  select * into q from public.profile_pair_asks x where x.id = ask and me in (x.from_id, x.to_id);
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._couple_lock(q.from_id, q.to_id);
  if yes is not true then
    delete from public.profile_pair_asks x where x.id = ask;
    return;
  end if;
  if q.from_id = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- (taken back while we waited for the lock)
  if not exists (select 1 from public.profile_pair_asks x where x.id = ask) then raise exception 'not_found' using errcode = 'P0001'; end if;
  why := public._pair_refusal(me, q.from_id);
  if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  if public._pair_other(me) is not null then raise exception 'pair_mine' using errcode = 'P0001'; end if;
  if public._pair_other(q.from_id) is not null then raise exception 'pair_taken' using errcode = 'P0001'; end if;
  insert into public.profile_pairs (a, b) values (q.from_id, me);
  delete from public.profile_pair_asks x where x.from_id in (me, q.from_id) or x.to_id in (me, q.from_id);
  perform public._notify(q.from_id, 'pair_accepted', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me), 'pair_yes:' || ask::text);
end;
$$;

create or replace function public.pair_end() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate('pair_action');
  delete from public.profile_pairs p where me in (p.a, p.b);
end;
$$;

create or replace function public._pair_drop(x uuid, y uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.profile_pairs p where (p.a = x and p.b = y) or (p.a = y and p.b = x);
  delete from public.profile_pair_asks q where (q.from_id = x and q.to_id = y) or (q.from_id = y and q.to_id = x);
$$;
create or replace function public._pair_unfriended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._pair_drop(old.requester_id, old.addressee_id);
  return null;
end;
$$;
drop trigger if exists friendships_pair on public.friendships;
create trigger friendships_pair after delete on public.friendships for each row execute function public._pair_unfriended();
create or replace function public._pair_parted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._pair_drop(new.a, new.b);
  return null;
end;
$$;
drop trigger if exists couples_pair on public.couples;
create trigger couples_pair after update of status on public.couples for each row when (new.status = 'ended' and old.status <> 'ended') execute function public._pair_parted();

do $$ declare f text; begin
  foreach f in array array['_pair_kind(uuid, uuid)', '_pair_other(uuid)', '_pair_refusal(uuid, uuid)', '_pair_drop(uuid, uuid)', '_pair_unfriended()', '_pair_parted()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['pair_of(uuid)', 'pair_may(uuid)', 'pair_home()', 'pair_friends()', 'pair_ask(uuid, uuid)', 'pair_answer(uuid, boolean)', 'pair_end()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
