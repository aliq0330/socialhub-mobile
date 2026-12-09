-- SocialHub chat, part 2 of 3: communities, channels, membership, join requests, invites, moderation.
--
-- Apply AFTER 20260601000000_chat_core.sql. Idempotent.
-- A community channel owns a `conversations` row of type 'channel' (same message system as direct and group chats). This file
-- replaces the five `_channel_*` stubs of part 1 so the shared message functions (send_message, list_messages, reactions,
-- search, receipts, realtime topic authorisation) know who may read and post in a channel. Clients get SELECT on a few tables
-- and no direct writes; everything changes through SECURITY DEFINER functions that use auth.uid().
-- To undo: supabase/rollback/20260602000000_communities.down.sql

create table if not exists public.communities (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 2 and 50),
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  description  text check (description is null or char_length(description) <= 500),
  avatar_path  text check (avatar_path is null or char_length(avatar_path) <= 300),
  cover_path   text check (cover_path is null or char_length(cover_path) <= 300),
  category     text not null default 'other'
                 check (category in ('gaming', 'music', 'tech', 'learning', 'creators', 'social', 'sports', 'art', 'other')),
  visibility   text not null default 'public' check (visibility in ('public', 'private', 'invite_only')),
  discoverable boolean not null default true,
  owner_id     uuid references auth.users (id) on delete set null,
  rules        text check (rules is null or char_length(rules) <= 2000),
  member_count integer not null default 0 check (member_count >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  closed_at    timestamptz
);
create index if not exists communities_discover_idx on public.communities (member_count desc) where visibility = 'public' and discoverable and closed_at is null;
create index if not exists communities_new_idx on public.communities (created_at desc) where visibility = 'public' and discoverable and closed_at is null;
create index if not exists communities_name_idx on public.communities (lower(name) text_pattern_ops);

create table if not exists public.community_members (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  status       text not null default 'active' check (status in ('active', 'banned')),
  joined_at    timestamptz not null default now(),
  muted_until  timestamptz,
  invited_by   uuid references auth.users (id) on delete set null,
  primary key (community_id, user_id)
);
create index if not exists community_members_user_idx on public.community_members (user_id) where status = 'active';

create table if not exists public.community_join_requests (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  message      text check (message is null or char_length(message) <= 300),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by   uuid references auth.users (id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists community_join_requests_pending_idx on public.community_join_requests (community_id, user_id) where status = 'pending';
create index if not exists community_join_requests_community_idx on public.community_join_requests (community_id, status);

create table if not exists public.community_channels (
  id              uuid primary key default gen_random_uuid(),
  community_id    uuid not null references public.communities (id) on delete cascade,
  conversation_id uuid not null unique references public.conversations (id) on delete cascade,
  name            text not null check (name ~ '^[a-z0-9][a-z0-9-]{0,38}$'),
  description     text check (description is null or char_length(description) <= 200),
  type            text not null default 'text' check (type in ('text', 'announcement', 'voice', 'event', 'media')),
  position        integer not null default 0,
  access          text not null default 'everyone' check (access in ('everyone', 'roles', 'admins', 'invited')),
  allowed_roles   text[] not null default '{}' check (allowed_roles <@ array['admin', 'moderator', 'member']),
  who_can_post    text not null default 'everyone' check (who_can_post in ('everyone', 'moderators', 'admins')),
  reactions_enabled boolean not null default true,
  event_id        uuid references public.world_events (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (community_id, name)
);
create index if not exists community_channels_community_idx on public.community_channels (community_id, position);

create table if not exists public.channel_members (
  channel_id uuid not null references public.community_channels (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  added_by   uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

create table if not exists public.community_invites (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  token_hash   text not null unique,
  created_by   uuid references auth.users (id) on delete set null,
  expires_at   timestamptz not null,
  max_uses     integer check (max_uses is null or max_uses between 1 and 10000),
  use_count    integer not null default 0 check (use_count >= 0),
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists community_invites_community_idx on public.community_invites (community_id);

-- A targeted invitation to one person (no token: the invited user accepts it from their notifications/inbox).
create table if not exists public.community_user_invites (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  invited_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '14 days',
  unique (community_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public._cm_role(cid uuid, uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.community_members m
    join public.communities c on c.id = m.community_id
   where m.community_id = cid and m.user_id = uid and m.status = 'active' and c.closed_at is null;
$$;

create or replace function public._cm_can(cid uuid, uid uuid, perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public._role_can('community', public._cm_role(cid, uid), perm), false);
$$;

create or replace function public._cm_rank(cid uuid, uid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select public._role_rank(coalesce(public._cm_role(cid, uid), 'none'));
$$;

create or replace function public._recount_community(cid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.communities c set member_count = (select count(*) from public.community_members m where m.community_id = c.id and m.status = 'active') where c.id = cid;
$$;

-- Whether `uid` may open channel `chid` (listing and reading).
create or replace function public._can_access_channel(chid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare ch public.community_channels; r text;
begin
  select * into ch from public.community_channels x where x.id = chid;
  if not found then return false; end if;
  r := public._cm_role(ch.community_id, uid);
  if r is null then return false; end if;
  if public._role_rank(r) >= 3 then return true; end if;   -- owner and admins see every channel
  return case ch.access
    when 'everyone' then true
    when 'roles' then r = any (ch.allowed_roles)
    when 'invited' then exists (select 1 from public.channel_members cm where cm.channel_id = chid and cm.user_id = uid)
    else false
  end;
end;
$$;

create or replace function public._channel_can_read(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public._can_access_channel(ch.id, uid) and ch.type <> 'voice' from public.community_channels ch where ch.conversation_id = cid), false);
$$;

create or replace function public._channel_can_post(cid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare ch public.community_channels; m public.community_members; r text;
begin
  select * into ch from public.community_channels x where x.conversation_id = cid;
  if not found or ch.type = 'voice' or not public._can_access_channel(ch.id, uid) then return false; end if;
  select * into m from public.community_members x where x.community_id = ch.community_id and x.user_id = uid and x.status = 'active';
  if m.muted_until is not null and m.muted_until > now() then return false; end if;
  r := m.role;
  if ch.type = 'announcement' then return public._role_can('community', r, 'post_announcements'); end if;
  return case ch.who_can_post
    when 'everyone' then true
    when 'moderators' then public._role_rank(r) >= 2
    else public._role_rank(r) >= 3
  end;
end;
$$;

create or replace function public._channel_can_moderate(cid uuid, actor uuid, sender uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public._cm_can(ch.community_id, actor, 'moderate_messages')
                          and public._cm_rank(ch.community_id, actor) > public._cm_rank(ch.community_id, sender)
                     from public.community_channels ch where ch.conversation_id = cid), false);
$$;

create or replace function public._channel_can_pin(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public._cm_can(ch.community_id, uid, 'pin_messages') from public.community_channels ch where ch.conversation_id = cid), false);
$$;

create or replace function public._channel_can_react(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select ch.reactions_enabled and public._can_access_channel(ch.id, uid) and ch.type <> 'voice'
                     from public.community_channels ch where ch.conversation_id = cid), false);
$$;

create or replace function public._assert_cm(cid uuid, me uuid, perm text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.communities c where c.id = cid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  r := public._cm_role(cid, me);
  if r is null then raise exception 'not_member' using errcode = 'P0001'; end if;
  if perm is not null and not public._role_can('community', r, perm) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return r;
end;
$$;

-- Policy-facing wrappers (policies run as the caller, so they cannot call the internal helpers that take an arbitrary user id).
create or replace function public.is_community_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public._cm_role(cid, (select auth.uid())) is not null $$;
create or replace function public.can_access_channel(chid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public._can_access_channel(chid, (select auth.uid())) $$;

-- Policy-facing: may the caller see this community row?
create or replace function public.can_view_community(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.communities c where c.id = cid and c.closed_at is null
                   and (c.visibility = 'public' or public._cm_role(c.id, (select auth.uid())) is not null));
$$;

create or replace function public._slugify(src text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(lower(translate(src, 'çğıöşüÇĞİÖŞÜ', 'cgiosuCGIOSU')), '[^a-z0-9]+', '-', 'g'), '-{2,}', '-', 'g'), '-');
$$;

create or replace function public._add_cm(cid uuid, uid uuid, invited uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.communities; ex public.community_members;
begin
  select * into c from public.communities where id = cid for update;
  select * into ex from public.community_members where community_id = cid and user_id = uid;
  if found and ex.status = 'banned' then raise exception 'banned' using errcode = 'P0001'; end if;
  if found then return; end if;
  if c.member_count >= public._limit('community_max_members') then raise exception 'community_full' using errcode = 'P0001'; end if;
  insert into public.community_members (community_id, user_id, role, invited_by) values (cid, uid, 'member', invited);
  perform public._recount_community(cid);
end;
$$;

-- ---------------------------------------------------------------------------
-- Channels (a channel is a community_channels row + its conversation)
-- ---------------------------------------------------------------------------

create or replace function public._make_channel(cid uuid, ch_name text, ch_desc text, ch_type text, ch_access text, roles text[], poster text, uid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare conv uuid; chid uuid; pos integer;
begin
  insert into public.conversations (type, title, created_by, max_members) values ('channel', ch_name, uid, 5000) returning id into conv;
  select coalesce(max(position), -1) + 1 into pos from public.community_channels where community_id = cid;
  insert into public.community_channels (community_id, conversation_id, name, description, type, position, access, allowed_roles, who_can_post)
    values (cid, conv, ch_name, ch_desc, ch_type, pos, ch_access, coalesce(roles, '{}'), poster) returning id into chid;
  return chid;
end;
$$;

create or replace function public.create_channel(cid uuid, ch_name text, ch_type text default 'text', ch_description text default null,
  ch_access text default 'everyone', roles text[] default '{}', poster text default 'everyone') returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n text := lower(btrim(coalesce(ch_name, ''))); chid uuid;
begin
  perform public._assert_cm(cid, me, 'manage_channels');
  if n !~ '^[a-z0-9][a-z0-9-]{0,38}$' or ch_type not in ('text', 'announcement', 'voice', 'event', 'media')
     or ch_access not in ('everyone', 'roles', 'admins', 'invited') or poster not in ('everyone', 'moderators', 'admins')
     or (ch_description is not null and char_length(ch_description) > 200) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if (select count(*) from public.community_channels c where c.community_id = cid) >= 50 then raise exception 'too_many_channels' using errcode = 'P0001'; end if;
  if exists (select 1 from public.community_channels c where c.community_id = cid and c.name = n) then raise exception 'name_taken' using errcode = 'P0001'; end if;
  perform public._check_rate('channel_create');
  chid := public._make_channel(cid, n, nullif(btrim(coalesce(ch_description, '')), ''), ch_type, ch_access, roles, poster, me);
  return chid;
end;
$$;

create or replace function public.update_channel(chid uuid, ch_name text default null, ch_description text default null, ch_access text default null,
  roles text[] default null, poster text default null, reactions boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); ch public.community_channels; n text := lower(btrim(coalesce(ch_name, '')));
begin
  select * into ch from public.community_channels where id = chid;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_cm(ch.community_id, me, 'manage_channels');
  if (ch_name is not null and n !~ '^[a-z0-9][a-z0-9-]{0,38}$') or (ch_access is not null and ch_access not in ('everyone', 'roles', 'admins', 'invited'))
     or (poster is not null and poster not in ('everyone', 'moderators', 'admins')) or (ch_description is not null and char_length(ch_description) > 200) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if ch_name is not null and exists (select 1 from public.community_channels c where c.community_id = ch.community_id and c.name = n and c.id <> chid) then raise exception 'name_taken' using errcode = 'P0001'; end if;
  update public.community_channels set name = case when ch_name is null then name else n end,
    description = case when ch_description is null then description else nullif(btrim(ch_description), '') end,
    access = coalesce(ch_access, access), allowed_roles = coalesce(roles, allowed_roles), who_can_post = coalesce(poster, who_can_post),
    reactions_enabled = coalesce(reactions, reactions_enabled), updated_at = now() where id = chid;
  if ch_name is not null then update public.conversations set title = n where id = ch.conversation_id; end if;
end;
$$;

create or replace function public.delete_channel(chid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); ch public.community_channels;
begin
  select * into ch from public.community_channels where id = chid;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_cm(ch.community_id, me, 'manage_channels');
  delete from public.conversations where id = ch.conversation_id;   -- cascades to the channel row and every message
end;
$$;

create or replace function public.reorder_channels(cid uuid, ordered_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); i integer := 0; x uuid;
begin
  perform public._assert_cm(cid, me, 'manage_channels');
  foreach x in array coalesce(ordered_ids, '{}') loop
    update public.community_channels set position = i where id = x and community_id = cid;
    i := i + 1;
  end loop;
end;
$$;

create or replace function public.set_channel_member(chid uuid, target uuid, present boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); ch public.community_channels;
begin
  select * into ch from public.community_channels where id = chid;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_cm(ch.community_id, me, 'manage_channels');
  if public._cm_role(ch.community_id, target) is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if present then insert into public.channel_members (channel_id, user_id, added_by) values (chid, target, me) on conflict do nothing;
  else delete from public.channel_members where channel_id = chid and user_id = target; end if;
end;
$$;

create or replace function public.list_channels(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, null);
  return coalesce((select jsonb_agg(jsonb_build_object('id', ch.id, 'conversation_id', ch.conversation_id, 'name', ch.name, 'description', ch.description,
      'type', ch.type, 'position', ch.position, 'access', ch.access, 'allowed_roles', ch.allowed_roles, 'who_can_post', ch.who_can_post,
      'reactions_enabled', ch.reactions_enabled, 'event_id', ch.event_id,
      'can_post', public._channel_can_post(ch.conversation_id, me),
      'last_message_at', c.last_message_at, 'last_message_seq', c.last_message_seq,
      'has_unread', c.last_message_seq > coalesce(s.last_read_seq, 0) and c.last_message_sender is distinct from me,
      'is_muted', coalesce(s.is_muted, false)) order by ch.position, ch.created_at)
    from public.community_channels ch join public.conversations c on c.id = ch.conversation_id
    left join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
   where ch.community_id = cid and public._can_access_channel(ch.id, me)), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Communities
-- ---------------------------------------------------------------------------

create or replace function public.create_community(com_name text, com_slug text default null, com_description text default null, com_category text default 'other',
  com_visibility text default 'public', com_rules text default null, com_discoverable boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n text := btrim(coalesce(com_name, '')); sl text; cid uuid; base text; i integer := 0;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(n) not between 2 and 50 or com_category not in ('gaming', 'music', 'tech', 'learning', 'creators', 'social', 'sports', 'art', 'other')
     or com_visibility not in ('public', 'private', 'invite_only') or (com_description is not null and char_length(com_description) > 500)
     or (com_rules is not null and char_length(com_rules) > 2000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  base := coalesce(nullif(lower(btrim(com_slug)), ''), public._slugify(n));
  if base !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('community_create');
  sl := base;
  while exists (select 1 from public.communities c where c.slug = sl) loop
    if com_slug is not null and btrim(com_slug) <> '' then raise exception 'slug_taken' using errcode = 'P0001'; end if;
    i := i + 1; sl := left(base, 34) || '-' || i;
  end loop;
  insert into public.communities (name, slug, description, category, visibility, discoverable, owner_id, rules)
    values (n, sl, nullif(btrim(coalesce(com_description, '')), ''), com_category, com_visibility, com_discoverable and com_visibility = 'public', me, nullif(btrim(coalesce(com_rules, '')), ''))
    returning id into cid;
  insert into public.community_members (community_id, user_id, role) values (cid, me, 'owner');
  perform public._recount_community(cid);
  perform public._make_channel(cid, 'general', null, 'text', 'everyone', '{}', 'everyone', me);
  perform public._make_channel(cid, 'announcements', null, 'announcement', 'everyone', '{}', 'moderators', me);
  return jsonb_build_object('id', cid, 'slug', sl);
end;
$$;

create or replace function public.update_community(cid uuid, com_name text default null, com_description text default null, com_category text default null,
  com_visibility text default null, com_rules text default null, com_discoverable boolean default null, com_avatar_path text default null,
  com_cover_path text default null, clear_avatar boolean default false, clear_cover boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'manage_settings');
  if (com_name is not null and char_length(btrim(com_name)) not between 2 and 50)
     or (com_category is not null and com_category not in ('gaming', 'music', 'tech', 'learning', 'creators', 'social', 'sports', 'art', 'other'))
     or (com_visibility is not null and com_visibility not in ('public', 'private', 'invite_only'))
     or (com_description is not null and char_length(com_description) > 500) or (com_rules is not null and char_length(com_rules) > 2000)
     or (com_avatar_path is not null and com_avatar_path !~ ('^' || cid::text || '/[0-9a-f-]{36}\.[a-z0-9]{2,5}$'))
     or (com_cover_path is not null and com_cover_path !~ ('^' || cid::text || '/[0-9a-f-]{36}\.[a-z0-9]{2,5}$')) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  -- changing visibility is an owner decision (it can expose or hide the whole community)
  if com_visibility is not null and public._cm_role(cid, me) <> 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.communities set
    name = case when com_name is null then name else btrim(com_name) end,
    description = case when com_description is null then description else nullif(btrim(com_description), '') end,
    category = coalesce(com_category, category), visibility = coalesce(com_visibility, visibility),
    rules = case when com_rules is null then rules else nullif(btrim(com_rules), '') end,
    discoverable = case when coalesce(com_visibility, visibility) <> 'public' then false else coalesce(com_discoverable, discoverable) end,
    avatar_path = case when clear_avatar then null when com_avatar_path is not null then com_avatar_path else avatar_path end,
    cover_path = case when clear_cover then null when com_cover_path is not null then com_cover_path else cover_path end,
    updated_at = now()
  where id = cid;
end;
$$;

create or replace function public.close_community(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'delete_community');
  update public.communities set closed_at = now(), updated_at = now() where id = cid;
end;
$$;

create or replace function public.transfer_community_ownership(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'transfer_ownership');
  if target = me or public._cm_role(cid, target) is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.community_members set role = 'admin' where community_id = cid and user_id = me;
  update public.community_members set role = 'owner' where community_id = cid and user_id = target;
  update public.communities set owner_id = target, updated_at = now() where id = cid;
end;
$$;

create or replace function public._community_card(c public.communities, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'description', c.description, 'avatar_path', c.avatar_path, 'cover_path', c.cover_path,
    'category', c.category, 'visibility', c.visibility, 'member_count', c.member_count, 'created_at', c.created_at,
    'my_role', public._cm_role(c.id, me),
    'my_status', coalesce((select m.status from public.community_members m where m.community_id = c.id and m.user_id = me), 'none'),
    'request_status', (select r.status from public.community_join_requests r where r.community_id = c.id and r.user_id = me and r.status = 'pending'));
$$;

create or replace function public.discover_communities(search text default null, cat text default null, sort text default 'popular', lim integer default 20, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); pattern text; term text := btrim(coalesce(search, ''));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(term) > 60 or (cat is not null and cat not in ('gaming', 'music', 'tech', 'learning', 'creators', 'social', 'sports', 'art', 'other')) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  pattern := replace(replace(replace(lower(term), '\', '\\'), '%', '\%'), '_', '\_');
  return coalesce((select jsonb_agg(public._community_card(x.c, me) order by case when sort = 'new' then extract(epoch from (x.c).created_at) else (x.c).member_count end desc, (x.c).name)
    from (select c from public.communities c
           where c.visibility = 'public' and c.discoverable and c.closed_at is null
             and (cat is null or c.category = cat)
             and (term = '' or lower(c.name) like '%' || pattern || '%' escape '\' or lower(coalesce(c.description, '')) like '%' || pattern || '%' escape '\')
           order by case when sort = 'new' then extract(epoch from c.created_at) else c.member_count end desc, c.name
           limit greatest(1, least(coalesce(lim, 20), 50)) offset greatest(0, coalesce(off, 0))) x), '[]'::jsonb);
end;
$$;

create or replace function public.my_communities() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._community_card(x.c, me) order by (x.c).name)
    from (select c from public.communities c join public.community_members m on m.community_id = c.id
           where m.user_id = me and m.status = 'active' and c.closed_at is null limit 100) x), '[]'::jsonb);
end;
$$;

-- Preview by id or slug. Members and public communities: full card + rules. Private / invite-only: a minimal card only (no rules, no channels).
create or replace function public.get_community(ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.communities; card jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.communities x where (x.id = public.try_uuid(ref) or x.slug = lower(ref)) and x.closed_at is null limit 1;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if (select m.status from public.community_members m where m.community_id = c.id and m.user_id = me) = 'banned' then raise exception 'banned' using errcode = 'P0001'; end if;
  card := public._community_card(c, me);
  if c.visibility = 'public' or public._cm_role(c.id, me) is not null then
    return card || jsonb_build_object('rules', c.rules, 'owner_id', c.owner_id, 'full', true);
  end if;
  return (card - 'cover_path') || jsonb_build_object('full', false);
end;
$$;

create or replace function public.join_community(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.communities;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.communities x where x.id = cid and x.closed_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.visibility <> 'public' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  perform public._add_cm(cid, me, null);
end;
$$;

create or replace function public.request_join(cid uuid, note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.communities; rid uuid; st text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.communities x where x.id = cid and x.closed_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if c.visibility <> 'private' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if note is not null and char_length(note) > 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select m.status into st from public.community_members m where m.community_id = cid and m.user_id = me;
  if st = 'banned' then raise exception 'banned' using errcode = 'P0001'; end if;
  if st = 'active' then raise exception 'already_member' using errcode = 'P0001'; end if;
  perform public._check_rate('join_request');
  insert into public.community_join_requests (community_id, user_id, message) values (cid, me, nullif(btrim(coalesce(note, '')), ''))
    on conflict (community_id, user_id) where status = 'pending' do nothing returning id into rid;
  if rid is null then select r.id into rid from public.community_join_requests r where r.community_id = cid and r.user_id = me and r.status = 'pending'; return rid; end if;
  insert into public.notification_events (user_id, type, params, dedupe_key)
    select m.user_id, 'community_join_request', jsonb_build_object('community_name', c.name, 'sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = me)),
           'jreq:' || rid::text || ':' || m.user_id::text
      from public.community_members m where m.community_id = cid and m.status = 'active' and m.role in ('owner', 'admin', 'moderator')
     limit 20
    on conflict (user_id, dedupe_key) do nothing;
  return rid;
end;
$$;

create or replace function public.cancel_join_request(cid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.community_join_requests set status = 'cancelled', decided_at = now()
   where community_id = cid and user_id = (select auth.uid()) and status = 'pending';
$$;

create or replace function public.list_join_requests(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'review_requests');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'user_id', r.user_id, 'message', r.message, 'created_at', r.created_at,
            'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) order by r.created_at)
     from public.community_join_requests r join public.profiles p on p.id = r.user_id where r.community_id = cid and r.status = 'pending'), '[]'::jsonb);
end;
$$;

create or replace function public.review_join_request(request_id uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.community_join_requests; c public.communities;
begin
  select * into r from public.community_join_requests x where x.id = request_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_cm(r.community_id, me, 'review_requests');
  if r.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;
  select * into c from public.communities where id = r.community_id;
  if approve then perform public._add_cm(r.community_id, r.user_id, me); end if;
  update public.community_join_requests set status = case when approve then 'approved' else 'rejected' end, decided_by = me, decided_at = now() where id = request_id;
  insert into public.notification_events (user_id, type, params, dedupe_key)
    values (r.user_id, case when approve then 'community_request_approved' else 'community_request_rejected' end, jsonb_build_object('community_name', c.name), 'jdec:' || request_id::text)
    on conflict (user_id, dedupe_key) do nothing;
end;
$$;

-- Invite links and targeted invitations
create or replace function public.create_community_invite(cid uuid, ttl_hours integer default 72, uses integer default null) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); tok text;
begin
  perform public._assert_cm(cid, me, 'manage_invites');
  if ttl_hours is null or ttl_hours not between 1 and 720 or (uses is not null and uses not between 1 and 10000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('community_invite_create');
  tok := public._new_token();
  insert into public.community_invites (community_id, token_hash, created_by, expires_at, max_uses) values (cid, public._hash_token(tok), me, now() + make_interval(hours => ttl_hours), uses);
  return tok;
end;
$$;

create or replace function public.revoke_community_invite(invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); cid uuid;
begin
  select community_id into cid from public.community_invites where id = invite_id;
  if cid is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_cm(cid, me, 'manage_invites');
  update public.community_invites set revoked_at = now() where id = invite_id and revoked_at is null;
end;
$$;

create or replace function public.list_community_invites(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'manage_invites');
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'expires_at', i.expires_at, 'max_uses', i.max_uses, 'use_count', i.use_count, 'revoked_at', i.revoked_at,
            'created_at', i.created_at, 'created_by', i.created_by) order by i.created_at desc) from public.community_invites i where i.community_id = cid), '[]'::jsonb);
end;
$$;

-- What a token leads to (shown before the user decides to join). Reveals only the minimal card, and only for a usable token.
create or replace function public.preview_community_invite(token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); i public.community_invites; c public.communities;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into i from public.community_invites g where g.token_hash = public._hash_token(coalesce(token, ''));
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if i.revoked_at is not null then raise exception 'invite_revoked' using errcode = 'P0001'; end if;
  if i.expires_at <= now() then raise exception 'invite_expired' using errcode = 'P0001'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'invite_used_up' using errcode = 'P0001'; end if;
  select * into c from public.communities where id = i.community_id and closed_at is null;
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  return (public._community_card(c, me) - 'cover_path');
end;
$$;

create or replace function public.join_community_by_invite(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); i public.community_invites;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into i from public.community_invites g where g.token_hash = public._hash_token(coalesce(token, '')) for update;
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if i.revoked_at is not null then raise exception 'invite_revoked' using errcode = 'P0001'; end if;
  if i.expires_at <= now() then raise exception 'invite_expired' using errcode = 'P0001'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'invite_used_up' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.communities c where c.id = i.community_id and c.closed_at is null) then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if public._cm_role(i.community_id, me) is not null then return i.community_id; end if;
  perform public._add_cm(i.community_id, me, i.created_by);
  update public.community_invites set use_count = use_count + 1 where id = i.id;
  return i.community_id;
end;
$$;

create or replace function public.invite_to_community(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.communities;
begin
  perform public._assert_cm(cid, me, 'manage_invites');
  select * into c from public.communities where id = cid;
  if target = me or not exists (select 1 from public.profiles p where p.id = target) or public.is_blocked_between(me, target) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if public._cm_role(cid, target) is not null or exists (select 1 from public.community_members m where m.community_id = cid and m.user_id = target and m.status = 'banned') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('community_invite_create');
  insert into public.community_user_invites (community_id, user_id, invited_by) values (cid, target, me)
    on conflict (community_id, user_id) do update set invited_by = me, expires_at = now() + interval '14 days', created_at = now();
  insert into public.notification_events (user_id, type, params, dedupe_key)
    values (target, 'community_invite', jsonb_build_object('community_name', c.name, 'sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = me), 'community_id', cid),
            'cinv:' || cid::text || ':' || target::text || ':' || extract(epoch from now())::bigint::text)
    on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.list_my_community_invites() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'community', public._community_card(c, me) - 'cover_path', 'invited_by', i.invited_by,
           'created_at', i.created_at) order by i.created_at desc)
     from public.community_user_invites i join public.communities c on c.id = i.community_id and c.closed_at is null where i.user_id = me and i.expires_at > now()), '[]'::jsonb);
end;
$$;

create or replace function public.respond_community_invite(invite_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); i public.community_user_invites;
begin
  select * into i from public.community_user_invites x where x.id = invite_id and x.user_id = me;
  if not found or i.expires_at <= now() then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if accept then perform public._add_cm(i.community_id, me, i.invited_by); end if;
  delete from public.community_user_invites where id = invite_id;
end;
$$;

-- Members
create or replace function public.leave_community(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r text;
begin
  r := public._assert_cm(cid, me, null);
  if r = 'owner' then raise exception 'owner_must_transfer' using errcode = 'P0001'; end if;
  delete from public.community_members where community_id = cid and user_id = me;
  delete from public.channel_members where user_id = me and channel_id in (select id from public.community_channels where community_id = cid);
  perform public._recount_community(cid);
end;
$$;

create or replace function public.list_community_members(cid uuid, lim integer default 50, off integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, null);
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'status', m.status, 'joined_at', m.joined_at, 'muted_until', m.muted_until,
            'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) order by public._role_rank(m.role) desc, p.username)
     from (select * from public.community_members x where x.community_id = cid and (x.status = 'active' or public._cm_can(cid, me, 'manage_members'))
            order by public._role_rank(x.role) desc, x.joined_at limit greatest(1, least(coalesce(lim, 50), 100)) offset greatest(0, coalesce(off, 0))) m
     join public.profiles p on p.id = m.user_id), '[]'::jsonb);
end;
$$;

create or replace function public.set_community_role(cid uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); tr text;
begin
  perform public._assert_cm(cid, me, 'assign_roles');
  if new_role not in ('admin', 'moderator', 'member') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  tr := public._cm_role(cid, target);
  if tr is null or target = me or tr = 'owner' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.community_members set role = new_role where community_id = cid and user_id = target;
end;
$$;

create or replace function public._assert_can_act_on(cid uuid, me uuid, target uuid, perm text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare mr text; tr text;
begin
  mr := public._assert_cm(cid, me, perm);
  tr := public._cm_role(cid, target);
  if target = me or (tr is null and not exists (select 1 from public.community_members m where m.community_id = cid and m.user_id = target)) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if public._role_rank(mr) <= public._role_rank(coalesce(tr, 'member')) then raise exception 'forbidden' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.kick_community_member(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_can_act_on(cid, me, target, 'manage_members');
  delete from public.community_members where community_id = cid and user_id = target;
  delete from public.channel_members where user_id = target and channel_id in (select id from public.community_channels where community_id = cid);
  perform public._recount_community(cid);
end;
$$;

create or replace function public.ban_community_member(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_can_act_on(cid, me, target, 'manage_members');
  insert into public.community_members (community_id, user_id, role, status) values (cid, target, 'member', 'banned')
    on conflict (community_id, user_id) do update set status = 'banned', role = 'member';
  perform public._recount_community(cid);
end;
$$;

create or replace function public.unban_community_member(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'manage_members');
  delete from public.community_members where community_id = cid and user_id = target and status = 'banned';
end;
$$;

create or replace function public.mute_community_member(cid uuid, target uuid, minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.communities;
begin
  if minutes is null or minutes < 0 or minutes > 43200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._assert_can_act_on(cid, me, target, 'mute_members');
  update public.community_members set muted_until = case when minutes = 0 then null else now() + make_interval(mins => minutes) end where community_id = cid and user_id = target;
  select * into c from public.communities where id = cid;
  if minutes > 0 then
    insert into public.notification_events (user_id, type, params, dedupe_key)
      values (target, 'muted_by_admin', jsonb_build_object('community_name', c.name, 'minutes', minutes), 'cmute:' || cid::text || ':' || target::text || ':' || extract(epoch from now())::bigint::text)
      on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

-- Moderation: reports on messages of this community's channels
create or replace function public.list_community_reports(cid uuid, report_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'view_reports');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'details', r.details, 'status', r.status, 'created_at', r.created_at,
            'channel_name', ch.name, 'message', public._message_json(m), 'reporter_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = r.reporter_id)) order by r.created_at desc)
     from public.chat_reports r join public.messages m on m.id = r.message_id
     join public.community_channels ch on ch.conversation_id = r.conversation_id
    where ch.community_id = cid and r.status = coalesce(report_status, 'open')), '[]'::jsonb);
end;
$$;

create or replace function public.resolve_chat_report(report_id uuid, dismiss boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); cid uuid;
begin
  select ch.community_id into cid from public.chat_reports r join public.community_channels ch on ch.conversation_id = r.conversation_id where r.id = report_id;
  if cid is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_cm(cid, me, 'view_reports');
  update public.chat_reports set status = case when dismiss then 'dismissed' else 'resolved' end, resolved_by = me, resolved_at = now() where id = report_id and status = 'open';
end;
$$;

-- Announcements notify members (capped fan-out; mentions in normal channels are handled by send_message)
create or replace function public._on_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ch public.community_channels; cname text;
begin
  select * into ch from public.community_channels x where x.conversation_id = new.conversation_id and x.type = 'announcement';
  if not found or new.type = 'system' then return new; end if;
  select name into cname from public.communities where id = ch.community_id;
  insert into public.notification_events (user_id, type, params, conversation_id, message_id, dedupe_key)
    select m.user_id, 'community_announcement', jsonb_build_object('community_name', cname, 'preview', coalesce(left(new.content, 80), '')), new.conversation_id, new.id, 'ann:' || new.id::text
      from public.community_members m
     where m.community_id = ch.community_id and m.status = 'active' and m.user_id is distinct from new.sender_id
       and public._notification_wanted(m.user_id, 'communities')
     limit 1000
    on conflict (user_id, dedupe_key) do nothing;
  return new;
end;
$$;
drop trigger if exists messages_announcement on public.messages;
create trigger messages_announcement after insert on public.messages for each row execute function public._on_announcement();

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------

alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_join_requests enable row level security;
alter table public.community_channels enable row level security;
alter table public.channel_members enable row level security;
alter table public.community_invites enable row level security;
alter table public.community_user_invites enable row level security;

drop policy if exists communities_select on public.communities;
create policy communities_select on public.communities for select to authenticated using (public.can_view_community(id));

drop policy if exists community_members_select on public.community_members;
create policy community_members_select on public.community_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_community_member(community_id));

drop policy if exists community_join_requests_select on public.community_join_requests;
create policy community_join_requests_select on public.community_join_requests for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists community_channels_select on public.community_channels;
create policy community_channels_select on public.community_channels for select to authenticated using (public.can_access_channel(id));

drop policy if exists community_user_invites_select on public.community_user_invites;
create policy community_user_invites_select on public.community_user_invites for select to authenticated using (user_id = (select auth.uid()));
-- channel_members, community_invites: no client policy (managed only through functions)

revoke all on public.communities, public.community_members, public.community_join_requests, public.community_channels, public.channel_members,
  public.community_invites, public.community_user_invites from anon, authenticated, public;
-- Community rows hold no secret columns, but keep the grant explicit and minimal.
grant select on public.communities, public.community_members, public.community_join_requests, public.community_channels,
  public.community_user_invites to authenticated;

revoke execute on function
  public._cm_role(uuid, uuid), public._cm_can(uuid, uuid, text), public._cm_rank(uuid, uuid), public._recount_community(uuid),
  public._can_access_channel(uuid, uuid), public._channel_can_read(uuid, uuid), public._channel_can_post(uuid, uuid), public._channel_can_moderate(uuid, uuid, uuid),
  public._channel_can_pin(uuid, uuid), public._channel_can_react(uuid, uuid), public._assert_cm(uuid, uuid, text), public._slugify(text),
  public._add_cm(uuid, uuid, uuid), public._make_channel(uuid, text, text, text, text, text[], text, uuid), public._community_card(public.communities, uuid),
  public._assert_can_act_on(uuid, uuid, uuid, text), public._on_announcement()
  from public, anon, authenticated;
revoke execute on function public.can_view_community(uuid), public.is_community_member(uuid), public.can_access_channel(uuid) from public, anon;
grant execute on function public.can_view_community(uuid), public.is_community_member(uuid), public.can_access_channel(uuid) to authenticated;

revoke execute on function
  public.create_channel(uuid, text, text, text, text, text[], text), public.update_channel(uuid, text, text, text, text[], text, boolean), public.delete_channel(uuid),
  public.reorder_channels(uuid, uuid[]), public.set_channel_member(uuid, uuid, boolean), public.list_channels(uuid),
  public.create_community(text, text, text, text, text, text, boolean),
  public.update_community(uuid, text, text, text, text, text, boolean, text, text, boolean, boolean), public.close_community(uuid),
  public.transfer_community_ownership(uuid, uuid), public.discover_communities(text, text, text, integer, integer), public.my_communities(), public.get_community(text),
  public.join_community(uuid), public.request_join(uuid, text), public.cancel_join_request(uuid), public.list_join_requests(uuid), public.review_join_request(uuid, boolean),
  public.create_community_invite(uuid, integer, integer), public.revoke_community_invite(uuid), public.list_community_invites(uuid), public.preview_community_invite(text),
  public.join_community_by_invite(text), public.invite_to_community(uuid, uuid), public.list_my_community_invites(), public.respond_community_invite(uuid, boolean),
  public.leave_community(uuid), public.list_community_members(uuid, integer, integer), public.set_community_role(uuid, uuid, text), public.kick_community_member(uuid, uuid),
  public.ban_community_member(uuid, uuid), public.unban_community_member(uuid, uuid), public.mute_community_member(uuid, uuid, integer),
  public.list_community_reports(uuid, text), public.resolve_chat_report(uuid, boolean)
  from public, anon;
grant execute on function
  public.create_channel(uuid, text, text, text, text, text[], text), public.update_channel(uuid, text, text, text, text[], text, boolean), public.delete_channel(uuid),
  public.reorder_channels(uuid, uuid[]), public.set_channel_member(uuid, uuid, boolean), public.list_channels(uuid),
  public.create_community(text, text, text, text, text, text, boolean),
  public.update_community(uuid, text, text, text, text, text, boolean, text, text, boolean, boolean), public.close_community(uuid),
  public.transfer_community_ownership(uuid, uuid), public.discover_communities(text, text, text, integer, integer), public.my_communities(), public.get_community(text),
  public.join_community(uuid), public.request_join(uuid, text), public.cancel_join_request(uuid), public.list_join_requests(uuid), public.review_join_request(uuid, boolean),
  public.create_community_invite(uuid, integer, integer), public.revoke_community_invite(uuid), public.list_community_invites(uuid), public.preview_community_invite(text),
  public.join_community_by_invite(text), public.invite_to_community(uuid, uuid), public.list_my_community_invites(), public.respond_community_invite(uuid, boolean),
  public.leave_community(uuid), public.list_community_members(uuid, integer, integer), public.set_community_role(uuid, uuid, text), public.kick_community_member(uuid, uuid),
  public.ban_community_member(uuid, uuid), public.unban_community_member(uuid, uuid), public.mute_community_member(uuid, uuid, integer),
  public.list_community_reports(uuid, text), public.resolve_chat_report(uuid, boolean)
  to authenticated;
