-- SocialHub Phase 3: avatars, saved looks, favourites, asset registry, friendships, blocks, presence.
--
-- Apply AFTER 20260210000000_phase2_auth_profiles.sql. Safe to run more than once.
-- The mobile app only holds the public anon/publishable key, so RLS, column grants, constraints
-- and the SECURITY DEFINER functions below are the real security boundary. Friendship and block
-- state can ONLY be changed through the functions at the bottom: clients get no direct write
-- access to those tables, so no client can create a duplicate, self or forged relationship.
-- To undo: supabase/rollback/20260301000000_phase3_avatar_social.down.sql

-- ---------------------------------------------------------------------------
-- user_blocks (created first: profile visibility depends on it)
-- ---------------------------------------------------------------------------

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
comment on table public.user_blocks is 'Who blocked whom. Visible only to the blocker; written only through block_user/unblock_user.';

-- ---------------------------------------------------------------------------
-- friendships: one row per pair, whatever the direction. The generated user_low/user_high
-- pair is unique, so A->B and B->A can never both exist and nobody can duplicate a request.
-- Declined, cancelled and removed relationships are deleted, never kept as a status.
-- ---------------------------------------------------------------------------

create table if not exists public.friendships (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  addressee_id uuid not null references auth.users (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  user_low     uuid generated always as (least(requester_id, addressee_id)) stored,
  user_high    uuid generated always as (greatest(requester_id, addressee_id)) stored,
  constraint friendships_not_self check (requester_id <> addressee_id),
  constraint friendships_pair_unique unique (user_low, user_high)
);
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);
create index if not exists friendships_requester_idx on public.friendships (requester_id, status);
comment on table public.friendships is 'Friend requests and friendships. Participants can read; all writes go through the friend_* functions.';

-- ---------------------------------------------------------------------------
-- user_presence: last activity. Written only by touch_presence().
-- ---------------------------------------------------------------------------

create table if not exists public.user_presence (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
comment on table public.user_presence is 'Last activity per user. Friends may read it only if the owner enabled show_online_status.';

-- ---------------------------------------------------------------------------
-- Visibility helpers (SECURITY DEFINER: they read tables the caller cannot read directly)
-- ---------------------------------------------------------------------------

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted' and f.user_low = least(a, b) and f.user_high = greatest(a, b)
  );
$$;

-- Phase 2 only knew 'public'. Now: yourself always; nobody if a block exists either way;
-- everyone if 'public'; accepted friends if 'friends'; nobody else if 'private'.
create or replace function public.can_view_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target = (select auth.uid())
      or (
        not public.is_blocked_between(target, (select auth.uid()))
        and exists (
          select 1
          from public.user_privacy_settings s
          where s.user_id = target
            and (s.profile_visibility = 'public'
                 or (s.profile_visibility = 'friends' and public.are_friends(target, (select auth.uid()))))
        )
      );
$$;

create or replace function public.can_see_presence(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target = (select auth.uid())
      or (
        public.are_friends(target, (select auth.uid()))
        and not public.is_blocked_between(target, (select auth.uid()))
        and exists (select 1 from public.user_privacy_settings s where s.user_id = target and s.show_online_status)
      );
$$;

-- ---------------------------------------------------------------------------
-- avatars: ONE avatar per user, stored as versioned JSON, never as a single picture.
-- Renderer independent: it names catalogue ids and colours, not meshes or pixels.
-- ---------------------------------------------------------------------------

create table if not exists public.avatars (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null unique references auth.users (id) on delete cascade,
  character_type     text not null check (character_type ~ '^[a-z][a-z0-9_]{1,31}$'),
  body_model_id      text not null check (body_model_id ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  config_version     integer not null default 1 check (config_version between 1 and 1000),
  asset_version      text not null default '1' check (char_length(asset_version) between 1 and 32),
  face_config        jsonb not null default '{}'::jsonb,
  hair_config        jsonb not null default '{}'::jsonb,
  skin_config        jsonb not null default '{}'::jsonb,
  body_config        jsonb not null default '{}'::jsonb,
  outfit_config      jsonb not null default '{}'::jsonb,
  accessories_config jsonb not null default '{}'::jsonb,
  animation_config   jsonb not null default '{}'::jsonb,
  thumbnail_url      text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint avatars_configs_are_objects check (
    jsonb_typeof(face_config) = 'object' and jsonb_typeof(hair_config) = 'object'
    and jsonb_typeof(skin_config) = 'object' and jsonb_typeof(body_config) = 'object'
    and jsonb_typeof(outfit_config) = 'object' and jsonb_typeof(accessories_config) = 'object'
    and jsonb_typeof(animation_config) = 'object'
  ),
  constraint avatars_configs_small check (
    octet_length(face_config::text) <= 4000 and octet_length(hair_config::text) <= 2000
    and octet_length(skin_config::text) <= 1000 and octet_length(body_config::text) <= 2000
    and octet_length(outfit_config::text) <= 8000 and octet_length(accessories_config::text) <= 4000
    and octet_length(animation_config::text) <= 2000
  ),
  constraint avatars_thumbnail_owned check (
    thumbnail_url is null
    or (char_length(thumbnail_url) <= 500
        and thumbnail_url like '%/storage/v1/object/public/avatar-thumbnails/' || user_id::text || '/%')
  )
);
comment on table public.avatars is 'The avatar configuration of a user (versioned JSON). Visible with the profile; only the owner can write.';

drop trigger if exists avatars_set_updated_at on public.avatars;
create trigger avatars_set_updated_at before update on public.avatars
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- avatar_saved_looks: named outfits the owner can switch back to.
-- ---------------------------------------------------------------------------

create table if not exists public.avatar_saved_looks (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 40),
  config_version     integer not null default 1 check (config_version between 1 and 1000),
  outfit_config      jsonb not null default '{}'::jsonb
                       check (jsonb_typeof(outfit_config) = 'object' and octet_length(outfit_config::text) <= 8000),
  accessories_config jsonb not null default '{}'::jsonb
                       check (jsonb_typeof(accessories_config) = 'object' and octet_length(accessories_config::text) <= 4000),
  created_at         timestamptz not null default now()
);
create index if not exists avatar_saved_looks_user_idx on public.avatar_saved_looks (user_id, created_at desc);

create or replace function public.limit_saved_looks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.avatar_saved_looks where user_id = new.user_id) >= 30 then
    raise exception 'too_many_looks' using errcode = 'P0001';
  end if;
  new.name := btrim(new.name);
  return new;
end;
$$;
drop trigger if exists avatar_saved_looks_limit on public.avatar_saved_looks;
create trigger avatar_saved_looks_limit before insert on public.avatar_saved_looks
  for each row execute function public.limit_saved_looks();

-- ---------------------------------------------------------------------------
-- user_favorites: favourite outfit items (and later looks, users, venues).
-- ---------------------------------------------------------------------------

create table if not exists public.user_favorites (
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('outfit_item', 'saved_look', 'user', 'venue')),
  target_id  text not null check (char_length(target_id) between 1 and 64),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);

create or replace function public.limit_favorites()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.user_favorites where user_id = new.user_id) >= 300 then
    raise exception 'too_many_favorites' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists user_favorites_limit on public.user_favorites;
create trigger user_favorites_limit before insert on public.user_favorites
  for each row execute function public.limit_favorites();

-- ---------------------------------------------------------------------------
-- avatar_assets: registry of asset packs and models (read-only for the app). It records
-- WHERE an asset comes from and under WHICH LICENCE, so nothing unlicensed ships by accident.
-- ---------------------------------------------------------------------------

create table if not exists public.avatar_assets (
  id             text primary key check (id ~ '^[a-z0-9][a-z0-9_./-]{1,95}$'),
  kind           text not null check (kind in ('pack', 'body', 'outfit', 'hair', 'animation')),
  name           text not null,
  version        text not null default '1',
  status         text not null default 'planned' check (status in ('planned', 'active', 'retired')),
  format         text not null default 'none' check (format in ('none', 'svg', 'glb')),
  storage_bucket text,
  storage_path   text,
  license        text not null check (char_length(license) > 0),
  license_url    text,
  source_url     text,
  metadata       jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at     timestamptz not null default now()
);

insert into public.avatar_assets (id, kind, name, version, status, format, license, source_url, metadata)
values
  ('pack/socialhub-2d-v1', 'pack', 'SocialHub 2D avatar style', '1', 'active', 'svg',
   'Original work for SocialHub (drawn in code, no third-party assets)', null,
   '{"renderer":"svg2d","note":"Used by the preview renderer that works in Expo Go today."}'::jsonb),
  ('pack/quaternius-universal-base', 'pack', 'Quaternius Universal Base Characters', '0', 'planned', 'glb',
   'CC0 1.0 as published by the author at download time. VERIFY the licence of the exact pack you download before adding files.',
   'https://quaternius.com',
   '{"renderer":"three","note":"Not downloaded or bundled. Planned for the 3D renderer; see docs/AVATAR-ASSET-PIPELINE.md."}'::jsonb)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.user_blocks enable row level security;
alter table public.friendships enable row level security;
alter table public.user_presence enable row level security;
alter table public.avatars enable row level security;
alter table public.avatar_saved_looks enable row level security;
alter table public.user_favorites enable row level security;
alter table public.avatar_assets enable row level security;

drop policy if exists user_blocks_select_own on public.user_blocks;
create policy user_blocks_select_own on public.user_blocks
  for select to authenticated using ((select auth.uid()) = blocker_id);

drop policy if exists friendships_select_participant on public.friendships;
create policy friendships_select_participant on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

drop policy if exists user_presence_select on public.user_presence;
create policy user_presence_select on public.user_presence
  for select to authenticated using (public.can_see_presence(user_id));

drop policy if exists avatars_select on public.avatars;
drop policy if exists avatars_insert_own on public.avatars;
drop policy if exists avatars_update_own on public.avatars;
drop policy if exists avatars_delete_own on public.avatars;
create policy avatars_select on public.avatars
  for select to authenticated using (public.can_view_profile(user_id));
create policy avatars_insert_own on public.avatars
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy avatars_update_own on public.avatars
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy avatars_delete_own on public.avatars
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists avatar_saved_looks_select_own on public.avatar_saved_looks;
drop policy if exists avatar_saved_looks_insert_own on public.avatar_saved_looks;
drop policy if exists avatar_saved_looks_update_own on public.avatar_saved_looks;
drop policy if exists avatar_saved_looks_delete_own on public.avatar_saved_looks;
create policy avatar_saved_looks_select_own on public.avatar_saved_looks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy avatar_saved_looks_insert_own on public.avatar_saved_looks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy avatar_saved_looks_update_own on public.avatar_saved_looks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy avatar_saved_looks_delete_own on public.avatar_saved_looks
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists user_favorites_select_own on public.user_favorites;
drop policy if exists user_favorites_insert_own on public.user_favorites;
drop policy if exists user_favorites_delete_own on public.user_favorites;
create policy user_favorites_select_own on public.user_favorites
  for select to authenticated using ((select auth.uid()) = user_id);
create policy user_favorites_insert_own on public.user_favorites
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy user_favorites_delete_own on public.user_favorites
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists avatar_assets_select on public.avatar_assets;
create policy avatar_assets_select on public.avatar_assets
  for select to authenticated using (status <> 'retired');

-- ---------------------------------------------------------------------------
-- Grants (default grants are off for this project: everything is explicit)
-- ---------------------------------------------------------------------------

revoke all on public.user_blocks, public.friendships, public.user_presence, public.avatars,
  public.avatar_saved_looks, public.user_favorites, public.avatar_assets from anon, authenticated;

grant select on public.user_blocks to authenticated;
grant select on public.friendships to authenticated;
grant select on public.user_presence to authenticated;
grant select on public.avatar_assets to authenticated;

grant select, delete on public.avatars to authenticated;
grant insert (user_id, character_type, body_model_id, config_version, asset_version, face_config, hair_config,
              skin_config, body_config, outfit_config, accessories_config, animation_config, thumbnail_url)
  on public.avatars to authenticated;
grant update (character_type, body_model_id, config_version, asset_version, face_config, hair_config,
              skin_config, body_config, outfit_config, accessories_config, animation_config, thumbnail_url)
  on public.avatars to authenticated;

grant select, delete on public.avatar_saved_looks to authenticated;
grant insert (user_id, name, config_version, outfit_config, accessories_config) on public.avatar_saved_looks to authenticated;
grant update (name, config_version, outfit_config, accessories_config) on public.avatar_saved_looks to authenticated;

grant select, delete on public.user_favorites to authenticated;
grant insert (user_id, kind, target_id) on public.user_favorites to authenticated;

revoke execute on function public.is_blocked_between(uuid, uuid), public.are_friends(uuid, uuid),
  public.can_see_presence(uuid), public.limit_saved_looks(), public.limit_favorites() from public, anon, authenticated;
-- can_view_profile / can_see_presence are used by policies, which run as the caller.
grant execute on function public.can_view_profile(uuid), public.can_see_presence(uuid), public.is_blocked_between(uuid, uuid),
  public.are_friends(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Friend / block / presence / search functions. Every one validates on the server and uses
-- auth.uid(), never a user id supplied by the client, for "who is acting".
-- Errors are short stable codes in the exception message; the app maps them to wording.
-- ---------------------------------------------------------------------------

create or replace function public.send_friend_request(target uuid)
returns text  -- 'pending' (request sent) or 'accepted' (the other person had already asked you)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me       uuid := (select auth.uid());
  existing public.friendships;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if target is null or target = me then raise exception 'self_request' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if public.is_blocked_between(me, target) then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  select * into existing from public.friendships f
   where f.user_low = least(me, target) and f.user_high = greatest(me, target);
  if found then
    if existing.status = 'accepted' then raise exception 'already_friends' using errcode = 'P0001'; end if;
    if existing.requester_id = me then raise exception 'already_requested' using errcode = 'P0001'; end if;
    -- They already asked me: asking back means yes.
    update public.friendships set status = 'accepted', responded_at = now() where id = existing.id;
    return 'accepted';
  end if;

  if not coalesce((select s.allow_friend_requests from public.user_privacy_settings s where s.user_id = target), true) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if (select count(*) from public.friendships f where f.requester_id = me and f.status = 'pending') >= 50 then
    raise exception 'too_many_requests' using errcode = 'P0001';
  end if;

  begin
    insert into public.friendships (requester_id, addressee_id) values (me, target);
  exception when unique_violation then
    raise exception 'already_requested' using errcode = 'P0001';
  end;
  return 'pending';
end;
$$;

create or replace function public.respond_friend_request(request_id uuid, accept boolean)
returns text  -- 'accepted' or 'declined'
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  hit uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if accept then
    update public.friendships set status = 'accepted', responded_at = now()
     where id = request_id and addressee_id = me and status = 'pending'
     returning id into hit;
    if hit is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    return 'accepted';
  end if;
  delete from public.friendships
   where id = request_id and addressee_id = me and status = 'pending'
   returning id into hit;
  if hit is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return 'declined';
end;
$$;

create or replace function public.cancel_friend_request(request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  hit uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  delete from public.friendships
   where id = request_id and requester_id = me and status = 'pending'
   returning id into hit;
  if hit is null then raise exception 'not_found' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.remove_friend(other uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  hit uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  delete from public.friendships f
   where f.status = 'accepted' and f.user_low = least(me, other) and f.user_high = greatest(me, other)
   returning f.id into hit;
  if hit is null then raise exception 'not_found' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.block_user(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if target is null or target = me then raise exception 'self_request' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
  -- A block ends any friendship or pending request between the two.
  delete from public.friendships f where f.user_low = least(me, target) and f.user_high = greatest(me, target);
end;
$$;

create or replace function public.unblock_user(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  delete from public.user_blocks where blocker_id = (select auth.uid()) and blocked_id = target;
end;
$$;

create or replace function public.touch_presence()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  insert into public.user_presence (user_id, last_seen_at) values ((select auth.uid()), now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;
end;
$$;

-- Lists. Each returns a minimal "card" (name + photo) so people involved in a relationship can
-- recognise each other even when the full profile is not visible to them.
create or replace function public.list_friends()
returns table (user_id uuid, username text, display_name text, avatar_url text, since timestamptz,
               last_seen_at timestamptz, online boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.avatar_url, f.responded_at,
         case when s.show_online_status then pr.last_seen_at end,
         coalesce(s.show_online_status and pr.last_seen_at > now() - interval '2 minutes', false)
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end
  left join public.user_privacy_settings s on s.user_id = p.id
  left join public.user_presence pr on pr.user_id = p.id
  where f.status = 'accepted'
    and (select auth.uid()) in (f.requester_id, f.addressee_id)
    and not public.is_blocked_between(p.id, (select auth.uid()))
  order by 7 desc, lower(coalesce(p.display_name, p.username));
$$;

create or replace function public.list_friend_requests(direction text)
returns table (id uuid, user_id uuid, username text, display_name text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, p.id, p.username, p.display_name, p.avatar_url, f.created_at
  from public.friendships f
  join public.profiles p on p.id = case when direction = 'incoming' then f.requester_id else f.addressee_id end
  where f.status = 'pending'
    and ((direction = 'incoming' and f.addressee_id = (select auth.uid()))
      or (direction = 'outgoing' and f.requester_id = (select auth.uid())))
    and not public.is_blocked_between(p.id, (select auth.uid()))
  order by f.created_at desc;
$$;

create or replace function public.list_blocked_users()
returns table (user_id uuid, username text, display_name text, avatar_url text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.avatar_url, b.created_at
  from public.user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by b.created_at desc;
$$;

-- Search by username or display name. Finds everyone who has not chosen 'private', except
-- people in a block with the caller. Returns the card only, never bio, cover or settings.
create or replace function public.search_users(term text, max_results integer default 20)
returns table (user_id uuid, username text, display_name text, avatar_url text, relation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me      uuid := (select auth.uid());
  cleaned text := lower(btrim(regexp_replace(coalesce(term, ''), '^@+', '')));
  pattern text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(cleaned) < 2 or char_length(cleaned) > 40 then return; end if;
  -- Escape LIKE wildcards so "%" or "_" in the search are plain characters.
  pattern := replace(replace(replace(cleaned, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select p.id, p.username, p.display_name, p.avatar_url,
           case
             when f.status = 'accepted' then 'friends'
             when f.status = 'pending' and f.requester_id = me then 'outgoing'
             when f.status = 'pending' then 'incoming'
             else 'none'
           end
    from public.profiles p
    left join public.user_privacy_settings s on s.user_id = p.id
    left join public.friendships f on f.user_low = least(me, p.id) and f.user_high = greatest(me, p.id)
    where p.id <> me
      and coalesce(s.profile_visibility, 'friends') <> 'private'
      and not public.is_blocked_between(p.id, me)
      and (p.username like pattern || '%' escape '\'
           or lower(coalesce(p.display_name, '')) like '%' || pattern || '%' escape '\')
    order by (p.username = cleaned) desc, p.username
    limit greatest(1, least(coalesce(max_results, 20), 50));
end;
$$;

create or replace function public.get_relationship(target uuid)
returns table (relation text, request_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when target = (select auth.uid()) then 'self'
      when exists (select 1 from public.user_blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = target) then 'blocked'
      when public.is_blocked_between(target, (select auth.uid())) then 'unavailable'
      when f.status = 'accepted' then 'friends'
      when f.status = 'pending' and f.requester_id = (select auth.uid()) then 'outgoing'
      when f.status = 'pending' then 'incoming'
      else 'none'
    end,
    f.id
  from (select 1) x
  left join public.friendships f
    on f.user_low = least((select auth.uid()), target) and f.user_high = greatest((select auth.uid()), target);
$$;

-- Null when the caller may not see the profile, so friend counts of private profiles stay private.
create or replace function public.friend_count(target uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.can_view_profile(target) then
    (select count(*)::integer from public.friendships f
      where f.status = 'accepted' and target in (f.requester_id, f.addressee_id))
  end;
$$;

revoke execute on function
  public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean), public.cancel_friend_request(uuid),
  public.remove_friend(uuid), public.block_user(uuid), public.unblock_user(uuid), public.touch_presence(),
  public.list_friends(), public.list_friend_requests(text), public.list_blocked_users(),
  public.search_users(text, integer), public.get_relationship(uuid), public.friend_count(uuid)
  from public, anon;
grant execute on function
  public.send_friend_request(uuid), public.respond_friend_request(uuid, boolean), public.cancel_friend_request(uuid),
  public.remove_friend(uuid), public.block_user(uuid), public.unblock_user(uuid), public.touch_presence(),
  public.list_friends(), public.list_friend_requests(text), public.list_blocked_users(),
  public.search_users(text, integer), public.get_relationship(uuid), public.friend_count(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Storage
--   avatar-thumbnails: public read, writes only inside "<user id>/" (small images).
--   avatar-assets:     public read (models/textures are not secret and are cache-friendly);
--                      NO client write policy at all. Only the project owner uploads, in the
--                      dashboard, and only files whose licence is recorded in avatar_assets.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatar-thumbnails', 'avatar-thumbnails', true, 1048576, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatar-assets', 'avatar-assets', true, 26214400,
   array['model/gltf-binary', 'image/png', 'image/jpeg', 'image/webp', 'image/ktx2', 'application/json'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

do $$
declare
  bucket text := 'avatar-thumbnails';
begin
  execute format('drop policy if exists %I on storage.objects', bucket || '_select_own');
  execute format('drop policy if exists %I on storage.objects', bucket || '_insert_own');
  execute format('drop policy if exists %I on storage.objects', bucket || '_update_own');
  execute format('drop policy if exists %I on storage.objects', bucket || '_delete_own');
  execute format(
    'create policy %I on storage.objects for select to authenticated
       using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
    bucket || '_select_own', bucket);
  execute format(
    'create policy %I on storage.objects for insert to authenticated
       with check (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
    bucket || '_insert_own', bucket);
  execute format(
    'create policy %I on storage.objects for update to authenticated
       using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)
       with check (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
    bucket || '_update_own', bucket, bucket);
  execute format(
    'create policy %I on storage.objects for delete to authenticated
       using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
    bucket || '_delete_own', bucket);
end;
$$;
