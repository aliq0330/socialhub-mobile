-- SocialHub chat, part 1 of 3: conversations (direct + group), messages, attachments, reactions, read state, reports,
-- notification outbox, push tokens, rate limits.
--
-- Apply AFTER 20260501000000_phase5_language_preference.sql. Idempotent. Parts 2 (communities) and 3 (storage) follow.
-- Security model (same as Phases 3-4): clients get SELECT on a few tables and NO direct write access. Every change goes through
-- the SECURITY DEFINER functions below, which use auth.uid() (never a client-supplied user id) and validate everything.
-- One message system: direct chats, group chats and community channels all store messages in public.messages. A community
-- channel owns a conversation row of type 'channel' (created in part 2), so reactions, attachments, search and receipts are shared.
-- To undo: supabase/rollback/20260601000000_chat_core.down.sql

-- ---------------------------------------------------------------------------
-- Configurable limits and rate limiting. Change a number with an UPDATE (or a new migration); no app release needed.
-- ---------------------------------------------------------------------------

create table if not exists public.chat_limits (
  action         text primary key,
  max_count      integer not null check (max_count > 0),
  window_seconds integer not null default 0 check (window_seconds >= 0),
  note           text
);
comment on table public.chat_limits is 'Server-side limits for chat/community actions. window_seconds = 0 means a plain maximum (not a rate).';

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('message_burst',        10,     10, 'messages per user per 10 seconds'),
  ('message_minute',       60,     60, 'messages per user per minute'),
  ('reaction',             60,     60, 'reaction toggles per user per minute'),
  ('group_create',         10,  86400, 'groups created per user per day'),
  ('group_invite_create',  20,   3600, 'group invite links per user per hour'),
  ('member_add',           60,   3600, 'members added to groups/communities per user per hour'),
  ('attachment_message',   20,     60, 'messages with attachments per user per minute'),
  ('report',               20,   3600, 'reports per user per hour'),
  ('community_create',      3,  86400, 'communities created per user per day'),
  ('community_invite_create', 20, 3600, 'community invites per user per hour'),
  ('join_request',         20,   3600, 'community join requests per user per hour'),
  ('channel_create',       30,   3600, 'channels created per user per hour'),
  ('group_default_capacity', 50,     0, 'default members of a new group'),
  ('group_max_capacity',   100,      0, 'hard cap of members of a group (no load test above this)'),
  ('community_max_members', 5000,    0, 'members of one community (not load tested)'),
  ('max_bytes_image',   15728640,    0, 'image attachment, bytes'),
  ('max_bytes_video',   52428800,    0, 'video attachment, bytes (Supabase free plan caps any upload at 50 MB)'),
  ('max_bytes_audio',   26214400,    0, 'audio attachment, bytes'),
  ('max_bytes_file',    26214400,    0, 'file attachment, bytes'),
  ('edit_window_hours',    24,       0, 'how long the sender may edit a text message'),
  ('max_pins',             10,       0, 'pinned messages per conversation')
on conflict (action) do nothing;

create table if not exists public.rate_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  action     text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_events_lookup_idx on public.rate_events (user_id, action, created_at desc);

create or replace function public._limit(act text) returns integer
language sql stable security definer set search_path = '' as $$
  select max_count from public.chat_limits where action = act;
$$;

-- Raises rate_limited when the caller did `act` too often in the window, otherwise records the action.
create or replace function public._check_rate(act text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  l  public.chat_limits;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into l from public.chat_limits where action = act;
  if not found or l.window_seconds = 0 then return; end if;
  if (select count(*) from public.rate_events e
       where e.user_id = me and e.action = act and e.created_at > now() - make_interval(secs => l.window_seconds)) >= l.max_count then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.rate_events (user_id, action) values (me, act);
  delete from public.rate_events e where e.user_id = me and e.created_at < now() - interval '2 days';
end;
$$;

create or replace function public.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin return t::uuid; exception when others then return null; end;
$$;

-- ---------------------------------------------------------------------------
-- Role permissions: ONE matrix for group chats and communities (the app mirrors it in src/features/messages/domain/permissions.ts;
-- a unit test fails if the two differ). Rank: owner 4 > admin 3 > moderator 2 > member 1.
-- ---------------------------------------------------------------------------

create table if not exists public.chat_role_permissions (
  scope      text not null check (scope in ('group', 'community')),
  role       text not null check (role in ('owner', 'admin', 'moderator', 'member')),
  permission text not null,
  primary key (scope, role, permission)
);

-- MATRIX-BEGIN (parsed by a unit test; keep one tuple per line)
insert into public.chat_role_permissions (scope, role, permission) values
  ('group', 'owner', 'edit_info'), ('group', 'owner', 'add_members'), ('group', 'owner', 'remove_members'), ('group', 'owner', 'assign_roles'),
  ('group', 'owner', 'transfer_ownership'), ('group', 'owner', 'delete_group'), ('group', 'owner', 'manage_invites'),
  ('group', 'owner', 'moderate_messages'), ('group', 'owner', 'mute_members'), ('group', 'owner', 'pin_messages'),
  ('group', 'admin', 'edit_info'), ('group', 'admin', 'add_members'), ('group', 'admin', 'remove_members'), ('group', 'admin', 'manage_invites'),
  ('group', 'admin', 'moderate_messages'), ('group', 'admin', 'mute_members'), ('group', 'admin', 'pin_messages'),
  ('group', 'moderator', 'moderate_messages'), ('group', 'moderator', 'mute_members'), ('group', 'moderator', 'pin_messages'),
  ('community', 'owner', 'manage_settings'), ('community', 'owner', 'delete_community'), ('community', 'owner', 'transfer_ownership'),
  ('community', 'owner', 'assign_roles'), ('community', 'owner', 'manage_members'), ('community', 'owner', 'manage_channels'),
  ('community', 'owner', 'manage_invites'), ('community', 'owner', 'review_requests'), ('community', 'owner', 'moderate_messages'),
  ('community', 'owner', 'mute_members'), ('community', 'owner', 'view_reports'), ('community', 'owner', 'post_announcements'),
  ('community', 'owner', 'pin_messages'),
  ('community', 'admin', 'manage_settings'), ('community', 'admin', 'manage_members'), ('community', 'admin', 'manage_channels'),
  ('community', 'admin', 'manage_invites'), ('community', 'admin', 'review_requests'), ('community', 'admin', 'moderate_messages'),
  ('community', 'admin', 'mute_members'), ('community', 'admin', 'view_reports'), ('community', 'admin', 'post_announcements'),
  ('community', 'admin', 'pin_messages'),
  ('community', 'moderator', 'manage_members'), ('community', 'moderator', 'review_requests'), ('community', 'moderator', 'moderate_messages'),
  ('community', 'moderator', 'mute_members'), ('community', 'moderator', 'view_reports'), ('community', 'moderator', 'post_announcements'),
  ('community', 'moderator', 'pin_messages')
on conflict do nothing;
-- MATRIX-END

create or replace function public._role_rank(r text) returns integer
language sql immutable set search_path = '' as $$
  select case r when 'owner' then 4 when 'admin' then 3 when 'moderator' then 2 when 'member' then 1 else 0 end;
$$;

create or replace function public._role_can(sc text, r text, perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_role_permissions p where p.scope = sc and p.role = r and p.permission = perm);
$$;

-- ---------------------------------------------------------------------------
-- Privacy: read receipts can be switched off (then you neither send nor see read information).
-- ---------------------------------------------------------------------------

alter table public.user_privacy_settings add column if not exists show_read_receipts boolean not null default true;
grant insert (show_read_receipts) on public.user_privacy_settings to authenticated;
grant update (show_read_receipts) on public.user_privacy_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------------------

create table if not exists public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  type                 text not null check (type in ('direct', 'group', 'channel')),
  title                text check (title is null or char_length(btrim(title)) between 1 and 80),
  description          text check (description is null or char_length(description) <= 300),
  avatar_path          text check (avatar_path is null or char_length(avatar_path) <= 300),
  created_by           uuid references auth.users (id) on delete set null,
  -- one canonical direct conversation per pair: "<smaller uuid>:<larger uuid>"
  direct_key           text unique,
  max_members          integer not null default 50 check (max_members between 2 and 5000),
  last_message_id      uuid,
  last_message_seq     bigint not null default 0,
  last_message_at      timestamptz,
  last_message_type    text,
  last_message_preview text,
  last_message_sender  uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  closed_at            timestamptz,
  constraint conversations_direct_key check ((type = 'direct') = (direct_key is not null)),
  constraint conversations_group_title check (type <> 'group' or title is not null)
);
create index if not exists conversations_last_message_idx on public.conversations (last_message_at desc nulls last);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  joined_at       timestamptz not null default now(),
  left_at         timestamptz,
  left_reason     text check (left_reason is null or left_reason in ('left', 'removed')),
  added_by        uuid references auth.users (id) on delete set null,
  muted_until     timestamptz,
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id) where left_at is null;

-- Per-user view of a conversation (direct, group AND channel): read/delivered pointers, unread count, mute/pin/archive.
-- Pointers (not one row per message and user) keep receipts O(members) instead of O(messages x members).
create table if not exists public.conversation_user_state (
  conversation_id     uuid not null references public.conversations (id) on delete cascade,
  user_id             uuid not null references auth.users (id) on delete cascade,
  last_read_seq       bigint not null default 0,
  last_delivered_seq  bigint not null default 0,
  last_read_at        timestamptz,
  last_delivered_at   timestamptz,
  unread_count        integer not null default 0 check (unread_count >= 0),
  is_muted            boolean not null default false,
  is_pinned           boolean not null default false,
  archived_at         timestamptz,
  updated_at          timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_user_state_user_idx on public.conversation_user_state (user_id);

-- ---------------------------------------------------------------------------
-- Messages. `seq` is the strict server order (cursor for pagination and for catching up after a reconnect).
-- ---------------------------------------------------------------------------

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  seq             bigint generated always as identity unique,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid references auth.users (id) on delete set null,
  type            text not null check (type in ('text', 'image', 'video', 'audio', 'file', 'system')),
  content         text check (content is null or char_length(content) <= 4000),
  metadata        jsonb not null default '{}'::jsonb
                    check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 4000),
  reply_to_id     uuid references public.messages (id) on delete set null,
  created_at      timestamptz not null default now(),
  edited_at       timestamptz,
  deleted_at      timestamptz,
  deleted_by      uuid references auth.users (id) on delete set null,
  pinned_at       timestamptz,
  pinned_by       uuid references auth.users (id) on delete set null,
  content_tsv     tsvector generated always as (to_tsvector('simple', coalesce(content, ''))) stored,
  constraint messages_text_has_content check (type <> 'text' or deleted_at is not null or char_length(btrim(coalesce(content, ''))) > 0),
  constraint messages_system_has_event check (type <> 'system' or metadata ? 'event')
);
create index if not exists messages_conversation_seq_idx on public.messages (conversation_id, seq desc);
create index if not exists messages_sender_time_idx on public.messages (sender_id, created_at desc);
create index if not exists messages_tsv_idx on public.messages using gin (content_tsv);
create index if not exists messages_pinned_idx on public.messages (conversation_id) where pinned_at is not null and deleted_at is null;

create table if not exists public.message_attachments (
  id              uuid primary key default gen_random_uuid(),
  message_id      uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  storage_bucket  text not null check (storage_bucket in ('chat-images', 'chat-videos', 'chat-audio', 'chat-files')),
  storage_path    text not null check (char_length(storage_path) <= 300),
  file_name       text not null check (char_length(file_name) between 1 and 200),
  mime_type       text not null,
  file_size       bigint not null check (file_size > 0),
  duration_ms     integer check (duration_ms is null or duration_ms between 0 and 7200000),
  width           integer check (width is null or width between 1 and 20000),
  height          integer check (height is null or height between 1 and 20000),
  created_at      timestamptz not null default now(),
  unique (storage_bucket, storage_path)
);
create index if not exists message_attachments_message_idx on public.message_attachments (message_id);
create index if not exists message_attachments_conversation_idx on public.message_attachments (conversation_id, created_at desc);

create table if not exists public.message_reactions (
  message_id      uuid not null references public.messages (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  emoji           text not null,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists message_reactions_conversation_idx on public.message_reactions (conversation_id);

create table if not exists public.message_mentions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  primary key (message_id, user_id)
);

create table if not exists public.chat_reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_id     uuid not null references auth.users (id) on delete cascade,
  message_id      uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  reason          text not null check (reason in ('spam', 'harassment', 'hate', 'violence', 'sexual', 'other')),
  details         text check (details is null or char_length(details) <= 500),
  status          text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by     uuid references auth.users (id) on delete set null,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now(),
  unique (reporter_id, message_id)
);
create index if not exists chat_reports_conversation_idx on public.chat_reports (conversation_id, status);

create table if not exists public.group_invites (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  token_hash      text not null unique,
  created_by      uuid references auth.users (id) on delete set null,
  expires_at      timestamptz not null,
  max_uses        integer check (max_uses is null or max_uses between 1 and 1000),
  use_count       integer not null default 0 check (use_count >= 0),
  revoked_at      timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists group_invites_conversation_idx on public.group_invites (conversation_id);

-- Durable outbox of things a user should be told about. The in-app inbox reads it; a server-side sender (Edge Function) can
-- turn rows into push notifications. dedupe_key makes a repeated event a no-op (no double notifications).
create table if not exists public.notification_events (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  type            text not null check (char_length(type) between 1 and 60),
  params          jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object' and octet_length(params::text) <= 2000),
  conversation_id uuid references public.conversations (id) on delete cascade,
  message_id      uuid references public.messages (id) on delete cascade,
  dedupe_key      text not null,
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  pushed_at       timestamptz,
  unique (user_id, dedupe_key)
);
create index if not exists notification_events_user_idx on public.notification_events (user_id, created_at desc);
create index if not exists notification_events_unpushed_idx on public.notification_events (created_at) where pushed_at is null;

create table if not exists public.push_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  token      text not null check (char_length(token) between 10 and 300),
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now(),
  unique (token)
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

-- ---------------------------------------------------------------------------
-- Access helpers. `_can_*` take a user id (used inside functions); the policy-facing wrappers use auth.uid().
-- Channel (community) conversations are answered by part 2, which replaces the two `_channel_*` functions below.
-- ---------------------------------------------------------------------------

-- Created only when missing, so re-running this file after part 2 never overwrites the real implementations.
do $stubs$
begin
  if to_regprocedure('public._channel_can_read(uuid,uuid)') is null then
    create function public._channel_can_read(cid uuid, uid uuid) returns boolean
      language sql stable security definer set search_path = '' as 'select false';
  end if;
  if to_regprocedure('public._channel_can_post(uuid,uuid)') is null then
    create function public._channel_can_post(cid uuid, uid uuid) returns boolean
      language sql stable security definer set search_path = '' as 'select false';
  end if;
  if to_regprocedure('public._channel_can_moderate(uuid,uuid,uuid)') is null then
    create function public._channel_can_moderate(cid uuid, actor uuid, sender uuid) returns boolean
      language sql stable security definer set search_path = '' as 'select false';
  end if;
  if to_regprocedure('public._channel_can_pin(uuid,uuid)') is null then
    create function public._channel_can_pin(cid uuid, uid uuid) returns boolean
      language sql stable security definer set search_path = '' as 'select false';
  end if;
  if to_regprocedure('public._channel_can_react(uuid,uuid)') is null then
    create function public._channel_can_react(cid uuid, uid uuid) returns boolean
      language sql stable security definer set search_path = '' as 'select false';
  end if;
end
$stubs$;

create or replace function public._member_role(cid uuid, uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.conversation_members m where m.conversation_id = cid and m.user_id = uid and m.left_at is null;
$$;

create or replace function public._other_member(cid uuid, uid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.conversation_members m where m.conversation_id = cid and m.user_id <> uid limit 1;
$$;

create or replace function public._can_read(cid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare t text;
begin
  if uid is null then return false; end if;
  select c.type into t from public.conversations c where c.id = cid;
  if t is null then return false; end if;
  if t in ('direct', 'group') then return public._member_role(cid, uid) is not null; end if;
  return public._channel_can_read(cid, uid);
end;
$$;

create or replace function public._can_post(cid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare c public.conversations; m public.conversation_members;
begin
  if uid is null then return false; end if;
  select * into c from public.conversations x where x.id = cid;
  if not found or c.closed_at is not null then return false; end if;
  if c.type = 'channel' then return public._channel_can_post(cid, uid); end if;
  select * into m from public.conversation_members x where x.conversation_id = cid and x.user_id = uid and x.left_at is null;
  if not found then return false; end if;
  if m.muted_until is not null and m.muted_until > now() then return false; end if;
  if c.type = 'direct' and public.is_blocked_between(uid, public._other_member(cid, uid)) then return false; end if;
  return true;
end;
$$;

create or replace function public._can_moderate_message(cid uuid, actor uuid, sender uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare t text; ar text; sr text;
begin
  if actor = sender then return true; end if;
  select c.type into t from public.conversations c where c.id = cid;
  if t = 'channel' then return public._channel_can_moderate(cid, actor, sender); end if;
  if t <> 'group' then return false; end if;
  ar := public._member_role(cid, actor);
  if ar is null or not public._role_can('group', ar, 'moderate_messages') then return false; end if;
  sr := coalesce(public._member_role(cid, sender), 'none');
  return public._role_rank(ar) > public._role_rank(sr);
end;
$$;

create or replace function public._can_pin(cid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare t text; r text;
begin
  select c.type into t from public.conversations c where c.id = cid;
  if t = 'channel' then return public._channel_can_pin(cid, uid); end if;
  r := public._member_role(cid, uid);
  if r is null then return false; end if;
  if t = 'direct' then return true; end if;
  return public._role_can('group', r, 'pin_messages');
end;
$$;

create or replace function public._can_react(cid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare t text;
begin
  select c.type into t from public.conversations c where c.id = cid;
  if t is null then return false; end if;
  if t = 'channel' then return public._channel_can_react(cid, uid); end if;
  if public._member_role(cid, uid) is null then return false; end if;
  if t = 'direct' and public.is_blocked_between(uid, public._other_member(cid, uid)) then return false; end if;
  return true;
end;
$$;

-- Policy-facing wrappers
create or replace function public.can_read_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public._can_read(cid, (select auth.uid())) $$;

create or replace function public.can_post_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public._can_post(cid, (select auth.uid())) $$;

-- Realtime topics: `chat:<conversation uuid>` (members only) and `inbox:<user uuid>` (that user only).
create or replace function public.can_use_chat_topic(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^chat:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public._can_read(substr(topic, 6)::uuid, (select auth.uid()))
    when topic ~ '^inbox:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substr(topic, 7)::uuid = (select auth.uid())
    else false
  end;
$$;

-- Reaction whitelist (one place to change it).
create or replace function public._reaction_allowed(e text) returns boolean
language sql immutable set search_path = '' as $$
  select e = any (array['❤️', '😂', '😮', '😢', '👏', '👍', '🔥']);
$$;

create or replace function public._mime_ok(mtype text, mime text) returns boolean
language sql immutable set search_path = '' as $$
  select case mtype
    when 'image' then mime in ('image/jpeg', 'image/png', 'image/webp')
    when 'video' then mime in ('video/mp4', 'video/quicktime')
    when 'audio' then mime in ('audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a')
    when 'file'  then mime in ('application/pdf', 'text/plain', 'application/zip', 'application/msword',
                               'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                               'application/vnd.ms-excel',
                               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- JSON shape of a message (what list_messages and the realtime events carry)
-- ---------------------------------------------------------------------------

create or replace function public._message_json(m public.messages) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id,
    'seq', m.seq,
    'conversation_id', m.conversation_id,
    'sender', (select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
                 from public.profiles p where p.id = m.sender_id),
    'type', m.type,
    'content', case when m.deleted_at is null then m.content end,
    'metadata', case when m.deleted_at is null then m.metadata else '{}'::jsonb end,
    'reply_to', (select jsonb_build_object('id', r.id, 'seq', r.seq, 'type', r.type, 'deleted', r.deleted_at is not null,
                          'content', case when r.deleted_at is null then left(r.content, 120) end,
                          'sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = r.sender_id))
                   from public.messages r where r.id = m.reply_to_id),
    'created_at', m.created_at,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'pinned_at', m.pinned_at,
    'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'bucket', a.storage_bucket, 'path', a.storage_path,
                          'name', a.file_name, 'mime', a.mime_type, 'size', a.file_size, 'duration_ms', a.duration_ms,
                          'width', a.width, 'height', a.height) order by a.created_at, a.id)
                       from public.message_attachments a where a.message_id = m.id and m.deleted_at is null), '[]'::jsonb)
  );
$$;

create or replace function public._emit(topic text, ev text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send(payload, ev, topic, true);
  end if;
exception when others then
  null; -- a realtime hiccup must never roll back a message that was saved
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: a new message updates the conversation, every member's unread counter, the realtime topics and the notification outbox
-- ---------------------------------------------------------------------------

create or replace function public._notification_wanted(uid uuid, kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  -- kind: 'messages' | 'groups' | 'communities' | 'mentions'. A missing key means "yes".
  select coalesce((select (s.notification_preferences ->> kind)::boolean from public.user_settings s where s.user_id = uid), true);
$$;

create or replace function public._on_message_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c        public.conversations;
  r        record;
  sender_name text;
  kind     text;
  mentioned boolean;
begin
  select * into c from public.conversations where id = new.conversation_id;
  update public.conversations
     set last_message_id = new.id, last_message_seq = new.seq, last_message_at = new.created_at, last_message_type = new.type,
         last_message_preview = case when new.type = 'text' then left(new.content, 80) when new.type = 'system' then null else left(new.content, 80) end,
         last_message_sender = new.sender_id, updated_at = now()
   where id = new.conversation_id;

  perform public._emit('chat:' || new.conversation_id::text, 'message_created', public._message_json(new));
  if new.type = 'system' then
    if c.type <> 'channel' then
      for r in select m.user_id from public.conversation_members m where m.conversation_id = new.conversation_id and m.left_at is null loop
        perform public._emit('inbox:' || r.user_id::text, 'conversation_updated', jsonb_build_object('conversation_id', new.conversation_id, 'seq', new.seq));
      end loop;
    end if;
    return new;
  end if;

  select coalesce(p.display_name, p.username) into sender_name from public.profiles p where p.id = new.sender_id;

  if c.type in ('direct', 'group') then
    -- the sender has read their own message
    insert into public.conversation_user_state (conversation_id, user_id, last_read_seq, last_delivered_seq, last_read_at, last_delivered_at)
    values (new.conversation_id, new.sender_id, new.seq, new.seq, now(), now())
    on conflict (conversation_id, user_id) do update
      set last_read_seq = greatest(public.conversation_user_state.last_read_seq, excluded.last_read_seq),
          last_delivered_seq = greatest(public.conversation_user_state.last_delivered_seq, excluded.last_delivered_seq),
          unread_count = 0, updated_at = now();
    perform public._emit('inbox:' || new.sender_id::text, 'conversation_updated', jsonb_build_object('conversation_id', new.conversation_id, 'seq', new.seq));

    for r in
      select m.user_id from public.conversation_members m
       where m.conversation_id = new.conversation_id and m.left_at is null and m.user_id <> new.sender_id
    loop
      insert into public.conversation_user_state (conversation_id, user_id, unread_count)
      values (new.conversation_id, r.user_id, 1)
      on conflict (conversation_id, user_id) do update
        set unread_count = least(public.conversation_user_state.unread_count + 1, 999), updated_at = now();
      perform public._emit('inbox:' || r.user_id::text, 'conversation_updated', jsonb_build_object('conversation_id', new.conversation_id, 'seq', new.seq));

      -- notification outbox: not for blocked pairs, muted conversations or users who switched this kind off
      if public.is_blocked_between(r.user_id, new.sender_id) then continue; end if;
      mentioned := exists (select 1 from public.message_mentions mm where mm.message_id = new.id and mm.user_id = r.user_id);
      kind := case when c.type = 'direct' then 'messages' else 'groups' end;
      if (mentioned or (not coalesce((select s.is_muted from public.conversation_user_state s where s.conversation_id = new.conversation_id and s.user_id = r.user_id), false)
                        and public._notification_wanted(r.user_id, kind)))
         and (not mentioned or public._notification_wanted(r.user_id, 'mentions')) then
        insert into public.notification_events (user_id, type, params, conversation_id, message_id, dedupe_key)
        values (r.user_id,
                case when mentioned then 'mention' when c.type = 'direct' then 'direct_message' else 'group_message' end,
                jsonb_build_object('sender_name', coalesce(sender_name, ''), 'conversation_title', coalesce(c.title, ''), 'preview', coalesce(left(new.content, 80), '')),
                new.conversation_id, new.id, 'msg:' || new.id::text)
        on conflict (user_id, dedupe_key) do nothing;
      end if;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert after insert on public.messages for each row execute function public._on_message_insert();

-- ---------------------------------------------------------------------------
-- RLS: read-only for clients. Realtime topics are authorised through realtime.messages (private channels).
-- ---------------------------------------------------------------------------

alter table public.chat_limits enable row level security;
alter table public.rate_events enable row level security;
alter table public.chat_role_permissions enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.conversation_user_state enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.message_reactions enable row level security;
alter table public.message_mentions enable row level security;
alter table public.chat_reports enable row level security;
alter table public.group_invites enable row level security;
alter table public.notification_events enable row level security;
alter table public.push_tokens enable row level security;

drop policy if exists chat_role_permissions_select on public.chat_role_permissions;
create policy chat_role_permissions_select on public.chat_role_permissions for select to authenticated using (true);

drop policy if exists conversations_select on public.conversations;
create policy conversations_select on public.conversations for select to authenticated using (public.can_read_conversation(id));

drop policy if exists conversation_members_select on public.conversation_members;
create policy conversation_members_select on public.conversation_members for select to authenticated using (public.can_read_conversation(conversation_id));

drop policy if exists conversation_user_state_select on public.conversation_user_state;
create policy conversation_user_state_select on public.conversation_user_state for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated using (public.can_read_conversation(conversation_id));

drop policy if exists message_attachments_select on public.message_attachments;
create policy message_attachments_select on public.message_attachments for select to authenticated
  using (public.can_read_conversation(conversation_id)
         and exists (select 1 from public.messages m where m.id = message_id and m.deleted_at is null));

drop policy if exists message_reactions_select on public.message_reactions;
create policy message_reactions_select on public.message_reactions for select to authenticated using (public.can_read_conversation(conversation_id));

drop policy if exists message_mentions_select on public.message_mentions;
create policy message_mentions_select on public.message_mentions for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists chat_reports_select on public.chat_reports;
create policy chat_reports_select on public.chat_reports for select to authenticated using (reporter_id = (select auth.uid()));

drop policy if exists notification_events_select on public.notification_events;
create policy notification_events_select on public.notification_events for select to authenticated using (user_id = (select auth.uid()));

-- group_invites, push_tokens, rate_events, chat_limits: no policy = no client access at all (tokens are only handled by functions).

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists chat_topic_receive on realtime.messages';
    execute $p$create policy chat_topic_receive on realtime.messages for select to authenticated
      using (public.can_use_chat_topic((select realtime.topic())))$p$;
    -- Clients broadcast ONLY typing/presence on chat topics; the inbox topic is written by the database alone.
    execute 'drop policy if exists chat_topic_send on realtime.messages';
    execute $p$create policy chat_topic_send on realtime.messages for insert to authenticated
      with check (public.can_use_chat_topic((select realtime.topic())) and (select realtime.topic()) like 'chat:%')$p$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Direct conversations
-- ---------------------------------------------------------------------------

create or replace function public._ensure_state(cid uuid, uid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.conversation_user_state (conversation_id, user_id) values (cid, uid) on conflict do nothing;
$$;

create or replace function public._system_message(cid uuid, actor uuid, ev text, extra jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.messages (conversation_id, sender_id, type, metadata)
  values (cid, actor, 'system', jsonb_build_object('event', ev) || coalesce(extra, '{}'::jsonb));
$$;

create or replace function public.start_direct_conversation(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  key  text;
  cid  uuid;
  pol  text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if target is null or target = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = target) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public.is_blocked_between(me, target) then raise exception 'blocked' using errcode = 'P0001'; end if;
  key := least(me, target)::text || ':' || greatest(me, target)::text;

  select c.id into cid from public.conversations c where c.direct_key = key;
  if cid is null then
    -- a NEW conversation honours the other person's "who can message me" privacy choice
    select coalesce((select s.allow_messages from public.user_privacy_settings s where s.user_id = target), 'friends') into pol;
    if pol = 'nobody' or (pol = 'friends' and not public.are_friends(me, target)) then raise exception 'messages_not_allowed' using errcode = 'P0001'; end if;
    insert into public.conversations (type, created_by, direct_key, max_members) values ('direct', me, key, 2)
      on conflict (direct_key) do nothing returning id into cid;
    if cid is null then select c.id into cid from public.conversations c where c.direct_key = key; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (cid, me, 'member', me), (cid, target, 'member', me)
      on conflict do nothing;
  end if;
  perform public._ensure_state(cid, me);
  perform public._ensure_state(cid, target);
  -- opening a conversation you archived brings it back
  update public.conversation_user_state set archived_at = null where conversation_id = cid and user_id = me and archived_at is not null;
  return cid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------

-- Whether `me` may put `target` into a group: not blocked, and a friend or someone who accepts messages from everyone.
create or replace function public._can_add_to_group(me uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = target)
     and not public.is_blocked_between(me, target)
     and (public.are_friends(me, target)
          or coalesce((select s.allow_messages from public.user_privacy_settings s where s.user_id = target), 'friends') = 'everyone');
$$;

create or replace function public.create_group(group_title text, group_description text default null, member_ids uuid[] default '{}', capacity integer default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := (select auth.uid());
  cid  uuid;
  t    text := btrim(coalesce(group_title, ''));
  cap  integer;
  uid  uuid;
  ids  uuid[];
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(t) not between 1 and 80 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if group_description is not null and char_length(group_description) > 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  cap := coalesce(capacity, public._limit('group_default_capacity'));
  if cap < 2 or cap > public._limit('group_max_capacity') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(member_ids, '{}')) x where x is not null and x <> me;
  if coalesce(array_length(ids, 1), 0) + 1 > cap then raise exception 'group_full' using errcode = 'P0001'; end if;
  perform public._check_rate('group_create');
  foreach uid in array ids loop
    if not public._can_add_to_group(me, uid) then raise exception 'cannot_add_member' using errcode = 'P0001'; end if;
  end loop;
  insert into public.conversations (type, title, description, created_by, max_members)
    values ('group', t, nullif(btrim(coalesce(group_description, '')), ''), me, cap) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id, role, added_by) values (cid, me, 'owner', me);
  perform public._ensure_state(cid, me);
  foreach uid in array ids loop
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (cid, uid, 'member', me);
    perform public._ensure_state(cid, uid);
  end loop;
  perform public._system_message(cid, me, 'group_created');
  return cid;
end;
$$;

create or replace function public._assert_group(cid uuid, me uuid, perm text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare c public.conversations; r text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.conversations x where x.id = cid;
  if not found or c.type <> 'group' then raise exception 'not_found' using errcode = 'P0001'; end if;
  r := public._member_role(cid, me);
  if r is null then raise exception 'not_member' using errcode = 'P0001'; end if;
  if c.closed_at is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  if perm is not null and not public._role_can('group', r, perm) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return r;
end;
$$;

create or replace function public.add_group_members(cid uuid, member_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  uid uuid;
  active integer;
  ids uuid[];
  cap integer;
begin
  perform public._assert_group(cid, me, 'add_members');
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(member_ids, '{}')) x where x is not null and x <> me;
  if coalesce(array_length(ids, 1), 0) = 0 or array_length(ids, 1) > 50 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('member_add');
  select max_members into cap from public.conversations where id = cid;
  foreach uid in array ids loop
    if exists (select 1 from public.conversation_members m where m.conversation_id = cid and m.user_id = uid and m.left_at is null) then continue; end if;
    select count(*) into active from public.conversation_members m where m.conversation_id = cid and m.left_at is null;
    if active >= cap then raise exception 'group_full' using errcode = 'P0001'; end if;
    if not public._can_add_to_group(me, uid) then raise exception 'cannot_add_member' using errcode = 'P0001'; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (cid, uid, 'member', me)
      on conflict (conversation_id, user_id) do update set left_at = null, left_reason = null, role = 'member', added_by = me, joined_at = now(), muted_until = null;
    perform public._ensure_state(cid, uid);
    perform public._system_message(cid, me, 'member_added', jsonb_build_object('target_id', uid));
    insert into public.notification_events (user_id, type, params, conversation_id, dedupe_key)
      values (uid, 'group_invite', jsonb_build_object('conversation_title', (select title from public.conversations where id = cid),
              'sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = me)), cid, 'gadd:' || cid::text || ':' || uid::text || ':' || extract(epoch from now())::bigint::text)
      on conflict (user_id, dedupe_key) do nothing;
  end loop;
end;
$$;

create or replace function public.remove_group_member(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mr text; tr text;
begin
  mr := public._assert_group(cid, me, 'remove_members');
  tr := public._member_role(cid, target);
  if target = me or tr is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if public._role_rank(mr) <= public._role_rank(tr) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.conversation_members set left_at = now(), left_reason = 'removed' where conversation_id = cid and user_id = target;
  perform public._system_message(cid, me, 'member_removed', jsonb_build_object('target_id', target));
  perform public._emit('chat:' || cid::text, 'membership', jsonb_build_object('user_id', target, 'removed', true));
  perform public._emit('inbox:' || target::text, 'conversation_updated', jsonb_build_object('conversation_id', cid, 'removed', true));
  insert into public.notification_events (user_id, type, params, conversation_id, dedupe_key)
    values (target, 'group_removed', jsonb_build_object('conversation_title', (select title from public.conversations where id = cid)), cid, 'grem:' || cid::text || ':' || target::text || ':' || extract(epoch from now())::bigint::text)
    on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.leave_group(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r text;
begin
  r := public._assert_group(cid, me, null);
  if r = 'owner' and exists (select 1 from public.conversation_members m where m.conversation_id = cid and m.user_id <> me and m.left_at is null) then
    raise exception 'owner_must_transfer' using errcode = 'P0001';
  end if;
  update public.conversation_members set left_at = now(), left_reason = 'left' where conversation_id = cid and user_id = me;
  if r = 'owner' then
    -- the last member leaves: the group is closed
    update public.conversations set closed_at = now(), updated_at = now() where id = cid;
  else
    perform public._system_message(cid, me, 'member_left');
  end if;
  perform public._emit('chat:' || cid::text, 'membership', jsonb_build_object('user_id', me, 'removed', true));
end;
$$;

create or replace function public.set_group_role(cid uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  tr text;
begin
  perform public._assert_group(cid, me, 'assign_roles');
  if new_role not in ('admin', 'moderator', 'member') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  tr := public._member_role(cid, target);
  if tr is null or target = me or tr = 'owner' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if tr = new_role then return; end if;
  update public.conversation_members set role = new_role where conversation_id = cid and user_id = target;
  perform public._system_message(cid, me, case when new_role = 'member' then 'role_removed' else 'role_assigned' end,
                                 jsonb_build_object('target_id', target, 'role', new_role));
end;
$$;

create or replace function public.transfer_group_ownership(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_group(cid, me, 'transfer_ownership');
  if target = me or public._member_role(cid, target) is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.conversation_members set role = 'admin' where conversation_id = cid and user_id = me;
  update public.conversation_members set role = 'owner' where conversation_id = cid and user_id = target;
  perform public._system_message(cid, me, 'ownership_transferred', jsonb_build_object('target_id', target));
end;
$$;

create or replace function public.update_group(cid uuid, new_title text default null, new_description text default null, new_avatar_path text default null, clear_avatar boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text := btrim(coalesce(new_title, ''));
begin
  perform public._assert_group(cid, me, 'edit_info');
  if new_title is not null and char_length(t) not between 1 and 80 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_description is not null and char_length(new_description) > 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- an avatar must live in this group's own folder of the group-avatars bucket
  if new_avatar_path is not null and new_avatar_path !~ ('^' || cid::text || '/[0-9a-f-]{36}\.[a-z0-9]{2,5}$') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.conversations
     set title = case when new_title is null then title else t end,
         description = case when new_description is null then description else nullif(btrim(new_description), '') end,
         avatar_path = case when clear_avatar then null when new_avatar_path is not null then new_avatar_path else avatar_path end,
         updated_at = now()
   where id = cid;
  if new_title is not null then perform public._system_message(cid, me, 'title_changed', jsonb_build_object('title', t)); end if;
  if new_avatar_path is not null or clear_avatar then perform public._system_message(cid, me, 'avatar_changed'); end if;
end;
$$;

create or replace function public.close_group(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_group(cid, me, 'delete_group');
  update public.conversations set closed_at = now(), updated_at = now() where id = cid;
  perform public._emit('chat:' || cid::text, 'membership', jsonb_build_object('closed', true));
end;
$$;

create or replace function public.mute_group_member(cid uuid, target uuid, minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mr text; tr text;
begin
  mr := public._assert_group(cid, me, 'mute_members');
  tr := public._member_role(cid, target);
  if tr is null or target = me or minutes is null or minutes < 0 or minutes > 43200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if public._role_rank(mr) <= public._role_rank(tr) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.conversation_members set muted_until = case when minutes = 0 then null else now() + make_interval(mins => minutes) end
   where conversation_id = cid and user_id = target;
  if minutes > 0 then -- lifting a mute is not announced as a mute
    insert into public.notification_events (user_id, type, params, conversation_id, dedupe_key)
      values (target, 'muted_by_admin', jsonb_build_object('conversation_title', (select title from public.conversations where id = cid), 'minutes', minutes), cid,
              'gmute:' || cid::text || ':' || target::text || ':' || extract(epoch from now())::bigint::text)
      on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

-- Invite links: the token is shown ONCE; only its SHA-256 is stored.
create or replace function public._new_token() returns text
language sql volatile security definer set search_path = '' as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;
create or replace function public._hash_token(tok text) returns text
language sql immutable set search_path = '' as $$ select encode(extensions.digest(tok, 'sha256'), 'hex') $$;

create or replace function public.create_group_invite(cid uuid, ttl_hours integer default 72, uses integer default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  tok text;
begin
  perform public._assert_group(cid, me, 'manage_invites');
  if ttl_hours is null or ttl_hours not between 1 and 720 or (uses is not null and uses not between 1 and 1000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('group_invite_create');
  tok := public._new_token();
  insert into public.group_invites (conversation_id, token_hash, created_by, expires_at, max_uses)
    values (cid, public._hash_token(tok), me, now() + make_interval(hours => ttl_hours), uses);
  return tok;
end;
$$;

create or replace function public.revoke_group_invite(invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cid uuid;
begin
  select conversation_id into cid from public.group_invites where id = invite_id;
  if cid is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_group(cid, me, 'manage_invites');
  update public.group_invites set revoked_at = now() where id = invite_id and revoked_at is null;
end;
$$;

create or replace function public.list_group_invites(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_group(cid, me, 'manage_invites');
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'expires_at', i.expires_at, 'max_uses', i.max_uses, 'use_count', i.use_count,
                    'revoked_at', i.revoked_at, 'created_at', i.created_at) order by i.created_at desc)
                     from public.group_invites i where i.conversation_id = cid), '[]'::jsonb);
end;
$$;

create or replace function public.join_group_by_invite(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  i public.group_invites;
  c public.conversations;
  active integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into i from public.group_invites g where g.token_hash = public._hash_token(coalesce(token, '')) for update;
  if not found then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  if i.revoked_at is not null then raise exception 'invite_revoked' using errcode = 'P0001'; end if;
  if i.expires_at <= now() then raise exception 'invite_expired' using errcode = 'P0001'; end if;
  if i.max_uses is not null and i.use_count >= i.max_uses then raise exception 'invite_used_up' using errcode = 'P0001'; end if;
  select * into c from public.conversations x where x.id = i.conversation_id;
  if c.closed_at is not null then raise exception 'closed' using errcode = 'P0001'; end if;
  if exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = me and m.left_at is null) then return c.id; end if;
  if i.created_by is not null and public.is_blocked_between(me, i.created_by) then raise exception 'blocked' using errcode = 'P0001'; end if;
  select count(*) into active from public.conversation_members m where m.conversation_id = c.id and m.left_at is null;
  if active >= c.max_members then raise exception 'group_full' using errcode = 'P0001'; end if;
  insert into public.conversation_members (conversation_id, user_id, role, added_by) values (c.id, me, 'member', i.created_by)
    on conflict (conversation_id, user_id) do update set left_at = null, left_reason = null, role = 'member', joined_at = now(), muted_until = null;
  perform public._ensure_state(c.id, me);
  update public.group_invites set use_count = use_count + 1 where id = i.id;
  perform public._system_message(c.id, me, 'member_joined');
  return c.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------

create or replace function public.send_message(
  cid uuid, mtype text, content text default null, client_id uuid default null, reply_to uuid default null,
  attachments jsonb default '[]'::jsonb, mentions uuid[] default '{}', meta jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := (select auth.uid());
  body   text := nullif(btrim(coalesce(content, '')), '');
  m      public.messages;
  a      jsonb;
  bucket text;
  pth    text;
  nmax   integer;
  muid   uuid;
  ctype  text;
  chrow  record;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if mtype not in ('text', 'image', 'video', 'audio', 'file') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if mtype = 'text' and (body is null or char_length(body) > 4000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if mtype <> 'text' and body is not null and char_length(body) > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if jsonb_typeof(coalesce(attachments, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(meta, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  nmax := case mtype when 'image' then 10 else 1 end;
  if mtype = 'text' and jsonb_array_length(coalesce(attachments, '[]'::jsonb)) > 0 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if mtype <> 'text' and jsonb_array_length(coalesce(attachments, '[]'::jsonb)) not between 1 and nmax then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  select c.type into ctype from public.conversations c where c.id = cid;
  if not public._can_post(cid, me) then
    if exists (select 1 from public.conversations c where c.id = cid and c.closed_at is not null) then raise exception 'closed' using errcode = 'P0001'; end if;
    if ctype = 'direct' and public.is_blocked_between(me, public._other_member(cid, me)) then raise exception 'blocked' using errcode = 'P0001'; end if;
    if exists (select 1 from public.conversation_members x where x.conversation_id = cid and x.user_id = me and x.muted_until > now()) then raise exception 'muted' using errcode = 'P0001'; end if;
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- idempotency: the same client id returns the stored message instead of a duplicate
  if client_id is not null then
    select * into m from public.messages x where x.id = client_id;
    if found then
      if m.sender_id = me and m.conversation_id = cid then return public._message_json(m); end if;
      raise exception 'conflict' using errcode = 'P0001';
    end if;
  end if;

  if (select count(*) from public.messages x where x.sender_id = me and x.created_at > now() - interval '10 seconds') >= public._limit('message_burst')
     or (select count(*) from public.messages x where x.sender_id = me and x.created_at > now() - interval '60 seconds') >= public._limit('message_minute') then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if mtype <> 'text' then perform public._check_rate('attachment_message'); end if;

  if reply_to is not null and not exists (select 1 from public.messages r where r.id = reply_to and r.conversation_id = cid and r.deleted_at is null) then
    raise exception 'invalid_reply' using errcode = 'P0001';
  end if;

  insert into public.messages (id, conversation_id, sender_id, type, content, metadata, reply_to_id)
    values (coalesce(client_id, gen_random_uuid()), cid, me, mtype, body, coalesce(meta, '{}'::jsonb), reply_to)
    returning * into m;

  if mtype <> 'text' then
    bucket := case mtype when 'image' then 'chat-images' when 'video' then 'chat-videos' when 'audio' then 'chat-audio' else 'chat-files' end;
    for a in select * from jsonb_array_elements(attachments) loop
      pth := a ->> 'path';
      if pth is null or pth !~ ('^' || cid::text || '/' || me::text || '/[0-9a-f-]{36}\.[a-z0-9]{1,8}$') then raise exception 'invalid_attachment' using errcode = 'P0001'; end if;
      if not public._mime_ok(mtype, a ->> 'mime') then raise exception 'unsupported_type' using errcode = 'P0001'; end if;
      if coalesce((a ->> 'size')::bigint, 0) not between 1 and public._limit('max_bytes_' || mtype) then raise exception 'file_too_large' using errcode = 'P0001'; end if;
      if to_regclass('storage.objects') is not null and not exists (select 1 from storage.objects o where o.bucket_id = bucket and o.name = pth) then
        raise exception 'upload_missing' using errcode = 'P0001';
      end if;
      insert into public.message_attachments (message_id, conversation_id, storage_bucket, storage_path, file_name, mime_type, file_size, duration_ms, width, height)
        values (m.id, cid, bucket, pth, left(coalesce(a ->> 'name', 'file'), 200), a ->> 'mime', (a ->> 'size')::bigint,
                nullif(a ->> 'duration_ms', '')::integer, nullif(a ->> 'width', '')::integer, nullif(a ->> 'height', '')::integer);
    end loop;
  end if;

  -- mentions: only people who can read this conversation, never yourself
  foreach muid in array coalesce(mentions, '{}') loop
    if muid <> me and public._can_read(cid, muid) and not public.is_blocked_between(me, muid) then
      insert into public.message_mentions (message_id, user_id) values (m.id, muid) on conflict do nothing;
    end if;
  end loop;

  -- the notification trigger ran at insert time, before attachments/mentions existed: refresh mention notifications
  if exists (select 1 from public.message_mentions mm where mm.message_id = m.id) then
    for chrow in select mm.user_id from public.message_mentions mm where mm.message_id = m.id loop
      if public._notification_wanted(chrow.user_id, 'mentions') then
        insert into public.notification_events (user_id, type, params, conversation_id, message_id, dedupe_key)
        values (chrow.user_id, 'mention', jsonb_build_object('sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = me),
                'conversation_title', coalesce((select title from public.conversations where id = cid), ''), 'preview', coalesce(left(body, 80), '')),
                cid, m.id, 'msg:' || m.id::text)
        on conflict (user_id, dedupe_key) do update set type = 'mention', params = excluded.params;
      end if;
    end loop;
  end if;

  -- the created-event fired at insert time, before the attachments existed: announce the complete message
  if mtype <> 'text' then perform public._emit('chat:' || cid::text, 'message_updated', public._message_json(m)); end if;

  return public._message_json(m);
end;
$$;

create or replace function public.edit_message(message_id uuid, new_content text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.messages;
  body text := nullif(btrim(coalesce(new_content, '')), '');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = message_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if m.sender_id is distinct from me or m.type <> 'text' or m.deleted_at is not null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if body is null or char_length(body) > 4000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not public._can_post(m.conversation_id, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if m.created_at < now() - make_interval(hours => public._limit('edit_window_hours')) then raise exception 'edit_window_closed' using errcode = 'P0001'; end if;
  if body = m.content then return public._message_json(m); end if;
  update public.messages set content = body, edited_at = now() where id = message_id returning * into m;
  update public.conversations set last_message_preview = left(body, 80) where id = m.conversation_id and last_message_id = m.id;
  perform public._emit('chat:' || m.conversation_id::text, 'message_updated', public._message_json(m));
  return public._message_json(m);
end;
$$;

create or replace function public.delete_chat_message(message_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.messages;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = message_id;
  if not found or m.deleted_at is not null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public._can_read(m.conversation_id, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if m.type = 'system' or not public._can_moderate_message(m.conversation_id, me, m.sender_id) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  -- soft delete: the row stays (ordering, replies, reports), the content is wiped
  update public.messages set deleted_at = now(), deleted_by = me, content = null, metadata = '{}'::jsonb, pinned_at = null, pinned_by = null
   where id = message_id returning * into m;
  update public.conversations set last_message_preview = null where id = m.conversation_id and last_message_id = m.id;
  perform public._emit('chat:' || m.conversation_id::text, 'message_updated', public._message_json(m));
end;
$$;

create or replace function public.toggle_reaction(message_id uuid, emoji text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.messages;
  added boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._reaction_allowed(emoji) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = message_id and x.deleted_at is null and x.type <> 'system';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public._can_read(m.conversation_id, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if not public._can_react(m.conversation_id, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  perform public._check_rate('reaction');
  delete from public.message_reactions r where r.message_id = toggle_reaction.message_id and r.user_id = me and r.emoji = toggle_reaction.emoji;
  if found then
    added := false;
  else
    insert into public.message_reactions (message_id, user_id, emoji, conversation_id) values (message_id, me, emoji, m.conversation_id) on conflict do nothing;
    added := true;
  end if;
  perform public._emit('chat:' || m.conversation_id::text, 'reaction', jsonb_build_object('message_id', message_id, 'user_id', me, 'emoji', emoji, 'added', added));
  return added;
end;
$$;

create or replace function public.list_reactors(message_id uuid, emoji text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cid uuid;
begin
  select m.conversation_id into cid from public.messages m where m.id = message_id;
  if cid is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji, 'display_name', coalesce(p.display_name, p.username), 'avatar_url', p.avatar_url)
                                    order by r.created_at)
                     from public.message_reactions r join public.profiles p on p.id = r.user_id
                    where r.message_id = list_reactors.message_id and (list_reactors.emoji is null or r.emoji = list_reactors.emoji)), '[]'::jsonb);
end;
$$;

create or replace function public.pin_message(message_id uuid, pin boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m  public.messages;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = message_id and x.deleted_at is null and x.type <> 'system';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public._can_read(m.conversation_id, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if not public._can_pin(m.conversation_id, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if pin and (select count(*) from public.messages x where x.conversation_id = m.conversation_id and x.pinned_at is not null and x.deleted_at is null) >= public._limit('max_pins') then
    raise exception 'too_many_pins' using errcode = 'P0001';
  end if;
  update public.messages set pinned_at = case when pin then now() else null end, pinned_by = case when pin then me else null end
   where id = message_id returning * into m;
  perform public._emit('chat:' || m.conversation_id::text, 'message_updated', public._message_json(m));
end;
$$;

create or replace function public.list_messages(cid uuid, before_seq bigint default null, after_seq bigint default null, lim integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  n  integer := greatest(1, least(coalesce(lim, 30), case when after_seq is null then 50 else 200 end));
  items jsonb;
  more boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if after_seq is not null then
    -- catch-up after a reconnect: everything newer than the last message the client has, oldest first
    select coalesce(jsonb_agg(public._message_json(x.m) || jsonb_build_object('reactions', public._reactions_json((x.m).id, me)) order by (x.m).seq), '[]'::jsonb)
      into items from (select m from public.messages m where m.conversation_id = cid and m.seq > after_seq order by m.seq limit n) x;
    return jsonb_build_object('items', items, 'has_more', (select count(*) from public.messages m where m.conversation_id = cid and m.seq > after_seq) > n);
  end if;
  select coalesce(jsonb_agg(public._message_json(x.m) || jsonb_build_object('reactions', public._reactions_json((x.m).id, me)) order by (x.m).seq desc), '[]'::jsonb)
    into items from (select m from public.messages m where m.conversation_id = cid and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x;
  more := exists (select 1 from public.messages m where m.conversation_id = cid and m.seq < coalesce((select min((i ->> 'seq')::bigint) from jsonb_array_elements(items) i), 0));
  return jsonb_build_object('items', items, 'has_more', more);
end;
$$;

create or replace function public._reactions_json(mid uuid, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('emoji', g.emoji, 'count', g.n, 'mine', g.mine) order by g.first_at), '[]'::jsonb)
    from (select r.emoji, count(*) n, bool_or(r.user_id = viewer) mine, min(r.created_at) first_at
            from public.message_reactions r where r.message_id = mid group by r.emoji) g;
$$;

create or replace function public.list_pinned_messages(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).pinned_at desc)
                     from (select m from public.messages m where m.conversation_id = cid and m.pinned_at is not null and m.deleted_at is null order by m.pinned_at desc limit 20) x), '[]'::jsonb);
end;
$$;

-- Search inside ONE conversation the caller can read. Text: prefix match on every word (GIN index) or substring.
create or replace function public.search_messages(cid uuid, term text default null, from_user uuid default null,
  since timestamptz default null, until timestamptz default null, media_only boolean default false, before_seq bigint default null, lim integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cleaned text := btrim(coalesce(term, ''));
  tsq tsquery := null;
  pattern text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if char_length(cleaned) > 100 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if cleaned <> '' then
    pattern := replace(replace(replace(cleaned, '\', '\\'), '%', '\%'), '_', '\_');
    begin
      tsq := to_tsquery('simple', (select string_agg(quote_literal(w) || ':*', ' & ') from regexp_split_to_table(regexp_replace(lower(cleaned), '[^[:alnum:]\s]', ' ', 'g'), '\s+') w where w <> ''));
    exception when others then tsq := null; end;
  end if;
  return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc)
    from (select m from public.messages m
           where m.conversation_id = cid and m.deleted_at is null and m.type <> 'system'
             and (cleaned = '' or (tsq is not null and m.content_tsv @@ tsq) or m.content ilike '%' || pattern || '%' escape '\')
             and (from_user is null or m.sender_id = from_user)
             and (since is null or m.created_at >= since) and (until is null or m.created_at < until)
             and (not coalesce(media_only, false) or m.type in ('image', 'video', 'audio', 'file'))
             and (before_seq is null or m.seq < before_seq)
           order by m.seq desc limit greatest(1, least(coalesce(lim, 30), 50))) x), '[]'::jsonb);
end;
$$;

-- Media gallery of a conversation (shared media screen)
create or replace function public.list_media(cid uuid, kind text default null, before_seq bigint default null, lim integer default 40) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc)
    from (select m from public.messages m where m.conversation_id = cid and m.deleted_at is null and m.type in ('image', 'video', 'audio', 'file')
             and (kind is null or m.type = kind) and (before_seq is null or m.seq < before_seq) order by m.seq desc limit greatest(1, least(coalesce(lim, 40), 100))) x), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Read state
-- ---------------------------------------------------------------------------

create or replace function public.mark_delivered(cid uuid, up_to_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  insert into public.conversation_user_state (conversation_id, user_id, last_delivered_seq, last_delivered_at)
    values (cid, me, least(up_to_seq, (select last_message_seq from public.conversations where id = cid)), now())
  on conflict (conversation_id, user_id) do update
    set last_delivered_seq = excluded.last_delivered_seq, last_delivered_at = now(), updated_at = now()
    where excluded.last_delivered_seq > public.conversation_user_state.last_delivered_seq;
  if found then perform public._emit('chat:' || cid::text, 'receipt', jsonb_build_object('user_id', me)); end if;
end;
$$;

create or replace function public.mark_read(cid uuid, up_to_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  upto bigint;
  newly boolean := false;
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  upto := least(coalesce(up_to_seq, 0), (select last_message_seq from public.conversations where id = cid));
  insert into public.conversation_user_state (conversation_id, user_id, last_read_seq, last_delivered_seq, last_read_at, last_delivered_at)
    values (cid, me, upto, upto, now(), now())
  on conflict (conversation_id, user_id) do update
    set last_read_seq = excluded.last_read_seq, last_read_at = now(),
        last_delivered_seq = greatest(public.conversation_user_state.last_delivered_seq, excluded.last_delivered_seq),
        unread_count = 0, updated_at = now()
    where excluded.last_read_seq > public.conversation_user_state.last_read_seq;
  newly := found;
  if newly then
    -- recount: messages from others that are still newer than the pointer (normally 0)
    update public.conversation_user_state s
       set unread_count = least((select count(*) from public.messages m where m.conversation_id = cid and m.seq > s.last_read_seq
                                  and m.sender_id is distinct from me and m.type <> 'system' and m.deleted_at is null), 999)
     where s.conversation_id = cid and s.user_id = me;
    perform public._emit('chat:' || cid::text, 'receipt', jsonb_build_object('user_id', me));
    perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid, 'seq', upto));
  end if;
end;
$$;

-- Everyone's pointers. Hidden when the other person switched receipts off, and hidden from you if YOU switched them off.
create or replace function public.get_receipts(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mine boolean;
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  mine := coalesce((select s.show_read_receipts from public.user_privacy_settings s where s.user_id = me), true);
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id,
            'last_delivered_seq', s.last_delivered_seq,
            'last_read_seq', case when mine and coalesce(p.show_read_receipts, true) then s.last_read_seq end))
       from public.conversation_user_state s
       join public.conversation_members m on m.conversation_id = s.conversation_id and m.user_id = s.user_id and m.left_at is null
       left join public.user_privacy_settings p on p.user_id = s.user_id
      where s.conversation_id = cid and s.user_id <> me), '[]'::jsonb);
end;
$$;

create or replace function public.set_conversation_state(cid uuid, muted boolean default null, pinned boolean default null, archived boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  perform public._ensure_state(cid, me);
  update public.conversation_user_state
     set is_muted = coalesce(muted, is_muted), is_pinned = coalesce(pinned, is_pinned),
         archived_at = case when archived is null then archived_at when archived then coalesce(archived_at, now()) else null end, updated_at = now()
   where conversation_id = cid and user_id = me;
  perform public._emit('inbox:' || me::text, 'conversation_updated', jsonb_build_object('conversation_id', cid));
end;
$$;

-- ---------------------------------------------------------------------------
-- Lists
-- ---------------------------------------------------------------------------

create or replace function public.list_conversations(filter text default 'all', include_archived boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(row_to_json(q)::jsonb order by q.is_pinned desc, q.sort_at desc nulls last) from (
    select c.id, c.type,
           case when c.type = 'direct' then coalesce(o.display_name, o.username) else c.title end as title,
           case when c.type = 'direct' then o.avatar_url else null end as other_avatar_url,
           c.avatar_path, c.max_members,
           o.id as other_user_id, o.username as other_username,
           (select count(*) from public.conversation_members x where x.conversation_id = c.id and x.left_at is null) as member_count,
           c.last_message_id, c.last_message_seq, c.last_message_at, c.last_message_type, c.last_message_preview, c.last_message_sender,
           coalesce(s.unread_count, 0) as unread_count, coalesce(s.is_muted, false) as is_muted, coalesce(s.is_pinned, false) as is_pinned,
           s.archived_at, s.last_read_seq,
           (c.type = 'direct' and public.is_blocked_between(me, o.id)) as blocked,
           (select pr.last_seen_at from public.user_presence pr where pr.user_id = o.id and public.can_see_presence(o.id)) as other_last_seen,
           mm.role as my_role,
           coalesce(c.last_message_at, c.created_at) as sort_at
      from public.conversation_members mm
      join public.conversations c on c.id = mm.conversation_id
      left join public.conversation_user_state s on s.conversation_id = c.id and s.user_id = me
      left join lateral (select p.id, p.username, p.display_name, p.avatar_url
                           from public.conversation_members om join public.profiles p on p.id = om.user_id
                          where c.type = 'direct' and om.conversation_id = c.id and om.user_id <> me limit 1) o on true
     where mm.user_id = me and mm.left_at is null and c.closed_at is null
       and (include_archived or s.archived_at is null)
       and (filter = 'all' or (filter = 'unread' and coalesce(s.unread_count, 0) > 0) or (filter = 'direct' and c.type = 'direct') or (filter = 'groups' and c.type = 'group'))
     order by coalesce(s.is_pinned, false) desc, coalesce(c.last_message_at, c.created_at) desc
     limit 200) q), '[]'::jsonb);
end;
$$;

create or replace function public.get_conversation(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c public.conversations;
begin
  if me is null or not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  select * into c from public.conversations where id = cid;
  return jsonb_build_object('id', c.id, 'type', c.type, 'title', c.title, 'description', c.description, 'avatar_path', c.avatar_path, 'max_members', c.max_members,
    'closed_at', c.closed_at, 'created_at', c.created_at, 'my_role', public._member_role(cid, me),
    'state', (select to_jsonb(s) - 'conversation_id' - 'user_id' from public.conversation_user_state s where s.conversation_id = cid and s.user_id = me),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'joined_at', m.joined_at, 'muted_until', m.muted_until,
                'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url) order by public._role_rank(m.role) desc, p.username)
              from public.conversation_members m join public.profiles p on p.id = m.user_id where m.conversation_id = cid and m.left_at is null), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports, notifications, push tokens
-- ---------------------------------------------------------------------------

create or replace function public.report_message(message_id uuid, reason text, details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m public.messages;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into m from public.messages x where x.id = message_id;
  if not found or m.type = 'system' or m.sender_id = me then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public._can_read(m.conversation_id, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if details is not null and char_length(details) > 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._check_rate('report');
  insert into public.chat_reports (reporter_id, message_id, conversation_id, reason, details) values (me, report_message.message_id, m.conversation_id, report_message.reason, nullif(btrim(coalesce(details, '')), ''))
    on conflict on constraint chat_reports_reporter_id_message_id_key do nothing;
end;
$$;

create or replace function public.list_notifications(unread_only boolean default false, lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(to_jsonb(n) - 'user_id' - 'pushed_at' - 'dedupe_key' order by n.created_at desc)
    from (select * from public.notification_events e where e.user_id = me and (not unread_only or e.read_at is null) order by e.created_at desc limit greatest(1, least(coalesce(lim, 50), 100))) n), '[]'::jsonb);
end;
$$;

create or replace function public.mark_notifications_read(ids uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  update public.notification_events set read_at = now() where user_id = me and read_at is null and (ids is null or id = any (ids));
end;
$$;

create or replace function public.register_push_token(push_token text, device_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if device_platform not in ('ios', 'android') or push_token is null or char_length(push_token) not between 10 and 300 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  insert into public.push_tokens (user_id, token, platform) values (me, push_token, device_platform)
    on conflict (token) do update set user_id = me, platform = excluded.platform, updated_at = now();
  delete from public.push_tokens where user_id = me and id not in (select id from public.push_tokens where user_id = me order by updated_at desc limit 10);
end;
$$;

create or replace function public.unregister_push_token(push_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = push_token and user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on public.chat_limits, public.rate_events, public.chat_role_permissions, public.conversations, public.conversation_members,
  public.conversation_user_state, public.messages, public.message_attachments, public.message_reactions, public.message_mentions,
  public.chat_reports, public.group_invites, public.notification_events, public.push_tokens from anon, authenticated, public;

grant select on public.chat_role_permissions, public.conversations, public.conversation_members, public.conversation_user_state,
  public.messages, public.message_attachments, public.message_reactions, public.message_mentions, public.chat_reports,
  public.notification_events to authenticated;

-- Internal helpers are not callable by clients; the policy/realtime-facing ones are.
revoke execute on function
  public._limit(text), public._check_rate(text), public._role_rank(text), public._role_can(text, text, text),
  public._channel_can_read(uuid, uuid), public._channel_can_post(uuid, uuid), public._channel_can_moderate(uuid, uuid, uuid),
  public._channel_can_pin(uuid, uuid), public._channel_can_react(uuid, uuid), public._member_role(uuid, uuid), public._other_member(uuid, uuid),
  public._can_read(uuid, uuid), public._can_post(uuid, uuid), public._can_moderate_message(uuid, uuid, uuid), public._can_pin(uuid, uuid),
  public._can_react(uuid, uuid), public._reaction_allowed(text), public._mime_ok(text, text), public._message_json(public.messages),
  public._emit(text, text, jsonb), public._notification_wanted(uuid, text), public._on_message_insert(), public._ensure_state(uuid, uuid),
  public._system_message(uuid, uuid, text, jsonb), public._can_add_to_group(uuid, uuid), public._assert_group(uuid, uuid, text),
  public._new_token(), public._hash_token(text), public._reactions_json(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.can_read_conversation(uuid), public.can_post_conversation(uuid), public.can_use_chat_topic(text), public.try_uuid(text) from public, anon;
grant execute on function public.can_read_conversation(uuid), public.can_post_conversation(uuid), public.can_use_chat_topic(text), public.try_uuid(text) to authenticated;

revoke execute on function
  public.start_direct_conversation(uuid), public.create_group(text, text, uuid[], integer), public.add_group_members(uuid, uuid[]),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid), public.set_group_role(uuid, uuid, text), public.transfer_group_ownership(uuid, uuid),
  public.update_group(uuid, text, text, text, boolean), public.close_group(uuid), public.mute_group_member(uuid, uuid, integer),
  public.create_group_invite(uuid, integer, integer), public.revoke_group_invite(uuid), public.list_group_invites(uuid), public.join_group_by_invite(text),
  public.send_message(uuid, text, text, uuid, uuid, jsonb, uuid[], jsonb), public.edit_message(uuid, text), public.delete_chat_message(uuid),
  public.toggle_reaction(uuid, text), public.list_reactors(uuid, text), public.pin_message(uuid, boolean), public.list_messages(uuid, bigint, bigint, integer),
  public.list_pinned_messages(uuid), public.search_messages(uuid, text, uuid, timestamptz, timestamptz, boolean, bigint, integer),
  public.list_media(uuid, text, bigint, integer), public.mark_delivered(uuid, bigint), public.mark_read(uuid, bigint), public.get_receipts(uuid),
  public.set_conversation_state(uuid, boolean, boolean, boolean), public.list_conversations(text, boolean), public.get_conversation(uuid),
  public.report_message(uuid, text, text), public.list_notifications(boolean, integer), public.mark_notifications_read(uuid[]),
  public.register_push_token(text, text), public.unregister_push_token(text)
  from public, anon;
grant execute on function
  public.start_direct_conversation(uuid), public.create_group(text, text, uuid[], integer), public.add_group_members(uuid, uuid[]),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid), public.set_group_role(uuid, uuid, text), public.transfer_group_ownership(uuid, uuid),
  public.update_group(uuid, text, text, text, boolean), public.close_group(uuid), public.mute_group_member(uuid, uuid, integer),
  public.create_group_invite(uuid, integer, integer), public.revoke_group_invite(uuid), public.list_group_invites(uuid), public.join_group_by_invite(text),
  public.send_message(uuid, text, text, uuid, uuid, jsonb, uuid[], jsonb), public.edit_message(uuid, text), public.delete_chat_message(uuid),
  public.toggle_reaction(uuid, text), public.list_reactors(uuid, text), public.pin_message(uuid, boolean), public.list_messages(uuid, bigint, bigint, integer),
  public.list_pinned_messages(uuid), public.search_messages(uuid, text, uuid, timestamptz, timestamptz, boolean, bigint, integer),
  public.list_media(uuid, text, bigint, integer), public.mark_delivered(uuid, bigint), public.mark_read(uuid, bigint), public.get_receipts(uuid),
  public.set_conversation_state(uuid, boolean, boolean, boolean), public.list_conversations(text, boolean), public.get_conversation(uuid),
  public.report_message(uuid, text, text), public.list_notifications(boolean, integer), public.mark_notifications_read(uuid[]),
  public.register_push_token(text, text), public.unregister_push_token(text)
  to authenticated;
