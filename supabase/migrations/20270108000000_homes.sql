-- SocialHub homes: the home a person builds, its versions, who may come in, and the lamps and doors switched during a visit.
--
-- Apply AFTER 20270107000000_team_wins.sql. Idempotent, additive. To undo: supabase/rollback/20270108000000_homes.down.sql
--
-- Design (docs/HOMES.md):
--   * One home per account. The plan is one JSON document (no pictures or models in it) with a version number. Saving says which version
--     the change was made on; when somebody (another phone) saved in between, the answer is `conflict` and nothing is overwritten.
--   * Older versions are kept: one per working spell by itself (12), and those the owner names (12).
--   * Clients never touch the tables: RLS is on without policies or grants, and every access is a SECURITY DEFINER function.
--   * A visit is an ordinary world room (`virtual_rooms`, venue `my-home`), so walking, chat, presence, moderation and realtime channels are
--     the ones that exist. `home_rooms` says which room belongs to which home; only `home_enter` writes it. Such a room is always `invite`
--     only and entered through `home_enter`, which asks who may come in: the owner, friends, everyone, or people the owner invited.
--   * What is switched on or open during visits is `homes.state`, changed by `home_use` by people who are in the home's room.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('home_save',  240, 3600, 'saves of a home per user per hour'),
  ('home_use',   120,   60, 'lamps, doors and appliances switched per user per minute'),
  ('home_enter',  30,  600, 'visits started per user per ten minutes'),
  ('home_bytes_max', 262144, 0, 'largest home document in bytes')
on conflict (action) do nothing;

create table if not exists public.homes (
  owner_id   uuid primary key references public.profiles (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  access     text not null default 'friends' check (access in ('private', 'friends', 'public')),
  -- may guests switch lamps, doors and appliances?
  guest_use  boolean not null default true,
  doc        jsonb not null check (jsonb_typeof(doc) = 'object'),
  version    integer not null default 1 check (version > 0),
  -- part id -> on / open
  state      jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 32768),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists homes_public_idx on public.homes (updated_at desc) where access = 'public';

create table if not exists public.home_versions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.homes (owner_id) on delete cascade,
  version    integer not null,
  -- null: kept by itself
  label      text check (label is null or char_length(btrim(label)) between 1 and 40),
  doc        jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists home_versions_owner_idx on public.home_versions (owner_id, created_at desc);

create table if not exists public.home_rooms (
  owner_id uuid primary key references public.homes (owner_id) on delete cascade,
  room_id  uuid not null unique references public.virtual_rooms (id) on delete cascade
);

alter table public.homes enable row level security;
alter table public.home_versions enable row level security;
alter table public.home_rooms enable row level security;
revoke all on public.homes, public.home_versions, public.home_rooms from public, anon, authenticated;

-- Words of other people's making can be seen by others: the restrictions of trust & safety apply.
drop trigger if exists homes_p9_enforce on public.homes;
create trigger homes_p9_enforce before insert on public.homes
  for each row execute function public._enforce_restriction('social', '', 'owner_id');

-- ---------------------------------------------------------------------------
-- Who may see a home
-- ---------------------------------------------------------------------------
-- By the home's own rule, without an invitation.
create or replace function public._home_open_to(owner uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and (owner = uid or exists (
    select 1 from public.homes h
     where h.owner_id = owner and not public.is_blocked_between(owner, uid)
       and (h.access = 'public' or (h.access = 'friends' and public.are_friends(owner, uid)))));
$$;

create or replace function public._home_visible(owner uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._home_open_to(owner, uid) or (uid is not null and not public.is_blocked_between(owner, uid) and exists (
    select 1 from public.home_rooms hr
      join public.virtual_rooms r on r.id = hr.room_id and r.status <> 'closed'
      join public.room_invites i on i.room_id = hr.room_id and i.user_id = uid
     where hr.owner_id = owner and i.invited_by = owner));
$$;

-- An invitation to the room of a home comes from its owner, or is for somebody the home is open to anyway: a guest who holds the
-- room while the owner is out, or a room code that was passed on, lets nobody else in.
create or replace function public._guard_home_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  select owner_id into o from public.home_rooms where room_id = new.room_id;
  if o is null or new.invited_by = o or public._home_open_to(o, new.user_id) then return new; end if;
  return null;
end;
$$;
drop trigger if exists room_invites_home on public.room_invites;
create trigger room_invites_home before insert on public.room_invites for each row execute function public._guard_home_invite();

-- Whoever hosts the room meanwhile cannot open it to others.
create or replace function public._guard_home_room() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.home_rooms hr where hr.room_id = new.id) then
    new.access := 'invite';
    new.password_hash := null;
  end if;
  return new;
end;
$$;
drop trigger if exists virtual_rooms_home on public.virtual_rooms;
create trigger virtual_rooms_home before update of access, password_hash on public.virtual_rooms
  for each row execute function public._guard_home_room();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public._home_json(h public.homes, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owner_id', h.owner_id, 'owner_name', coalesce(nullif(btrim(p.display_name), ''), p.username), 'name', h.name,
    'access', h.access, 'guest_use', h.guest_use, 'version', h.version, 'doc', h.doc, 'state', h.state, 'updated_at', h.updated_at,
    'can_edit', h.owner_id = uid, 'can_use', h.owner_id = uid or h.guest_use)
  from public.profiles p where p.id = h.owner_id;
$$;

-- Only what is still in the plan stays in the list of switched things.
create or replace function public._home_state_of(doc jsonb, state jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb)
    from jsonb_each(state) s
   where s.key in (select e ->> 'id' from jsonb_array_elements(coalesce(doc -> 'items', '[]'::jsonb)) e
                   union select e ->> 'id' from jsonb_array_elements(coalesce(doc -> 'openings', '[]'::jsonb)) e);
$$;

-- The shape a plan must have. The app reads every plan through its own checks as well (engine/normalize.ts).
create or replace function public._home_check(doc jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare k text; most integer;
begin
  if doc is null or jsonb_typeof(doc) <> 'object' or jsonb_typeof(doc -> 'v') is distinct from 'number'
     or jsonb_typeof(doc -> 'plot') is distinct from 'object' or jsonb_typeof(doc -> 'levels') is distinct from 'array'
     or jsonb_array_length(doc -> 'levels') not between 1 and 4 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if octet_length(doc::text) > coalesce(public._limit('home_bytes_max'), 262144) then raise exception 'too_large' using errcode = 'P0001'; end if;
  for k, most in select * from (values ('walls', 260), ('openings', 160), ('rooms', 80), ('areas', 60), ('stairs', 8), ('roofs', 16), ('items', 420)) v(a, b) loop
    if jsonb_typeof(doc -> k) is distinct from 'array' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    if jsonb_array_length(doc -> k) > most then raise exception 'too_large' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(doc -> k) e where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'id', '') !~ '^[a-z0-9]{1,24}$') then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
  end loop;
end;
$$;

create or replace function public._home_prune(owner uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.home_versions v where v.owner_id = owner and v.id in (
    select id from (select id, row_number() over (partition by label is null order by created_at desc, version desc) n
                      from public.home_versions where owner_id = owner) x where x.n > 12);
$$;

-- ---------------------------------------------------------------------------
-- Reading and saving
-- ---------------------------------------------------------------------------
-- My home (`owner` null) or another person's. Null when I have none yet.
create or replace function public.home_get(owner uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); h public.homes;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if owner is not null and owner <> me and not public._home_visible(owner, me) then raise exception 'home_closed' using errcode = 'P0001'; end if;
  select * into h from public.homes where owner_id = coalesce(owner, me);
  if not found then
    if owner is null or owner = me then return null; end if;
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return public._home_json(h, me);
end;
$$;

-- The home a room belongs to. `known`: the version the caller already has; the plan is left out when it is still that one.
create or replace function public.home_of_room(rid uuid, known integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); o uuid; j jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select owner_id into o from public.home_rooms where room_id = rid;
  if o is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  j := public.home_get(o);
  return case when (j ->> 'version')::integer = known then j - 'doc' else j end;
end;
$$;

-- `base` = the version the change was made on (0 = my first home). `label` keeps this state under a name.
create or replace function public.home_save(base integer, doc jsonb, home_name text default null, label text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  h    public.homes;
  plan jsonb := doc;
  tag  text := nullif(btrim(coalesce(label, '')), '');
  nm   text := nullif(btrim(coalesce(home_name, '')), '');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(coalesce(tag, '')) > 40 or char_length(coalesce(nm, '')) > 40 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  perform public._check_rate('home_save');
  perform public._home_check(plan);
  perform pg_advisory_xact_lock(hashtextextended('home:' || me::text, 0));

  select * into h from public.homes where owner_id = me for update;
  if not found then
    if coalesce(base, 0) <> 0 then raise exception 'conflict' using errcode = 'P0001'; end if;
    insert into public.homes (owner_id, name, doc)
    select me, coalesce(nm, left(coalesce(nullif(btrim(p.display_name), ''), p.username), 40)), plan from public.profiles p where p.id = me
    returning * into h;
    if h.owner_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  else
    if h.version <> coalesce(base, 0) then raise exception 'conflict' using errcode = 'P0001'; end if;
    -- what was there before this working spell (nothing kept for ten minutes) can be brought back
    if h.doc <> plan and not exists (select 1 from public.home_versions v where v.owner_id = me and v.label is null and v.created_at > now() - interval '10 minutes') then
      insert into public.home_versions (owner_id, version, doc) values (me, h.version, h.doc);
    end if;
    update public.homes set doc = plan, name = coalesce(nm, name), version = version + 1, state = public._home_state_of(plan, state), updated_at = now()
     where owner_id = me returning * into h;
  end if;
  if tag is not null then insert into public.home_versions (owner_id, version, label, doc) values (me, h.version, tag, plan); end if;
  perform public._home_prune(me);
  return jsonb_build_object('version', h.version, 'name', h.name, 'updated_at', h.updated_at);
end;
$$;

create or replace function public.home_versions_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'label', v.label, 'created_at', v.created_at,
      'items', jsonb_array_length(v.doc -> 'items'), 'levels', jsonb_array_length(v.doc -> 'levels')) order by v.created_at desc)
    from public.home_versions v where v.owner_id = me), '[]'::jsonb);
end;
$$;

-- Reads an older state; the app opens it in the editor and saves it like any change, so bringing back is itself undoable.
create or replace function public.home_version_get(vid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); d jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select v.doc into d from public.home_versions v where v.id = vid and v.owner_id = me;
  if d is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return d;
end;
$$;

-- ---------------------------------------------------------------------------
-- Doors: settings and visits
-- ---------------------------------------------------------------------------
create or replace function public.home_settings(new_name text default null, new_access text default null, new_guest_use boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); h public.homes; rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if new_name is not null and char_length(btrim(new_name)) not between 1 and 40 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_access is not null and new_access not in ('private', 'friends', 'public') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  update public.homes set name = coalesce(btrim(new_name), name), access = coalesce(new_access, access), guest_use = coalesce(new_guest_use, guest_use)
   where owner_id = me returning * into h;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if new_access is not null then
    select room_id into rid from public.home_rooms where owner_id = me;
    -- whoever the home is no longer open to leaves, and cannot come back with the invitation of the last visit
    delete from public.room_invites i where i.room_id = rid and i.invited_by is distinct from me and not public._home_open_to(me, i.user_id);
    update public.room_participants p set left_at = now(), left_reason = 'kicked'
     where p.room_id = rid and p.left_at is null and not public._home_visible(me, p.user_id);
    if rid is not null then perform public._reconcile_room(rid); end if;
  end if;
  return jsonb_build_object('name', h.name, 'access', h.access, 'guest_use', h.guest_use);
end;
$$;

-- Goes to a home (`owner` null = mine): joins the room people are in there, or opens it. The answer is the one of join_room.
create or replace function public.home_enter(owner uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  o   uuid := coalesce(owner, me);
  h   public.homes;
  rid uuid;
  st  jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._check_rate('home_enter');
  if o <> me and not public._home_visible(o, me) then raise exception 'home_closed' using errcode = 'P0001'; end if;
  -- the home's row is the lock: two first visitors open one room, not two
  select * into h from public.homes where owner_id = o for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  select hr.room_id into rid from public.home_rooms hr where hr.owner_id = o;
  if rid is not null then
    perform public._reconcile_room(rid);
    if not exists (select 1 from public.virtual_rooms r where r.id = rid and r.status <> 'closed') then rid := null; end if;
  end if;
  if rid is null then
    insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, settings)
    values ('my-home', h.name, me, 20, 'invite', jsonb_build_object('chat', true)) returning id into rid;
    insert into public.home_rooms (owner_id, room_id) values (o, rid) on conflict (owner_id) do update set room_id = excluded.room_id;
  end if;
  if me = o then
    delete from public.room_bans b where b.room_id = rid and b.user_id = me;
  end if;
  insert into public.room_invites (room_id, user_id, invited_by) values (rid, me, me) on conflict do nothing;
  st := public._join_room(me, rid, null);
  if me = o then
    -- at home one is the host, whoever looked after the room meanwhile
    delete from public.room_moderators m where m.room_id = rid and m.user_id = me;
    update public.virtual_rooms set host_id = me, name = h.name, updated_at = now() where id = rid;
    st := public._room_state(rid, me);
  end if;
  return st;
end;
$$;

-- Switches a lamp, a door, a television ... Only people who are there, and guests only when the owner lets them.
create or replace function public.home_use(owner uuid, part text, turned_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); h public.homes; rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if part is null or part !~ '^[a-z0-9]{1,24}$' or turned_on is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('home_use');
  select * into h from public.homes where owner_id = owner for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select room_id into rid from public.home_rooms where owner_id = h.owner_id;
  if rid is null or not public.in_room(rid, me) then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  if h.owner_id <> me and not (h.guest_use and public._home_visible(h.owner_id, me)) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if not exists (select 1 from jsonb_array_elements((h.doc -> 'items') || (h.doc -> 'openings')) e where e ->> 'id' = part) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  update public.homes set state = jsonb_set(state, array[part], to_jsonb(turned_on)) where owner_id = h.owner_id returning * into h;
  return jsonb_build_object('version', h.version, 'state', h.state);
end;
$$;

-- Homes I could visit now: where somebody is, first; friends before strangers. Plans are not in it.
create or replace function public.homes_open(most integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) - 'rank' order by x.people desc, x.friend desc, x.updated_at desc) from (
    select h.owner_id, coalesce(nullif(btrim(p.display_name), ''), p.username) as owner_name, p.avatar_url as owner_avatar, h.name, h.access, h.updated_at,
           public.are_friends(h.owner_id, me) as friend, jsonb_array_length(h.doc -> 'levels') as levels, jsonb_array_length(h.doc -> 'items') as items,
           (select count(*) from public.home_rooms hr join public.room_participants q on q.room_id = hr.room_id
             where hr.owner_id = h.owner_id and q.left_at is null and q.last_seen_at > now() - public.room_stale_after()) as people
      from public.homes h join public.profiles p on p.id = h.owner_id
     where h.owner_id <> me and public._home_visible(h.owner_id, me)
     order by people desc, friend desc, h.updated_at desc
     limit greatest(1, least(coalesce(most, 30), 60))) x), '[]'::jsonb);
end;
$$;

do $$
declare
  internal text[] := array['public._home_open_to(uuid,uuid)', 'public._home_visible(uuid,uuid)', 'public._guard_home_invite()', 'public._guard_home_room()',
    'public._home_json(public.homes,uuid)', 'public._home_state_of(jsonb,jsonb)', 'public._home_check(jsonb)', 'public._home_prune(uuid)'];
  clients text[] := array['public.home_get(uuid)', 'public.home_of_room(uuid,integer)', 'public.home_save(integer,jsonb,text,text)', 'public.home_versions_list()',
    'public.home_version_get(uuid)', 'public.home_settings(text,text,boolean)', 'public.home_enter(uuid)', 'public.home_use(uuid,text,boolean)', 'public.homes_open(integer)'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
end $$;
