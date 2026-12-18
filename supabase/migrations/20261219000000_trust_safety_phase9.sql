-- Phase 9: trust, safety and moderation (docs/PHASE-9-TRUST-SAFETY.md).
--
-- One moderation core for the whole platform, built ON TOP of what Phases 3-8 already enforce (blocks, room staff, community roles,
-- the rate limiter, the economy ledger), never instead of it:
--   * platform_staff          - the only platform-wide roles (admin, moderator). Granted by an admin or by SQL; never by a client.
--   * report_reasons          - configurable taxonomy (data, translated by id in the app).
--   * user_reports (+ evidence, notes) - one report store for every target kind; chat_reports are mirrored into it by a trigger.
--   * user_restrictions       - suspension and scoped restrictions with explicit end times; appeals in moderation_appeals.
--   * user_mutes              - personal mute (no notifications from that person).
--   * moderation_actions      - immutable history of every moderation action (platform, room, community, chat), mostly written by
--                               triggers on the existing tables, so the Phase 4/5 functions did not need rewriting.
--   * admin_audit_log         - immutable record of every staff operation.
--   * security_events         - suspicious activity found by Phase 9 functions and by the security scan.
-- Enforcement is server side: BEFORE INSERT triggers on the existing tables refuse writes by a suspended or restricted caller, even
-- through the older SECURITY DEFINER functions. Clients get no table privileges; everything goes through the functions at the end.
-- A function that RAISES rolls back what it logged, so Phase 9 staff functions log a denied attempt and RETURN {"error": ...}.
-- Additive and idempotent: safe to run twice. Rollback: supabase/rollback/20261219000000_trust_safety_phase9.down.sql.

-- ---------------------------------------------------------------------------
-- Limits (the Phase 5 limiter's table; editable with SQL, never in code)
-- ---------------------------------------------------------------------------
insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('friend_request',        30,  3600, 'friend requests sent per user per hour'),
  ('room_create',           10,  3600, 'virtual rooms created per user per hour'),
  ('room_join',             60,  3600, 'virtual room joins per user per hour'),
  ('event_create',          30, 86400, 'events created per user per day (an organiser may schedule a series in one sitting)'),
  ('appeal',                 3, 86400, 'moderation appeals per user per day'),
  ('username_change',        5, 86400, 'username changes per user per day'),
  ('mute_person',           60,  3600, 'personal mutes per user per hour'),
  ('staff_action',         600,  3600, 'moderation operations per staff member per hour'),
  ('sec_reports_by_user',   10,  3600, 'security scan: reports by one user per hour that raise an alert'),
  ('sec_reports_against',    5, 86400, 'security scan: distinct reporters against one target per day that raise an alert'),
  ('sec_gift_burst',        20,   600, 'security scan: gifts sent by one user in 10 minutes that raise an alert'),
  ('sec_message_burst',    300,   600, 'security scan: messages by one user in 10 minutes that raise an alert'),
  ('sec_sessions',          10,     0, 'security scan: active auth sessions of one user that raise an alert'),
  ('mod_max_minutes',    10080,     0, 'longest restriction a moderator (not an admin) may set, minutes (7 days)'),
  ('admin_adjust_max',  100000,     0, 'largest single coin adjustment by an admin')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.platform_staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null check (role in ('admin', 'moderator')),
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.platform_staff is 'Platform-wide staff. The first admin is added with SQL by the owner; later changes only through admin_set_staff_role.';

create table if not exists public.report_reasons (
  id           text primary key check (id ~ '^[a-z][a-z0-9_]{1,39}$'),
  target_kinds text[] not null check (cardinality(target_kinds) between 1 and 12),
  severity     integer not null default 2 check (severity between 1 and 4),
  sort         integer not null default 100,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
comment on table public.report_reasons is 'Report taxonomy. The app translates reasons by id (moderation.reason.<id>); a new reason is a row plus two translations.';

insert into public.report_reasons (id, target_kinds, severity, sort) values
  ('spam',                  array['user','profile','message','conversation','community','community_member','room','room_participant','event','game_room'], 1, 10),
  ('harassment',            array['user','profile','message','conversation','community_member','room_participant','event','game_room'], 3, 20),
  ('hate',                  array['user','profile','message','conversation','community','community_member','room','room_participant','event','game_room'], 3, 30),
  ('violence',              array['user','profile','message','conversation','community','community_member','room','room_participant','event'], 4, 40),
  ('sexual',                array['user','profile','message','conversation','community','community_member','room','room_participant','event','game_room'], 3, 50),
  ('self_harm',             array['user','profile','message','conversation','community_member','room_participant'], 4, 60),
  ('impersonation',         array['user','profile','community','community_member'], 2, 70),
  ('scam',                  array['user','profile','message','conversation','community','event','economy'], 3, 80),
  ('cheating',              array['user','game_room','room_participant','economy'], 2, 90),
  ('economy_abuse',         array['user','economy'], 3, 100),
  ('inappropriate_content', array['profile','message','community','room','event','game_room'], 2, 110),
  ('underage',              array['user','profile'], 4, 120),
  ('other',                 array['user','profile','message','conversation','community','community_member','room','room_participant','event','game_room','economy'], 1, 999)
on conflict (id) do nothing;

create table if not exists public.user_reports (
  id             uuid primary key default gen_random_uuid(),
  reporter_id    uuid references auth.users (id) on delete set null,
  target_kind    text not null check (target_kind in ('user', 'profile', 'message', 'conversation', 'community', 'community_member',
                                                     'room', 'room_participant', 'event', 'game_room', 'economy')),
  target_id      uuid not null,
  target_user_id uuid references auth.users (id) on delete set null,
  context_id     uuid,
  reason_id      text not null references public.report_reasons (id),
  description    text check (description is null or char_length(description) <= 1000),
  status         text not null default 'pending'
                   check (status in ('pending', 'under_review', 'escalated', 'action_taken', 'dismissed', 'closed')),
  priority       integer not null default 1 check (priority between 1 and 4),
  assigned_to    uuid references auth.users (id) on delete set null,
  resolution     text check (resolution is null or char_length(resolution) <= 1000),
  source         text not null default 'app' check (source in ('app', 'chat_report')),
  source_ref     uuid,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  resolved_at    timestamptz
);
comment on table public.user_reports is 'Every report (all target kinds). Written only by submit_report and the chat_reports mirror; read by staff functions.';
-- One OPEN report per reporter and target: repeats are answered with the existing report (duplicate spam prevention).
create unique index if not exists user_reports_open_once on public.user_reports (reporter_id, target_kind, target_id)
  where status in ('pending', 'under_review', 'escalated');
create unique index if not exists user_reports_source_ref on public.user_reports (source_ref) where source_ref is not null;
create index if not exists user_reports_queue_idx on public.user_reports (status, priority desc, created_at desc);
create index if not exists user_reports_target_user_idx on public.user_reports (target_user_id, created_at desc);
create index if not exists user_reports_target_idx on public.user_reports (target_kind, target_id);
create index if not exists user_reports_reporter_idx on public.user_reports (reporter_id, created_at desc);
create index if not exists user_reports_assigned_idx on public.user_reports (assigned_to) where status in ('pending', 'under_review', 'escalated');

create table if not exists public.report_evidence (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid not null references public.user_reports (id) on delete cascade,
  kind       text not null check (kind in ('message', 'profile', 'room', 'community', 'event', 'game_room', 'conversation')),
  ref_id     uuid,
  snapshot   jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 8000),
  created_at timestamptz not null default now()
);
comment on table public.report_evidence is 'Server-made copy of what was reported at the time of the report, so deleting a message does not erase the evidence.';
create index if not exists report_evidence_report_idx on public.report_evidence (report_id);

create table if not exists public.report_notes (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid not null references public.user_reports (id) on delete cascade,
  author_id  uuid references auth.users (id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists report_notes_report_idx on public.report_notes (report_id, created_at);

create table if not exists public.user_restrictions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('suspended', 'chat', 'social', 'community', 'room', 'events', 'games', 'economy', 'report')),
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz,
  reason        text not null check (char_length(btrim(reason)) between 3 and 500),
  report_id     uuid references public.user_reports (id) on delete set null,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  revoked_at    timestamptz,
  revoked_by    uuid references auth.users (id) on delete set null,
  revoke_reason text check (revoke_reason is null or char_length(revoke_reason) <= 500),
  constraint user_restrictions_end_after_start check (ends_at is null or ends_at > starts_at)
);
comment on table public.user_restrictions is 'Account enforcement. ends_at null = permanent. A row is never deleted to lift it: revoked_at is set (history stays).';
create index if not exists user_restrictions_active_idx on public.user_restrictions (user_id, kind) where revoked_at is null;

create table if not exists public.moderation_appeals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  restriction_id uuid not null references public.user_restrictions (id) on delete cascade,
  body           text not null check (char_length(btrim(body)) between 10 and 2000),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by    uuid references auth.users (id) on delete set null,
  reviewed_at    timestamptz,
  decision       text check (decision is null or char_length(decision) <= 1000),
  created_at     timestamptz not null default now()
);
create unique index if not exists moderation_appeals_one_pending on public.moderation_appeals (restriction_id) where status = 'pending';
create index if not exists moderation_appeals_queue_idx on public.moderation_appeals (status, created_at);

create table if not exists public.user_mutes (
  muter_id   uuid not null references auth.users (id) on delete cascade,
  muted_id   uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  constraint user_mutes_not_self check (muter_id <> muted_id)
);
create index if not exists user_mutes_muted_idx on public.user_mutes (muted_id);

create table if not exists public.moderation_actions (
  id             bigint generated always as identity primary key,
  actor_id       uuid references auth.users (id) on delete set null,
  target_user_id uuid references auth.users (id) on delete set null,
  scope          text not null check (scope in ('platform', 'room', 'community', 'chat')),
  scope_id       uuid,
  action         text not null check (char_length(action) between 2 and 60),
  reason         text check (reason is null or char_length(reason) <= 500),
  report_id      uuid references public.user_reports (id) on delete set null,
  detail         jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 4000),
  created_at     timestamptz not null default now()
);
comment on table public.moderation_actions is 'Immutable history of moderation actions. Room and community rows are written by triggers on the Phase 4/5 tables.';
create index if not exists moderation_actions_target_idx on public.moderation_actions (target_user_id, id desc);
create index if not exists moderation_actions_scope_idx on public.moderation_actions (scope, scope_id, id desc);

create table if not exists public.admin_audit_log (
  id            bigint generated always as identity primary key,
  actor_id      uuid references auth.users (id) on delete set null,
  action        text not null check (char_length(action) between 2 and 60),
  resource_kind text not null check (char_length(resource_kind) between 2 and 40),
  resource_id   text,
  detail        jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 4000),
  created_at    timestamptz not null default now()
);
comment on table public.admin_audit_log is 'Immutable record of every staff operation (who, what, which resource, when).';
create index if not exists admin_audit_log_actor_idx on public.admin_audit_log (actor_id, id desc);
create index if not exists admin_audit_log_action_idx on public.admin_audit_log (action, id desc);

create table if not exists public.security_events (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind in ('unauthorized_access', 'role_change', 'report_abuse', 'mass_reporting', 'spam_suspected',
                                                'suspicious_reward', 'suspicious_wallet', 'suspicious_session', 'restricted_attempt',
                                                'account_takeover_suspected', 'abnormal_api_usage')),
  severity      text not null check (severity in ('low', 'medium', 'high', 'critical')),
  user_id       uuid references auth.users (id) on delete set null,
  resource_kind text,
  resource_id   text,
  detail        jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 4000),
  status        text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  resolution    text check (resolution is null or char_length(resolution) <= 1000),
  resolved_by   uuid references auth.users (id) on delete set null,
  resolved_at   timestamptz,
  dedupe_key    text unique,
  created_at    timestamptz not null default now()
);
comment on table public.security_events is 'Suspicious activity. Never holds passwords, tokens or message text; detail holds counts and ids only.';
create index if not exists security_events_queue_idx on public.security_events (status, id desc);
create index if not exists security_events_user_idx on public.security_events (user_id, id desc);

create table if not exists public.security_scan_state (
  id       integer primary key default 1 check (id = 1),
  last_run timestamptz
);
insert into public.security_scan_state (id, last_run) values (1, null) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row level security: on for every new table. No client grants: every access goes through the functions below.
-- The taxonomy is the one exception (read-only, active rows).
-- ---------------------------------------------------------------------------
alter table public.platform_staff enable row level security;
alter table public.report_reasons enable row level security;
alter table public.user_reports enable row level security;
alter table public.report_evidence enable row level security;
alter table public.report_notes enable row level security;
alter table public.user_restrictions enable row level security;
alter table public.moderation_appeals enable row level security;
alter table public.user_mutes enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.security_events enable row level security;
alter table public.security_scan_state enable row level security;

revoke all on public.platform_staff, public.report_reasons, public.user_reports, public.report_evidence, public.report_notes,
  public.user_restrictions, public.moderation_appeals, public.user_mutes, public.moderation_actions, public.admin_audit_log,
  public.security_events, public.security_scan_state from public, anon, authenticated;
grant select on public.report_reasons to authenticated;
drop policy if exists report_reasons_read on public.report_reasons;
create policy report_reasons_read on public.report_reasons for select to authenticated using (active);

-- History tables cannot be changed or deleted, not even by a SECURITY DEFINER function. Only the retention purge (owner/service)
-- switches this off for its own transaction.
-- Rows are never edited or deleted, with two exceptions: the retention purge (socialhub.purge, DELETE only) and the
-- `on delete set null` of a deleted account or report. That update may only turn the person/report links into null; every
-- other column must stay as it was (an account deletion anonymises the history, it does not erase it).
create or replace function public._immutable_row() returns trigger
language plpgsql set search_path = '' as $$
declare
  links constant text[] := array['actor_id', 'target_user_id', 'report_id'];
  n jsonb;
  o jsonb;
begin
  if current_setting('socialhub.purge', true) = 'on' and tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' then
    n := to_jsonb(new);
    o := to_jsonb(old);
    if (n - links) = (o - links)
       and not exists (select 1 from unnest(links) k where (n -> k) is distinct from (o -> k) and (n -> k) <> 'null'::jsonb) then
      return new;
    end if;
  end if;
  raise exception 'immutable' using errcode = 'P0001';
end;
$$;
drop trigger if exists moderation_actions_immutable on public.moderation_actions;
create trigger moderation_actions_immutable before update or delete on public.moderation_actions
  for each row execute function public._immutable_row();
drop trigger if exists admin_audit_log_immutable on public.admin_audit_log;
create trigger admin_audit_log_immutable before update or delete on public.admin_audit_log
  for each row execute function public._immutable_row();

-- ---------------------------------------------------------------------------
-- Internal helpers (revoked from clients at the end)
-- ---------------------------------------------------------------------------
create or replace function public._staff_role(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.role from public.platform_staff s where s.user_id = uid;
$$;

create or replace function public._staff_rank(r text) returns integer
language sql immutable set search_path = '' as $$
  select case r when 'admin' then 2 when 'moderator' then 1 else 0 end;
$$;

-- The caller's active restriction that blocks `kind` (a suspension blocks every kind). Null when none.
create or replace function public._active_restriction(uid uuid, k text) returns public.user_restrictions
language sql stable security definer set search_path = '' as $$
  select r.* from public.user_restrictions r
   where r.user_id = uid and r.revoked_at is null and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())
     and (r.kind = 'suspended' or r.kind = k)
   order by (r.kind = 'suspended') desc, r.ends_at desc nulls first
   limit 1;
$$;

create or replace function public.is_restricted(uid uuid, k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public._active_restriction(uid, k)).id is not null;
$$;

create or replace function public._assert_not_restricted(k text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.user_restrictions;
begin
  if me is null then return; end if;
  r := public._active_restriction(me, k);
  if r.id is null then return; end if;
  if r.kind = 'suspended' then raise exception 'account_suspended' using errcode = 'P0001'; end if;
  raise exception 'account_restricted' using errcode = 'P0001';
end;
$$;

create or replace function public._audit(actor uuid, act text, rkind text, rid text, det jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit_log (actor_id, action, resource_kind, resource_id, detail) values (actor, act, rkind, rid, coalesce(det, '{}'::jsonb));
$$;

create or replace function public._mod_action(actor uuid, target uuid, sc text, sid uuid, act text, why text default null,
                                               det jsonb default '{}'::jsonb, rep uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.moderation_actions (actor_id, target_user_id, scope, scope_id, action, reason, detail, report_id)
  values (actor, target, sc, sid, act, left(why, 500), coalesce(det, '{}'::jsonb), rep);
$$;

create or replace function public._security_event(k text, sev text, uid uuid, rkind text, rid text, det jsonb default '{}'::jsonb,
                                                  dedupe text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  values (k, sev, uid, rkind, rid, coalesce(det, '{}'::jsonb), dedupe)
  on conflict (dedupe_key) do nothing;
$$;

-- A refused staff call: recorded (it commits, because the caller returns this instead of raising) and answered with a stable code.
create or replace function public._deny(fn text, needed text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._security_event('unauthorized_access', case when public._staff_role(me) is null then 'medium' else 'low' end, me, 'function', fn,
    jsonb_build_object('needed', needed, 'role', public._staff_role(me)),
    'deny:' || coalesce(me::text, 'anon') || ':' || fn || ':' || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'));
  return jsonb_build_object('error', 'forbidden');
end;
$$;

-- Staff gate: returns the caller's role or null. min_role 'moderator' accepts admins too.
create or replace function public._staff_gate(min_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare r text := public._staff_role((select auth.uid()));
begin
  if r is null or public._staff_rank(r) < public._staff_rank(min_role) then return null; end if;
  if public.is_restricted((select auth.uid()), 'suspended') then return null; end if;
  perform public._check_rate('staff_action');
  return r;
end;
$$;

create or replace function public._notify(uid uuid, typ text, params jsonb, dedupe text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_events (user_id, type, params, dedupe_key) values (uid, typ, coalesce(params, '{}'::jsonb), dedupe)
  on conflict (user_id, dedupe_key) do nothing;
$$;

create or replace function public._person_json(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when uid is null then null else coalesce(
    (select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
       from public.profiles p where p.id = uid),
    jsonb_build_object('id', uid, 'username', null, 'display_name', null, 'avatar_url', null)) end;
$$;

-- ---------------------------------------------------------------------------
-- Enforcement: BEFORE INSERT/UPDATE triggers on the existing tables. They act only when the row's actor is the signed-in caller,
-- so server jobs, the service role and system rows are never blocked. They run inside the Phase 3-8 functions too.
-- ---------------------------------------------------------------------------
create or replace function public._enforce_restriction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  actor uuid;
  k     text := tg_argv[0];
  act   text := nullif(tg_argv[1], '');
  j     jsonb := to_jsonb(new);
begin
  if me is null then return new; end if;
  actor := nullif(j ->> tg_argv[2], '')::uuid;
  if actor is distinct from me then return new; end if;
  if tg_table_name = 'messages' and j ->> 'type' = 'system' then return new; end if;
  if tg_table_name = 'community_members' and j ->> 'status' <> 'active' then return new; end if;
  perform public._assert_not_restricted(k);
  if act is not null then perform public._check_rate(act); end if;
  return new;
end;
$$;

do $$
declare
  t record;
begin
  for t in select * from (values
      ('messages',               'chat',      '',              'sender_id'),
      ('conversations',          'chat',      '',              'created_by'),
      ('friendships',            'social',    'friend_request','requester_id'),
      ('user_gifts',             'economy',   '',              'sender_id'),
      ('store_purchases',        'economy',   '',              'user_id'),
      ('daily_login_claims',     'economy',   '',              'user_id'),
      ('room_participants',      'room',      'room_join',     'user_id'),
      ('virtual_rooms',          'room',      'room_create',   'host_id'),
      ('world_events',           'events',    'event_create',  'owner_id'),
      ('communities',            'community', '',              'owner_id'),
      ('community_members',      'community', '',              'user_id'),
      ('game_rooms',             'games',     '',              'host_id'),
      ('game_room_participants', 'games',     '',              'user_id')
    ) as v(tbl, kind, rate, col)
  loop
    if to_regclass('public.' || t.tbl) is not null then
      execute format('drop trigger if exists %I on public.%I', t.tbl || '_p9_enforce', t.tbl);
      execute format('create trigger %I before insert on public.%I for each row execute function public._enforce_restriction(%L, %L, %L)',
                     t.tbl || '_p9_enforce', t.tbl, t.kind, t.rate, t.col);
    end if;
  end loop;
end $$;

-- Profiles: a suspended user cannot edit the profile; a username change is rate limited.
create or replace function public._enforce_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or new.id <> me then return new; end if;
  if row(new.username, new.display_name, new.bio, new.avatar_url) is distinct from row(old.username, old.display_name, old.bio, old.avatar_url) then
    perform public._assert_not_restricted('suspended');
  end if;
  if new.username is distinct from old.username then perform public._check_rate('username_change'); end if;
  return new;
end;
$$;
drop trigger if exists profiles_p9_enforce on public.profiles;
create trigger profiles_p9_enforce before update on public.profiles for each row execute function public._enforce_profile_update();

-- Personal mute: no notification caused by a muted person's message.
create or replace function public._mute_filter_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sender uuid;
begin
  if new.message_id is null then return new; end if;
  select m.sender_id into sender from public.messages m where m.id = new.message_id;
  if sender is not null and exists (select 1 from public.user_mutes u where u.muter_id = new.user_id and u.muted_id = sender) then
    return null;
  end if;
  return new;
end;
$$;
drop trigger if exists notification_events_p9_mute on public.notification_events;
create trigger notification_events_p9_mute before insert on public.notification_events for each row execute function public._mute_filter_notification();

-- ---------------------------------------------------------------------------
-- Moderation history written by triggers on the Phase 4/5 tables (the old functions stay as they are).
-- Only actions by a signed-in caller are written; timeouts and sweeps are not moderation.
-- ---------------------------------------------------------------------------
create or replace function public._log_room_ban() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then return null; end if;
  if tg_op = 'DELETE' then
    perform public._mod_action(me, old.user_id, 'room', old.room_id, 'room_unban');
  elsif tg_op = 'INSERT' or new.reason is distinct from old.reason or new.expires_at is distinct from old.expires_at then
    perform public._mod_action(me, new.user_id, 'room', new.room_id, case when new.reason = 'kicked' then 'room_kick' else 'room_ban' end, null,
                               jsonb_build_object('expires_at', new.expires_at));
  end if;
  return null;
end;
$$;
drop trigger if exists room_bans_p9_log on public.room_bans;
create trigger room_bans_p9_log after insert or update or delete on public.room_bans for each row execute function public._log_room_ban();

create or replace function public._log_room_mute() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or new.muted_until is not distinct from old.muted_until then return null; end if;
  perform public._mod_action(me, new.user_id, 'room', new.room_id, case when new.muted_until is null then 'room_unmute' else 'room_mute' end, null,
                             jsonb_build_object('until', new.muted_until));
  return null;
end;
$$;
drop trigger if exists room_participants_p9_log on public.room_participants;
create trigger room_participants_p9_log after update of muted_until on public.room_participants for each row execute function public._log_room_mute();

create or replace function public._log_room_moderator() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then return null; end if;
  if tg_op = 'INSERT' then perform public._mod_action(me, new.user_id, 'room', new.room_id, 'room_moderator_add');
  else perform public._mod_action(me, old.user_id, 'room', old.room_id, 'room_moderator_remove'); end if;
  return null;
end;
$$;
drop trigger if exists room_moderators_p9_log on public.room_moderators;
create trigger room_moderators_p9_log after insert or delete on public.room_moderators for each row execute function public._log_room_moderator();

create or replace function public._log_room_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then return null; end if;
  if new.status is distinct from old.status then
    perform public._mod_action(me, null, 'room', new.id, case new.status when 'locked' then 'room_lock' when 'closed' then 'room_close' else 'room_unlock' end);
  end if;
  if new.host_id is distinct from old.host_id and new.host_id is not null then
    perform public._mod_action(me, new.host_id, 'room', new.id, 'room_host_transfer', null, jsonb_build_object('from', old.host_id));
  end if;
  return null;
end;
$$;
drop trigger if exists virtual_rooms_p9_log on public.virtual_rooms;
create trigger virtual_rooms_p9_log after update of status, host_id on public.virtual_rooms for each row execute function public._log_room_update();

create or replace function public._log_community_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then return null; end if;
  if tg_op = 'DELETE' then
    if old.user_id <> me then
      perform public._mod_action(me, old.user_id, 'community', old.community_id, case when old.status = 'banned' then 'community_unban' else 'community_remove' end);
    end if;
    return null;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'banned' then perform public._mod_action(me, new.user_id, 'community', new.community_id, 'community_ban'); end if;
    return null;
  end if;
  if new.user_id = me then return null; end if;
  if new.status is distinct from old.status then
    perform public._mod_action(me, new.user_id, 'community', new.community_id, case when new.status = 'banned' then 'community_ban' else 'community_unban' end);
  end if;
  if new.role is distinct from old.role and new.status = 'active' then
    perform public._mod_action(me, new.user_id, 'community', new.community_id, 'community_role', null, jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  if new.muted_until is distinct from old.muted_until then
    perform public._mod_action(me, new.user_id, 'community', new.community_id, case when new.muted_until is null then 'community_unmute' else 'community_mute' end,
                               null, jsonb_build_object('until', new.muted_until));
  end if;
  return null;
end;
$$;
drop trigger if exists community_members_p9_log on public.community_members;
create trigger community_members_p9_log after insert or update or delete on public.community_members for each row execute function public._log_community_member();

create or replace function public._log_message_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); cid uuid;
begin
  if me is null or new.deleted_at is null or old.deleted_at is not null or new.sender_id = me then return null; end if;
  select ch.community_id into cid from public.community_channels ch where ch.conversation_id = new.conversation_id;
  perform public._mod_action(me, new.sender_id, case when cid is null then 'chat' else 'community' end, coalesce(cid, new.conversation_id),
                             'message_delete', null, jsonb_build_object('message_id', new.id, 'conversation_id', new.conversation_id));
  return null;
end;
$$;
drop trigger if exists messages_p9_log on public.messages;
create trigger messages_p9_log after update of deleted_at on public.messages for each row execute function public._log_message_removal();

-- ---------------------------------------------------------------------------
-- Message reports from chat (Phase 5) join the one report queue. Community staff keep reviewing them in their community;
-- either side's decision is copied to the other.
-- ---------------------------------------------------------------------------
create or replace function public._message_snapshot(mid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('message_id', m.id, 'conversation_id', m.conversation_id, 'sender_id', m.sender_id, 'type', m.type,
                            'content', left(m.content, 2000), 'created_at', m.created_at, 'edited_at', m.edited_at, 'deleted_at', m.deleted_at)
    from public.messages m where m.id = mid;
$$;

create or replace function public._mirror_chat_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid; sender uuid; reason text;
begin
  if tg_op = 'INSERT' then
    select m.sender_id into sender from public.messages m where m.id = new.message_id;
    reason := case when exists (select 1 from public.report_reasons r where r.id = new.reason) then new.reason else 'other' end;
    insert into public.user_reports (reporter_id, target_kind, target_id, target_user_id, context_id, reason_id, description, priority, source, source_ref)
    values (new.reporter_id, 'message', new.message_id, sender, new.conversation_id, reason, new.details,
            coalesce((select r.severity from public.report_reasons r where r.id = reason), 1), 'chat_report', new.id)
    on conflict do nothing
    returning id into rid;
    if rid is not null then
      insert into public.report_evidence (report_id, kind, ref_id, snapshot) values (rid, 'message', new.message_id, coalesce(public._message_snapshot(new.message_id), '{}'::jsonb));
    end if;
  elsif new.status is distinct from old.status and new.status in ('resolved', 'dismissed') then
    update public.user_reports
       set status = case when new.status = 'resolved' then 'action_taken' else 'dismissed' end, resolved_at = now(), updated_at = now()
     where source_ref = new.id and status in ('pending', 'under_review', 'escalated');
  end if;
  return null;
end;
$$;
drop trigger if exists chat_reports_p9_mirror on public.chat_reports;
create trigger chat_reports_p9_mirror after insert or update of status on public.chat_reports for each row execute function public._mirror_chat_report();

-- ---------------------------------------------------------------------------
-- Rooms: the two things Phase 4 lacked (explicit host transfer, timed ban) and the room's own moderation history.
-- ---------------------------------------------------------------------------
create or replace function public.transfer_room_host(rid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid for update;
  if not found or r.status = 'closed' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.host_id is distinct from me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target is null or target = me or not public.in_room(rid, target) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if public.is_restricted(target, 'room') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.virtual_rooms set host_id = target, updated_at = now() where id = rid;
  delete from public.room_moderators where room_id = rid and user_id = target;
  insert into public.room_moderators (room_id, user_id, granted_by) values (rid, me, target) on conflict do nothing;
end;
$$;

create or replace function public.ban_user_for(rid uuid, target uuid, minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_can_moderate(rid, me, target);
  if minutes is null or minutes not between 1 and 43200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.room_participants set left_at = now(), left_reason = 'banned' where room_id = rid and user_id = target and left_at is null;
  insert into public.room_bans (room_id, user_id, banned_by, reason, expires_at) values (rid, target, me, 'banned', now() + make_interval(mins => minutes))
  on conflict (room_id, user_id) do update set expires_at = excluded.expires_at, reason = 'banned', banned_by = me;
  delete from public.room_moderators where room_id = rid and user_id = target;
end;
$$;

create or replace function public.list_room_moderation(rid uuid, lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.is_room_staff(rid, me) then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', a.id, 'action', a.action, 'actor', public._person_json(a.actor_id), 'target', public._person_json(a.target_user_id),
                              'detail', a.detail, 'created_at', a.created_at) as x
      from public.moderation_actions a where a.scope = 'room' and a.scope_id = rid order by a.id desc limit least(greatest(coalesce(lim, 50), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.list_community_moderation(cid uuid, lim integer default 50, before_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  perform public._assert_cm(cid, me, 'view_reports');
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', a.id, 'action', a.action, 'actor', public._person_json(a.actor_id), 'target', public._person_json(a.target_user_id),
                              'detail', a.detail, 'created_at', a.created_at) as x
      from public.moderation_actions a
     where a.scope = 'community' and a.scope_id = cid and (before_id is null or a.id < before_id)
     order by a.id desc limit least(greatest(coalesce(lim, 50), 1), 100)) s), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reporting (every signed-in user)
-- ---------------------------------------------------------------------------
create or replace function public.report_reasons_for(kind text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'severity', r.severity) order by r.sort, r.id), '[]'::jsonb)
    from public.report_reasons r where r.active and kind = any (r.target_kinds);
$$;

create or replace function public.submit_report(target_kind text, target_id uuid, reason_id text, description text default null,
                                                context_id uuid default null, evidence_ids uuid[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me       uuid := (select auth.uid());
  k        text := submit_report.target_kind;
  tid      uuid := submit_report.target_id;
  ctx      uuid := submit_report.context_id;
  reason   public.report_reasons;
  tuser    uuid;
  existing uuid;
  rid      uuid;
  snap     jsonb;
  ekind    text;
  m        public.messages;
  e        uuid;
  recent   integer;
  against  integer;
  prio     integer;
  descr    text := nullif(btrim(coalesce(description, '')), '');
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('report');
  if k is null or tid is null or reason_id is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into reason from public.report_reasons r where r.id = submit_report.reason_id and r.active;
  if not found or not (k = any (reason.target_kinds)) then raise exception 'invalid_reason' using errcode = 'P0001'; end if;
  if descr is not null and char_length(descr) > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if evidence_ids is not null and cardinality(evidence_ids) > 5 then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  -- The target must exist and the reporter must be able to see it. The target's owner/author is found here, never sent by the client.
  if k in ('user', 'profile', 'economy') then
    if tid = me or not exists (select 1 from public.profiles p where p.id = tid) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := tid; ekind := 'profile';
    snap := (select jsonb_build_object('username', p.username, 'display_name', p.display_name, 'bio', p.bio, 'avatar_url', p.avatar_url)
               from public.profiles p where p.id = tid);
  elsif k = 'message' then
    select * into m from public.messages x where x.id = tid;
    if not found or m.type = 'system' or m.sender_id = me or not public._can_read(m.conversation_id, me) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := m.sender_id; ctx := m.conversation_id; ekind := 'message'; snap := public._message_snapshot(tid);
  elsif k = 'conversation' then
    if not public._can_read(tid, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
    ctx := tid; ekind := 'conversation';
    snap := (select jsonb_build_object('type', c.type, 'title', c.title, 'created_by', c.created_by) from public.conversations c where c.id = tid);
  elsif k = 'community' then
    if not exists (select 1 from public.communities c where c.id = tid) or not public.can_view_community(tid) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := (select c.owner_id from public.communities c where c.id = tid); ekind := 'community';
    snap := (select jsonb_build_object('name', c.name, 'description', c.description, 'rules', left(c.rules, 500)) from public.communities c where c.id = tid);
  elsif k = 'community_member' then
    if ctx is null or tid = me
       or not exists (select 1 from public.community_members cm where cm.community_id = ctx and cm.user_id = tid)
       or not exists (select 1 from public.community_members cm where cm.community_id = ctx and cm.user_id = me and cm.status = 'active') then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := tid; ekind := 'profile';
  elsif k = 'room' then
    if not exists (select 1 from public.virtual_rooms r where r.id = tid)
       or not (public.can_see_room(tid) or exists (select 1 from public.room_participants p where p.room_id = tid and p.user_id = me)) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := (select r.host_id from public.virtual_rooms r where r.id = tid); ekind := 'room'; ctx := tid;
    snap := (select jsonb_build_object('name', r.name, 'venue_id', r.venue_id, 'host_id', r.host_id, 'status', r.status) from public.virtual_rooms r where r.id = tid);
  elsif k = 'room_participant' then
    if ctx is null or tid = me
       or not exists (select 1 from public.room_participants p where p.room_id = ctx and p.user_id = tid)
       or not exists (select 1 from public.room_participants p where p.room_id = ctx and p.user_id = me) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := tid; ekind := 'room';
    snap := (select jsonb_build_object('name', r.name, 'venue_id', r.venue_id) from public.virtual_rooms r where r.id = ctx);
  elsif k = 'event' then
    if not exists (select 1 from public.world_events ev where ev.id = tid) or not public.can_see_event(tid) then raise exception 'not_found' using errcode = 'P0001'; end if;
    tuser := (select ev.owner_id from public.world_events ev where ev.id = tid); ekind := 'event';
    snap := (select jsonb_build_object('title', ev.title, 'description', ev.description, 'starts_at', ev.starts_at) from public.world_events ev where ev.id = tid);
  elsif k = 'game_room' then
    if not exists (select 1 from public.game_rooms g where g.id = tid and (g.visibility = 'public' or g.host_id = me
                     or exists (select 1 from public.game_room_participants gp where gp.room_id = g.id and gp.user_id = me))) then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    tuser := (select g.host_id from public.game_rooms g where g.id = tid); ekind := 'game_room';
    snap := (select jsonb_build_object('name', g.name, 'game_id', g.game_id, 'status', g.status) from public.game_rooms g where g.id = tid);
  else
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if tuser = me and k not in ('room', 'community', 'event', 'game_room', 'conversation') then raise exception 'not_found' using errcode = 'P0001'; end if;

  -- Duplicate: the open report is returned, nothing new is written and the limiter is not charged.
  select r.id into existing from public.user_reports r
   where r.reporter_id = me and r.target_kind = k and r.target_id = tid and r.status in ('pending', 'under_review', 'escalated');
  if existing is not null then return jsonb_build_object('id', existing, 'duplicate', true); end if;

  perform public._check_rate('report');

  select count(*) into against from (select distinct r.reporter_id from public.user_reports r
     where r.target_user_id = tuser and tuser is not null and r.created_at > now() - interval '1 day') s;
  prio := least(4, reason.severity + case when against >= 2 then 1 else 0 end);

  insert into public.user_reports (reporter_id, target_kind, target_id, target_user_id, context_id, reason_id, description, priority)
  values (me, k, tid, tuser, ctx, reason.id, descr, prio)
  on conflict do nothing
  returning id into rid;
  if rid is null then   -- lost a race with the same report: answer with it
    select r.id into existing from public.user_reports r
     where r.reporter_id = me and r.target_kind = k and r.target_id = tid and r.status in ('pending', 'under_review', 'escalated');
    return jsonb_build_object('id', existing, 'duplicate', true);
  end if;
  if snap is not null then insert into public.report_evidence (report_id, kind, ref_id, snapshot) values (rid, ekind, tid, snap); end if;

  -- Extra messages as evidence: only messages the reporter can read, in the same conversation as the report.
  if evidence_ids is not null then
    foreach e in array evidence_ids loop
      select * into m from public.messages x where x.id = e;
      if found and m.type <> 'system' and public._can_read(m.conversation_id, me) and (ctx is null or m.conversation_id = ctx) and e <> tid then
        insert into public.report_evidence (report_id, kind, ref_id, snapshot) values (rid, 'message', e, public._message_snapshot(e));
      end if;
    end loop;
  end if;

  -- Abuse signals (logged, never blocking a report by themselves).
  select count(*) into recent from public.user_reports r where r.reporter_id = me and r.created_at > now() - interval '1 hour';
  if recent >= coalesce(public._limit('sec_reports_by_user'), 10) then
    perform public._security_event('report_abuse', 'medium', me, 'user', me::text, jsonb_build_object('reports_last_hour', recent),
      'report_abuse:' || me::text || ':' || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'));
  end if;
  if tuser is not null and against + 1 >= coalesce(public._limit('sec_reports_against'), 5) then
    perform public._security_event('mass_reporting', 'high', tuser, k, tid::text, jsonb_build_object('distinct_reporters_24h', against + 1),
      'mass_reporting:' || tuser::text || ':' || to_char(now(), 'YYYYMMDD'));
  end if;
  return jsonb_build_object('id', rid, 'duplicate', false);
end;
$$;

create or replace function public.my_reports(lim integer default 30, before_created timestamptz default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', r.id, 'target_kind', r.target_kind, 'reason_id', r.reason_id, 'status', r.status,
                              'created_at', r.created_at, 'updated_at', r.updated_at,
                              'target', case when r.target_user_id is not null then public._person_json(r.target_user_id) end) as x
      from public.user_reports r
     where r.reporter_id = (select auth.uid()) and (before_created is null or r.created_at < before_created)
     order by r.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s;
$$;

-- ---------------------------------------------------------------------------
-- Personal mute
-- ---------------------------------------------------------------------------
create or replace function public.mute_person(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if target is null or target = me or not exists (select 1 from public.profiles p where p.id = target) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('mute_person');
  insert into public.user_mutes (muter_id, muted_id) values (me, target) on conflict do nothing;
end;
$$;

create or replace function public.unmute_person(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  delete from public.user_mutes where muter_id = (select auth.uid()) and muted_id = target;
end;
$$;

create or replace function public.list_muted_people() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._person_json(u.muted_id) || jsonb_build_object('muted_at', u.created_at) order by u.created_at desc), '[]'::jsonb)
    from public.user_mutes u where u.muter_id = (select auth.uid());
$$;

create or replace function public.is_muted_by_me(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_mutes u where u.muter_id = (select auth.uid()) and u.muted_id = target);
$$;

-- ---------------------------------------------------------------------------
-- The caller's own account state, history and appeals (works while suspended: that is how an appeal is made)
-- ---------------------------------------------------------------------------
create or replace function public._restriction_json(r public.user_restrictions, with_staff boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'kind', r.kind, 'starts_at', r.starts_at, 'ends_at', r.ends_at, 'reason', r.reason, 'created_at', r.created_at,
                            'revoked_at', r.revoked_at, 'revoke_reason', r.revoke_reason,
                            'active', r.revoked_at is null and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now()),
                            'appeal', (select jsonb_build_object('id', a.id, 'status', a.status, 'created_at', a.created_at, 'decision', a.decision, 'reviewed_at', a.reviewed_at)
                                         from public.moderation_appeals a where a.restriction_id = r.id order by a.created_at desc limit 1))
         || case when with_staff then jsonb_build_object('created_by', public._person_json(r.created_by), 'revoked_by', public._person_json(r.revoked_by), 'report_id', r.report_id)
                 else '{}'::jsonb end;
$$;

create or replace function public.my_account_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'staff_role', public._staff_role(me),
    'suspended', public._user_status(me) = 'suspended',
    'restrictions', coalesce((select jsonb_agg(public._restriction_json(r, false) order by r.created_at desc) from public.user_restrictions r
                               where r.user_id = me and r.revoked_at is null and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())), '[]'::jsonb));
end;
$$;

create or replace function public.my_moderation_history(lim integer default 50) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]'::jsonb) from (
    select public._restriction_json(r, false) as x from public.user_restrictions r
     where r.user_id = (select auth.uid()) order by r.created_at desc limit least(greatest(coalesce(lim, 50), 1), 100)) s;
$$;

create or replace function public.submit_appeal(restriction_id uuid, body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.user_restrictions; aid uuid; b text := btrim(coalesce(body, ''));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into r from public.user_restrictions x where x.id = submit_appeal.restriction_id and x.user_id = me;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.revoked_at is not null or (r.ends_at is not null and r.ends_at <= now()) then raise exception 'not_active' using errcode = 'P0001'; end if;
  if char_length(b) not between 10 and 2000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if exists (select 1 from public.moderation_appeals a where a.restriction_id = r.id and a.status = 'pending') then
    raise exception 'appeal_pending' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.moderation_appeals a where a.restriction_id = r.id and a.status = 'rejected')
     and (select count(*) from public.moderation_appeals a where a.restriction_id = r.id) >= 2 then
    raise exception 'appeal_limit' using errcode = 'P0001';
  end if;
  perform public._check_rate('appeal');
  insert into public.moderation_appeals (user_id, restriction_id, body) values (me, r.id, b) returning id into aid;
  return jsonb_build_object('id', aid, 'status', 'pending');
end;
$$;

create or replace function public.my_staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select public._staff_role((select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- Security scan: detectors over what the database already records. Throttled; run from the admin dashboard or by hand / pg_cron.
-- ---------------------------------------------------------------------------
create or replace function public._security_scan(force boolean default false) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  before_count bigint := (select count(*) from public.security_events);
  last timestamptz;
  hourkey text := to_char(date_trunc('hour', now()), 'YYYYMMDDHH24');
  daykey text := to_char(now(), 'YYYYMMDD');
  lim integer;
begin
  select s.last_run into last from public.security_scan_state s where s.id = 1 for update;
  if not force and last is not null and last > now() - interval '5 minutes' then return 0; end if;
  update public.security_scan_state set last_run = now() where id = 1;

  -- many reports from one user
  lim := coalesce(public._limit('sec_reports_by_user'), 10);
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'report_abuse', 'medium', r.reporter_id, 'user', r.reporter_id::text, jsonb_build_object('reports_last_hour', count(*)),
         'report_abuse:' || r.reporter_id::text || ':' || hourkey
    from public.user_reports r where r.created_at > now() - interval '1 hour' and r.reporter_id is not null
   group by r.reporter_id having count(*) >= lim
  on conflict (dedupe_key) do nothing;

  -- many different people reporting one person
  lim := coalesce(public._limit('sec_reports_against'), 5);
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'mass_reporting', 'high', r.target_user_id, 'user', r.target_user_id::text, jsonb_build_object('distinct_reporters_24h', count(distinct r.reporter_id)),
         'mass_reporting:' || r.target_user_id::text || ':' || daykey
    from public.user_reports r where r.created_at > now() - interval '1 day' and r.target_user_id is not null
   group by r.target_user_id having count(distinct r.reporter_id) >= lim
  on conflict (dedupe_key) do nothing;

  -- the economy engine's own flags (Phase 8)
  if to_regclass('public.economy_flags') is not null then
    insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
    select 'suspicious_reward', case when f.kind = 'big_reward' then 'medium' else 'low' end, f.user_id, 'economy_flag', f.id::text,
           jsonb_build_object('flag', f.kind, 'game_id', f.game_id, 'day', f.day), 'economy_flag:' || f.id::text
      from public.economy_flags f where f.created_at > now() - interval '2 days'
    on conflict (dedupe_key) do nothing;
  end if;

  -- gift bursts (Phase 8 gifts)
  if to_regclass('public.user_gifts') is not null then
    lim := coalesce(public._limit('sec_gift_burst'), 20);
    insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
    select 'suspicious_wallet', 'medium', g.sender_id, 'user', g.sender_id::text,
           jsonb_build_object('gifts_10_min', count(*), 'coins', sum(g.price), 'recipients', count(distinct g.recipient_id)),
           'gift_burst:' || g.sender_id::text || ':' || hourkey
      from public.user_gifts g where g.created_at > now() - interval '10 minutes'
     group by g.sender_id having count(*) >= lim
    on conflict (dedupe_key) do nothing;
  end if;

  -- message floods (counts only, never content)
  lim := coalesce(public._limit('sec_message_burst'), 300);
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'spam_suspected', 'medium', m.sender_id, 'user', m.sender_id::text, jsonb_build_object('messages_10_min', count(*), 'conversations', count(distinct m.conversation_id)),
         'spam:' || m.sender_id::text || ':' || hourkey
    from public.messages m where m.created_at > now() - interval '10 minutes' and m.sender_id is not null and m.type <> 'system'
   group by m.sender_id having count(*) >= lim
  on conflict (dedupe_key) do nothing;

  -- many active sessions (Supabase Auth table; skipped where it does not exist or cannot be read)
  begin
    if to_regclass('auth.sessions') is not null then
      lim := coalesce(public._limit('sec_sessions'), 10);
      execute format($q$
        insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
        select 'suspicious_session', 'medium', s.user_id, 'user', s.user_id::text, jsonb_build_object('active_sessions', count(*)),
               'sessions:' || s.user_id::text || ':' || %L
          from auth.sessions s where s.not_after is null or s.not_after > now()
         group by s.user_id having count(*) >= %s
        on conflict (dedupe_key) do nothing$q$, daykey, lim);
    end if;
  exception when others then null;   -- no privilege on auth.sessions: the other detectors still count
  end;

  return (select count(*) from public.security_events) - before_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff functions. Every one: staff gate (role from the table, never from the client) -> validation -> change -> audit row.
-- A refused call is logged as a security event and answered {"error": "forbidden"}.
-- ---------------------------------------------------------------------------
create or replace function public.admin_dashboard() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_dashboard', 'moderator'); end if;
  perform public._security_scan(false);
  return jsonb_build_object(
    'role', role,
    'users_total', (select count(*) from public.profiles),
    'users_active_24h', (select count(*) from public.user_presence p where p.last_seen_at > now() - interval '1 day'),
    'users_new_7d', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
    'users_suspended', (select count(distinct r.user_id) from public.user_restrictions r where r.kind = 'suspended' and r.revoked_at is null
                          and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())),
    'users_restricted', (select count(distinct r.user_id) from public.user_restrictions r where r.kind <> 'suspended' and r.revoked_at is null
                          and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())),
    'reports_pending', (select count(*) from public.user_reports r where r.status = 'pending'),
    'reports_in_review', (select count(*) from public.user_reports r where r.status = 'under_review'),
    'reports_escalated', (select count(*) from public.user_reports r where r.status = 'escalated'),
    'appeals_pending', (select count(*) from public.moderation_appeals a where a.status = 'pending'),
    'communities_active', (select count(*) from public.communities c where c.closed_at is null),
    'rooms_active', (select count(*) from public.virtual_rooms r where r.status <> 'closed'
                       and exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null)),
    'events_active', (select count(*) from public.world_events e where e.status = 'live'),
    'security_open', (select count(*) from public.security_events s where s.status in ('open', 'investigating')),
    'security_high', (select count(*) from public.security_events s where s.status in ('open', 'investigating') and s.severity in ('high', 'critical')),
    'actions_24h', (select count(*) from public.moderation_actions a where a.created_at > now() - interval '1 day'),
    'generated_at', now());
end;
$$;

create or replace function public._user_status(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.user_restrictions r where r.user_id = uid and r.kind = 'suspended' and r.revoked_at is null
                             and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())) then 'suspended'
              when exists (select 1 from public.user_restrictions r where r.user_id = uid and r.revoked_at is null
                             and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())) then 'restricted'
              else 'active' end;
$$;

create or replace function public.admin_search_users(q text default null, status_filter text default null, lim integer default 30,
                                                     before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator'); term text := lower(btrim(coalesce(q, '')));
begin
  if role is null then return public._deny('admin_search_users', 'moderator'); end if;
  if char_length(term) > 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select public._person_json(p.id) || jsonb_build_object('created_at', p.created_at, 'status', public._user_status(p.id),
             'staff_role', public._staff_role(p.id),
             'open_reports', (select count(*) from public.user_reports r where r.target_user_id = p.id and r.status in ('pending', 'under_review', 'escalated'))) as x
      from public.profiles p
     where (term = '' or strpos(lower(p.username), term) > 0 or strpos(lower(coalesce(p.display_name, '')), term) > 0 or p.id::text = term)
       and (before_created is null or p.created_at < before_created)
       and (status_filter is null or public._user_status(p.id) = status_filter)
     order by p.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_user_detail(uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_user_detail', 'moderator'); end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._audit(me, 'user_view', 'user', uid::text);
  return jsonb_build_object(
    'person', public._person_json(uid),
    'bio', (select p.bio from public.profiles p where p.id = uid),
    'created_at', (select p.created_at from public.profiles p where p.id = uid),
    'last_seen_at', (select pr.last_seen_at from public.user_presence pr where pr.user_id = uid),
    'status', public._user_status(uid),
    'staff_role', public._staff_role(uid),
    'restrictions', coalesce((select jsonb_agg(public._restriction_json(r, true) order by r.created_at desc) from public.user_restrictions r where r.user_id = uid), '[]'::jsonb),
    'reports_against', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
        select jsonb_build_object('id', r.id, 'target_kind', r.target_kind, 'reason_id', r.reason_id, 'status', r.status, 'priority', r.priority, 'created_at', r.created_at) x
          from public.user_reports r where r.target_user_id = uid order by r.created_at desc limit 50) s), '[]'::jsonb),
    'reports_by', (select count(*) from public.user_reports r where r.reporter_id = uid),
    'actions', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', a.id, 'scope', a.scope, 'scope_id', a.scope_id, 'action', a.action, 'reason', a.reason, 'actor', public._person_json(a.actor_id), 'created_at', a.created_at) x
          from public.moderation_actions a where a.target_user_id = uid order by a.id desc limit 50) s), '[]'::jsonb),
    'security_events', (select count(*) from public.security_events s where s.user_id = uid),
    'wallet', case when to_regclass('public.wallets') is not null then
        (select to_jsonb(w) - 'user_id' from public.wallets w where w.user_id = uid) end);
end;
$$;

create or replace function public.admin_restrict_user(uid uuid, kind text, minutes integer default null, reason text default null, report_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  role text := public._staff_gate('moderator');
  rid uuid;
  ends timestamptz;
  why text := btrim(coalesce(reason, ''));
  auth_ban boolean := false;
  sessions_revoked boolean := false;
  maxmin integer := coalesce(public._limit('mod_max_minutes'), 10080);
  k text := admin_restrict_user.kind;
begin
  if role is null then return public._deny('admin_restrict_user', 'moderator'); end if;
  if k not in ('suspended', 'chat', 'social', 'community', 'room', 'events', 'games', 'economy', 'report') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if minutes is not null and minutes not between 5 and 5256000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if uid = me then return public._deny('admin_restrict_user:self', 'other_user'); end if;
  -- Staff can only act on someone of a strictly lower platform rank.
  if public._staff_rank(public._staff_role(uid)) >= public._staff_rank(role) then return public._deny('admin_restrict_user:rank', 'higher_rank'); end if;
  -- Moderators: time-limited only, and never the economy (admins only).
  if role <> 'admin' and (minutes is null or minutes > maxmin or k = 'economy') then return public._deny('admin_restrict_user:limit', 'admin'); end if;
  if report_id is not null and not exists (select 1 from public.user_reports r where r.id = report_id) then raise exception 'not_found' using errcode = 'P0001'; end if;

  ends := case when minutes is null then null else now() + make_interval(mins => minutes) end;
  insert into public.user_restrictions (user_id, kind, ends_at, reason, report_id, created_by) values (uid, k, ends, why, report_id, me) returning id into rid;

  if k = 'suspended' then
    -- out of every live room and the match queue now; data is never deleted
    update public.room_participants set left_at = now(), left_reason = 'kicked' where user_id = uid and left_at is null;
    if to_regclass('public.game_matchmaking_queue') is not null then delete from public.game_matchmaking_queue where user_id = uid; end if;
    -- Supabase Auth: block new sign-ins and refreshes, end sessions. Guarded: where the database role may not change auth tables the
    -- triggers above still refuse every write until the current access token expires (about an hour).
    begin
      execute 'update auth.users set banned_until = $1 where id = $2' using coalesce(ends, 'infinity'::timestamptz), uid;
      auth_ban := true;
    exception when others then auth_ban := false;
    end;
    begin
      execute 'delete from auth.sessions where user_id = $1' using uid;
      sessions_revoked := true;
    exception when others then sessions_revoked := false;
    end;
  end if;

  perform public._mod_action(me, uid, 'platform', null, 'restrict_' || k, why, jsonb_build_object('ends_at', ends, 'restriction_id', rid, 'auth_ban', auth_ban, 'sessions_revoked', sessions_revoked), report_id);
  perform public._audit(me, 'user_restrict', 'user', uid::text, jsonb_build_object('kind', k, 'ends_at', ends, 'restriction_id', rid, 'report_id', report_id));
  perform public._notify(uid, 'account_restricted', jsonb_build_object('kind', k, 'until', coalesce(to_char(ends at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '')), 'restrict:' || rid::text);
  return jsonb_build_object('id', rid, 'ends_at', ends, 'auth_ban', auth_ban, 'sessions_revoked', sessions_revoked);
end;
$$;

create or replace function public._lift_restriction(rid uuid, actor uuid, why text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.user_restrictions;
begin
  update public.user_restrictions set revoked_at = now(), revoked_by = actor, revoke_reason = left(why, 500)
   where id = rid and revoked_at is null returning * into r;
  if not found then return false; end if;
  if r.kind = 'suspended' and not public.is_restricted(r.user_id, 'suspended') then
    begin
      execute 'update auth.users set banned_until = null where id = $1' using r.user_id;
    exception when others then null;
    end;
  end if;
  perform public._mod_action(actor, r.user_id, 'platform', null, 'lift_' || r.kind, why, jsonb_build_object('restriction_id', r.id));
  perform public._notify(r.user_id, 'restriction_lifted', jsonb_build_object('kind', r.kind), 'lift:' || r.id::text);
  return true;
end;
$$;

create or replace function public.admin_revoke_restriction(restriction_id uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); r public.user_restrictions; why text := btrim(coalesce(reason, ''));
begin
  if role is null then return public._deny('admin_revoke_restriction', 'moderator'); end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into r from public.user_restrictions x where x.id = restriction_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.user_id = me then return public._deny('admin_revoke_restriction:self', 'other_user'); end if;
  -- A moderator cannot lift what an admin set.
  if role <> 'admin' and public._staff_role(r.created_by) = 'admin' then return public._deny('admin_revoke_restriction:rank', 'admin'); end if;
  if not public._lift_restriction(r.id, me, why) then raise exception 'not_active' using errcode = 'P0001'; end if;
  perform public._audit(me, 'user_restriction_revoke', 'user', r.user_id::text, jsonb_build_object('restriction_id', r.id, 'kind', r.kind));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public._report_row_json(r public.user_reports) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'target_kind', r.target_kind, 'target_id', r.target_id, 'context_id', r.context_id, 'reason_id', r.reason_id,
                            'status', r.status, 'priority', r.priority, 'source', r.source, 'created_at', r.created_at, 'updated_at', r.updated_at,
                            'resolved_at', r.resolved_at, 'description', r.description, 'resolution', r.resolution,
                            'reporter', public._person_json(r.reporter_id), 'target_user', public._person_json(r.target_user_id),
                            'assigned_to', public._person_json(r.assigned_to),
                            'reports_on_target', (select count(*) from public.user_reports x where x.target_kind = r.target_kind and x.target_id = r.target_id));
$$;

create or replace function public.admin_list_reports(status_filter text default 'open', kind_filter text default null, assigned text default 'any',
                                                     lim integer default 30, before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_reports', 'moderator'); end if;
  return coalesce((select jsonb_agg(x order by o) from (
    select public._report_row_json(r) as x, row_number() over (order by r.created_at desc) as o
      from public.user_reports r
     where (case coalesce(status_filter, 'open')
              when 'open' then r.status in ('pending', 'under_review', 'escalated')
              when 'all' then true
              else r.status = status_filter end)
       and (kind_filter is null or r.target_kind = kind_filter)
       and (case coalesce(assigned, 'any') when 'me' then r.assigned_to = me when 'none' then r.assigned_to is null else true end)
       and (before_created is null or r.created_at < before_created)
     order by r.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_report_detail(report_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); r public.user_reports;
begin
  if role is null then return public._deny('admin_report_detail', 'moderator'); end if;
  select * into r from public.user_reports x where x.id = report_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._audit(me, 'report_view', 'report', r.id::text);
  return public._report_row_json(r) || jsonb_build_object(
    'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'ref_id', e.ref_id, 'snapshot', e.snapshot, 'created_at', e.created_at) order by e.created_at)
                            from public.report_evidence e where e.report_id = r.id), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'author', public._person_json(n.author_id), 'body', n.body, 'created_at', n.created_at) order by n.created_at)
                         from public.report_notes n where n.report_id = r.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'actor', public._person_json(l.actor_id), 'detail', l.detail, 'created_at', l.created_at) order by l.id)
                           from public.admin_audit_log l where l.resource_kind = 'report' and l.resource_id = r.id::text and l.action <> 'report_view'), '[]'::jsonb),
    'target_status', case when r.target_user_id is not null then public._user_status(r.target_user_id) end);
end;
$$;

create or replace function public.admin_assign_report(report_id uuid, assignee uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); who uuid := coalesce(assignee, me); r public.user_reports;
begin
  if role is null then return public._deny('admin_assign_report', 'moderator'); end if;
  if who <> me and role <> 'admin' then return public._deny('admin_assign_report:other', 'admin'); end if;
  if public._staff_role(who) is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into r from public.user_reports x where x.id = report_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.status in ('action_taken', 'dismissed', 'closed') then raise exception 'not_active' using errcode = 'P0001'; end if;
  update public.user_reports set assigned_to = who, status = case when status = 'pending' then 'under_review' else status end, updated_at = now() where id = r.id;
  perform public._audit(me, 'report_assign', 'report', r.id::text, jsonb_build_object('assignee', who));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_add_report_note(report_id uuid, body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); nid uuid; b text := btrim(coalesce(body, ''));
begin
  if role is null then return public._deny('admin_add_report_note', 'moderator'); end if;
  if char_length(b) not between 1 and 2000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.user_reports r where r.id = report_id) then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.report_notes (report_id, author_id, body) values (report_id, me, b) returning id into nid;
  update public.user_reports set updated_at = now() where id = report_id;
  perform public._audit(me, 'report_note', 'report', report_id::text, jsonb_build_object('note_id', nid));
  return jsonb_build_object('id', nid);
end;
$$;

-- Allowed status moves. Moderators may not settle an escalated report; only admins reopen a finished one.
create or replace function public._report_transition_ok(old_status text, new_status text, role text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when old_status = new_status then false
    when old_status in ('pending', 'under_review') then new_status in ('under_review', 'escalated', 'action_taken', 'dismissed')
    when old_status = 'escalated' then role = 'admin' and new_status in ('under_review', 'action_taken', 'dismissed')
    when old_status in ('action_taken', 'dismissed') then new_status = 'closed' or (role = 'admin' and new_status = 'under_review')
    when old_status = 'closed' then role = 'admin' and new_status = 'under_review'
    else false end;
$$;

create or replace function public.admin_set_report_status(report_id uuid, new_status text, resolution text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); r public.user_reports; res text := nullif(btrim(coalesce(resolution, '')), '');
begin
  if role is null then return public._deny('admin_set_report_status', 'moderator'); end if;
  if new_status not in ('under_review', 'escalated', 'action_taken', 'dismissed', 'closed') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if res is not null and char_length(res) > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into r from public.user_reports x where x.id = report_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if r.reporter_id = me then return public._deny('admin_set_report_status:own', 'other_user'); end if;
  if not public._report_transition_ok(r.status, new_status, role) then
    if r.status = 'escalated' or new_status = 'under_review' then return public._deny('admin_set_report_status:' || r.status, 'admin'); end if;
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if new_status in ('action_taken', 'dismissed') and res is null then raise exception 'resolution_required' using errcode = 'P0001'; end if;
  update public.user_reports
     set status = new_status, resolution = coalesce(res, user_reports.resolution), updated_at = now(),
         assigned_to = coalesce(assigned_to, me),
         resolved_at = case when new_status in ('action_taken', 'dismissed', 'closed') then coalesce(resolved_at, now()) else null end
   where id = r.id;
  -- Keep the Phase 5 chat report in step.
  if r.source = 'chat_report' and new_status in ('action_taken', 'dismissed') then
    update public.chat_reports set status = case when new_status = 'action_taken' then 'resolved' else 'dismissed' end, resolved_by = me, resolved_at = now()
     where id = r.source_ref and status = 'open';
  end if;
  perform public._audit(me, 'report_status', 'report', r.id::text, jsonb_build_object('from', r.status, 'to', new_status));
  if new_status in ('action_taken', 'dismissed') and r.reporter_id is not null then
    perform public._notify(r.reporter_id, 'report_update', jsonb_build_object('status', new_status), 'report:' || r.id::text || ':' || new_status);
  end if;
  return jsonb_build_object('ok', true, 'status', new_status);
end;
$$;

create or replace function public.admin_list_appeals(status_filter text default 'pending', lim integer default 30, before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_appeals', 'moderator'); end if;
  return coalesce((select jsonb_agg(x order by x ->> 'created_at') from (
    select jsonb_build_object('id', a.id, 'status', a.status, 'body', a.body, 'created_at', a.created_at, 'decision', a.decision, 'reviewed_at', a.reviewed_at,
                              'user', public._person_json(a.user_id), 'reviewed_by', public._person_json(a.reviewed_by),
                              'restriction', public._restriction_json(r, true)) as x
      from public.moderation_appeals a join public.user_restrictions r on r.id = a.restriction_id
     where (status_filter is null or status_filter = 'all' or a.status = status_filter) and (before_created is null or a.created_at < before_created)
     order by a.created_at limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_review_appeal(appeal_id uuid, approve boolean, decision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); a public.moderation_appeals; r public.user_restrictions;
        d text := btrim(coalesce(decision, ''));
begin
  if role is null then return public._deny('admin_review_appeal', 'moderator'); end if;
  if approve is null or char_length(d) not between 3 and 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into a from public.moderation_appeals x where x.id = appeal_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if a.status <> 'pending' then raise exception 'not_active' using errcode = 'P0001'; end if;
  select * into r from public.user_restrictions x where x.id = a.restriction_id;
  -- Nobody reviews an appeal against their own decision or their own account; moderators do not overturn an admin.
  if a.user_id = me or r.created_by = me then return public._deny('admin_review_appeal:own', 'other_reviewer'); end if;
  if role <> 'admin' and public._staff_role(r.created_by) = 'admin' then return public._deny('admin_review_appeal:rank', 'admin'); end if;
  update public.moderation_appeals set status = case when approve then 'approved' else 'rejected' end, reviewed_by = me, reviewed_at = now(), decision = d where id = a.id;
  if approve then perform public._lift_restriction(r.id, me, 'appeal: ' || d); end if;
  perform public._audit(me, 'appeal_review', 'appeal', a.id::text, jsonb_build_object('approved', approve, 'restriction_id', r.id));
  perform public._notify(a.user_id, 'appeal_decided', jsonb_build_object('decision', case when approve then 'approved' else 'rejected' end), 'appeal:' || a.id::text);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_list_security_events(status_filter text default 'open', severity_filter text default null, lim integer default 30,
                                                             before_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_security_events', 'moderator'); end if;
  perform public._security_scan(false);
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', s.id, 'kind', s.kind, 'severity', s.severity, 'user', public._person_json(s.user_id), 'resource_kind', s.resource_kind,
                              'resource_id', s.resource_id, 'detail', s.detail, 'status', s.status, 'resolution', s.resolution,
                              'resolved_by', public._person_json(s.resolved_by), 'resolved_at', s.resolved_at, 'created_at', s.created_at) as x
      from public.security_events s
     where (case coalesce(status_filter, 'open') when 'open' then s.status in ('open', 'investigating') when 'all' then true else s.status = status_filter end)
       and (severity_filter is null or s.severity = severity_filter) and (before_id is null or s.id < before_id)
     order by s.id desc limit least(greatest(coalesce(lim, 30), 1), 100)) q), '[]'::jsonb);
end;
$$;

create or replace function public.admin_update_security_event(event_id bigint, new_status text, resolution text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); res text := nullif(btrim(coalesce(resolution, '')), '');
begin
  if role is null then return public._deny('admin_update_security_event', 'moderator'); end if;
  if new_status not in ('investigating', 'resolved', 'dismissed') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if new_status in ('resolved', 'dismissed') and res is null then raise exception 'resolution_required' using errcode = 'P0001'; end if;
  if res is not null and char_length(res) > 1000 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.security_events set status = new_status, resolution = coalesce(res, security_events.resolution),
         resolved_by = case when new_status in ('resolved', 'dismissed') then me end,
         resolved_at = case when new_status in ('resolved', 'dismissed') then now() end
   where id = event_id and status in ('open', 'investigating');
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._audit(me, 'security_event_update', 'security_event', event_id::text, jsonb_build_object('status', new_status));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_list_audit(action_filter text default null, actor uuid default null, lim integer default 50, before_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('admin');
begin
  if role is null then return public._deny('admin_list_audit', 'admin'); end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', l.id, 'action', l.action, 'actor', public._person_json(l.actor_id), 'resource_kind', l.resource_kind,
                              'resource_id', l.resource_id, 'detail', l.detail, 'created_at', l.created_at) as x
      from public.admin_audit_log l
     where (action_filter is null or left(l.action, char_length(action_filter)) = action_filter) and (actor is null or l.actor_id = actor)
       and (before_id is null or l.id < before_id)
     order by l.id desc limit least(greatest(coalesce(lim, 50), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_list_moderation_actions(target uuid default null, scope_filter text default null, lim integer default 50,
                                                                before_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_moderation_actions', 'moderator'); end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', a.id, 'scope', a.scope, 'scope_id', a.scope_id, 'action', a.action, 'reason', a.reason, 'detail', a.detail,
                              'actor', public._person_json(a.actor_id), 'target', public._person_json(a.target_user_id), 'created_at', a.created_at) as x
      from public.moderation_actions a
     where (target is null or a.target_user_id = target) and (scope_filter is null or a.scope = scope_filter) and (before_id is null or a.id < before_id)
     order by a.id desc limit least(greatest(coalesce(lim, 50), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_list_rooms(lim integer default 30, before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_rooms', 'moderator'); end if;
  return coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select jsonb_build_object('id', r.id, 'name', r.name, 'venue_id', r.venue_id, 'status', r.status, 'access', r.access, 'max_capacity', r.max_capacity,
                              'created_at', r.created_at, 'host', public._person_json(r.host_id),
                              'participants', (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null),
                              'moderators', (select count(*) from public.room_moderators m where m.room_id = r.id),
                              'bans', (select count(*) from public.room_bans b where b.room_id = r.id and (b.expires_at is null or b.expires_at > now())),
                              'open_reports', (select count(*) from public.user_reports u where u.target_kind in ('room', 'room_participant')
                                                 and coalesce(u.context_id, u.target_id) = r.id and u.status in ('pending', 'under_review', 'escalated'))) as x
      from public.virtual_rooms r
     where r.status <> 'closed' and (before_created is null or r.created_at < before_created)
     order by r.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_room_detail(rid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator'); r public.virtual_rooms;
begin
  if role is null then return public._deny('admin_room_detail', 'moderator'); end if;
  select * into r from public.virtual_rooms x where x.id = rid;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return jsonb_build_object('id', r.id, 'name', r.name, 'venue_id', r.venue_id, 'status', r.status, 'access', r.access, 'created_at', r.created_at,
    'host', public._person_json(r.host_id),
    'participants', coalesce((select jsonb_agg(public._person_json(p.user_id) || jsonb_build_object('joined_at', p.joined_at, 'muted_until', p.muted_until,
                                 'moderator', exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id)) order by p.joined_at)
                               from public.room_participants p where p.room_id = rid and p.left_at is null), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(public._person_json(b.user_id) || jsonb_build_object('reason', b.reason, 'expires_at', b.expires_at))
                        from public.room_bans b where b.room_id = rid and (b.expires_at is null or b.expires_at > now())), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', a.id, 'action', a.action, 'actor', public._person_json(a.actor_id), 'target', public._person_json(a.target_user_id), 'created_at', a.created_at) x
          from public.moderation_actions a where a.scope = 'room' and a.scope_id = rid order by a.id desc limit 50) s), '[]'::jsonb));
end;
$$;

create or replace function public.admin_close_room(rid uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); why text := btrim(coalesce(reason, ''));
begin
  if role is null then return public._deny('admin_close_room', 'moderator'); end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.virtual_rooms r where r.id = rid and r.status <> 'closed') then raise exception 'not_found' using errcode = 'P0001'; end if;
  update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = rid and left_at is null;
  update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid;
  update public.world_events set status = 'ended' where room_id = rid and status = 'live';
  perform public._mod_action(me, null, 'room', rid, 'room_terminate', why);
  perform public._audit(me, 'room_close', 'room', rid::text, jsonb_build_object('reason', why));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_list_communities(q text default null, lim integer default 30, before_created timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator'); term text := lower(btrim(coalesce(q, '')));
begin
  if role is null then return public._deny('admin_list_communities', 'moderator'); end if;
  return coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'visibility', c.visibility, 'member_count', c.member_count, 'created_at', c.created_at,
                              'closed_at', c.closed_at, 'owner', public._person_json(c.owner_id),
                              'staff', (select count(*) from public.community_members m where m.community_id = c.id and m.role in ('admin', 'moderator') and m.status = 'active'),
                              'banned', (select count(*) from public.community_members m where m.community_id = c.id and m.status = 'banned'),
                              'open_reports', (select count(*) from public.user_reports u where u.status in ('pending', 'under_review', 'escalated')
                                                 and ((u.target_kind = 'community' and u.target_id = c.id) or (u.target_kind = 'community_member' and u.context_id = c.id)
                                                      or (u.target_kind = 'message' and u.context_id in (select ch.conversation_id from public.community_channels ch where ch.community_id = c.id))))) as x
      from public.communities c
     where (term = '' or strpos(lower(c.name), term) > 0 or strpos(c.slug, term) > 0)
       and (before_created is null or c.created_at < before_created)
     order by c.created_at desc limit least(greatest(coalesce(lim, 30), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_community_detail(cid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator'); c public.communities;
begin
  if role is null then return public._deny('admin_community_detail', 'moderator'); end if;
  select * into c from public.communities x where x.id = cid;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  return jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'visibility', c.visibility, 'member_count', c.member_count, 'created_at', c.created_at,
    'closed_at', c.closed_at, 'owner', public._person_json(c.owner_id),
    'staff', coalesce((select jsonb_agg(public._person_json(m.user_id) || jsonb_build_object('role', m.role) order by m.role)
                         from public.community_members m where m.community_id = cid and m.role in ('owner', 'admin', 'moderator') and m.status = 'active'), '[]'::jsonb),
    'restricted', coalesce((select jsonb_agg(public._person_json(m.user_id) || jsonb_build_object('status', m.status, 'muted_until', m.muted_until))
                              from public.community_members m where m.community_id = cid and (m.status = 'banned' or m.muted_until > now())), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', a.id, 'action', a.action, 'actor', public._person_json(a.actor_id), 'target', public._person_json(a.target_user_id), 'created_at', a.created_at) x
          from public.moderation_actions a where a.scope = 'community' and a.scope_id = cid order by a.id desc limit 50) s), '[]'::jsonb));
end;
$$;

create or replace function public.admin_close_community(cid uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('admin'); why text := btrim(coalesce(reason, ''));
begin
  if role is null then return public._deny('admin_close_community', 'admin'); end if;
  if char_length(why) not between 3 and 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  update public.communities set closed_at = now(), updated_at = now() where id = cid and closed_at is null;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._mod_action(me, null, 'community', cid, 'community_close', why);
  perform public._audit(me, 'community_close', 'community', cid::text, jsonb_build_object('reason', why));
  return jsonb_build_object('ok', true);
end;
$$;

-- Economy monitoring (Phase 8). Read-only, except one audited, idempotent adjustment through the ledger.
create or replace function public.admin_economy_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_economy_overview', 'moderator'); end if;
  if to_regclass('public.wallets') is null then return jsonb_build_object('available', false); end if;
  return jsonb_build_object('available', true,
    'coins_in_circulation', (select coalesce(sum(w.balance), 0) from public.wallets w),
    'wallets', (select count(*) from public.wallets),
    'tx_24h', (select count(*) from public.wallet_transactions t where t.created_at > now() - interval '1 day'),
    'earned_24h', (select coalesce(sum(t.amount), 0) from public.wallet_transactions t where t.amount > 0 and t.created_at > now() - interval '1 day'),
    'spent_24h', (select coalesce(-sum(t.amount), 0) from public.wallet_transactions t where t.amount < 0 and t.created_at > now() - interval '1 day'),
    'gifts_24h', (select count(*) from public.user_gifts g where g.created_at > now() - interval '1 day'),
    'admin_adjustments_30d', (select count(*) from public.wallet_transactions t where t.type = 'admin_adjustment' and t.created_at > now() - interval '30 days'),
    'flags_7d', (select count(*) from public.economy_flags f where f.created_at > now() - interval '7 days'),
    'top_earners_24h', coalesce((select jsonb_agg(x order by (x ->> 'earned')::bigint desc) from (
        select public._person_json(t.user_id) || jsonb_build_object('earned', sum(t.amount)) as x
          from public.wallet_transactions t where t.amount > 0 and t.created_at > now() - interval '1 day' and t.type <> 'admin_adjustment'
         group by t.user_id order by sum(t.amount) desc limit 10) s), '[]'::jsonb),
    'recent_flags', coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', f.id, 'kind', f.kind, 'game_id', f.game_id, 'day', f.day, 'detail', f.detail, 'user', public._person_json(f.user_id)) as x
          from public.economy_flags f order by f.id desc limit 20) s), '[]'::jsonb));
end;
$$;

create or replace function public.admin_list_wallet_transactions(uid uuid default null, type_filter text default null, lim integer default 50,
                                                                 before_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_wallet_transactions', 'moderator'); end if;
  if to_regclass('public.wallet_transactions') is null then return '[]'::jsonb; end if;
  if uid is not null then perform public._audit(me, 'wallet_view', 'user', uid::text); end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', t.id, 'user', public._person_json(t.user_id), 'amount', t.amount, 'balance_after', t.balance_after, 'type', t.type,
                              'game_id', t.source_game_id, 'detail', t.detail, 'created_at', t.created_at) as x
      from public.wallet_transactions t
     where (uid is null or t.user_id = uid) and (type_filter is null or t.type = type_filter) and (before_id is null or t.id < before_id)
     order by t.id desc limit least(greatest(coalesce(lim, 50), 1), 100)) s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_economy_adjust(uid uuid, coins integer, reason text, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('admin'); why text := btrim(coalesce(reason, '')); w jsonb;
        cap integer := coalesce(public._limit('admin_adjust_max'), 100000);
begin
  if role is null then return public._deny('admin_economy_adjust', 'admin'); end if;
  if uid = me then return public._deny('admin_economy_adjust:self', 'other_user'); end if;
  if coins is null or coins = 0 or abs(coins) > cap or char_length(why) not between 10 and 200 or request_id is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(uid);
  -- The ledger's idempotency key makes a repeated request a no-op that returns the same wallet.
  w := public._wallet_apply(uid, coins, 'admin_adjustment', null, 'admin:' || request_id::text, jsonb_build_object('reason', why, 'actor', me));
  perform public._audit(me, 'economy_adjust', 'user', uid::text, jsonb_build_object('coins', coins, 'reason', why, 'request_id', request_id));
  perform public._security_event('suspicious_wallet', 'low', uid, 'admin_adjustment', request_id::text, jsonb_build_object('coins', coins, 'actor', me),
                                 'adjust:' || request_id::text);
  return w;
end;
$$;

create or replace function public.admin_list_staff() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare role text := public._staff_gate('moderator');
begin
  if role is null then return public._deny('admin_list_staff', 'moderator'); end if;
  return coalesce((select jsonb_agg(public._person_json(s.user_id) || jsonb_build_object('role', s.role, 'since', s.created_at) order by s.role, s.created_at)
                     from public.platform_staff s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_staff_role(uid uuid, new_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('admin'); old text;
begin
  if role is null then return public._deny('admin_set_staff_role', 'admin'); end if;
  if uid = me then return public._deny('admin_set_staff_role:self', 'other_user'); end if;
  if new_role is not null and new_role not in ('admin', 'moderator') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if new_role is not null and public.is_restricted(uid, 'suspended') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  old := public._staff_role(uid);
  if new_role is null then delete from public.platform_staff where user_id = uid;
  else
    insert into public.platform_staff (user_id, role, granted_by) values (uid, new_role, me)
    on conflict (user_id) do update set role = excluded.role, granted_by = me, updated_at = now();
  end if;
  perform public._audit(me, 'staff_role', 'user', uid::text, jsonb_build_object('from', old, 'to', new_role));
  perform public._security_event('role_change', 'medium', uid, 'user', uid::text, jsonb_build_object('from', old, 'to', new_role, 'actor', me));
  return jsonb_build_object('ok', true, 'role', new_role);
end;
$$;

create or replace function public.admin_run_security_scan() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); role text := public._staff_gate('moderator'); n integer;
begin
  if role is null then return public._deny('admin_run_security_scan', 'moderator'); end if;
  n := public._security_scan(true);
  perform public._audit(me, 'security_scan', 'system', null, jsonb_build_object('new_events', n));
  return jsonb_build_object('new_events', n);
end;
$$;

-- ---------------------------------------------------------------------------
-- Retention (owner / service role only; schedule with pg_cron or run by hand: docs/PHASE-9-TRUST-SAFETY.md §7)
-- ---------------------------------------------------------------------------
create or replace function public.trust_safety_retention_purge() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ev integer; snap integer; act integer;
begin
  perform set_config('socialhub.purge', 'on', true);
  delete from public.security_events where status in ('resolved', 'dismissed') and created_at < now() - interval '365 days';
  get diagnostics ev = row_count;
  -- Evidence of a finished report is redacted after 180 days; the report row and its decision stay.
  update public.report_evidence e set snapshot = jsonb_build_object('redacted', true)
   where not (e.snapshot ? 'redacted') and exists (select 1 from public.user_reports r where r.id = e.report_id and r.status in ('dismissed', 'closed', 'action_taken')
                                                   and coalesce(r.resolved_at, r.updated_at) < now() - interval '180 days');
  get diagnostics snap = row_count;
  delete from public.moderation_actions where created_at < now() - interval '3 years';
  get diagnostics act = row_count;
  perform set_config('socialhub.purge', 'off', true);
  return jsonb_build_object('security_events', ev, 'evidence_redacted', snap, 'moderation_actions', act);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants. Every function is revoked from public/anon/authenticated by signature first; clients get exactly the list below.
-- ---------------------------------------------------------------------------
do $$
declare
  internal text[] := array[
    'public._immutable_row()', 'public._staff_role(uuid)', 'public._staff_rank(text)', 'public._active_restriction(uuid,text)', 'public.is_restricted(uuid,text)',
    'public._assert_not_restricted(text)', 'public._audit(uuid,text,text,text,jsonb)', 'public._mod_action(uuid,uuid,text,uuid,text,text,jsonb,uuid)',
    'public._security_event(text,text,uuid,text,text,jsonb,text)', 'public._deny(text,text)', 'public._staff_gate(text)', 'public._notify(uuid,text,jsonb,text)',
    'public._person_json(uuid)', 'public._enforce_restriction()', 'public._enforce_profile_update()', 'public._mute_filter_notification()',
    'public._log_room_ban()', 'public._log_room_mute()', 'public._log_room_moderator()', 'public._log_room_update()', 'public._log_community_member()',
    'public._log_message_removal()', 'public._message_snapshot(uuid)', 'public._mirror_chat_report()', 'public._restriction_json(public.user_restrictions,boolean)',
    'public._security_scan(boolean)', 'public._user_status(uuid)', 'public._lift_restriction(uuid,uuid,text)', 'public._report_row_json(public.user_reports)',
    'public._report_transition_ok(text,text,text)', 'public.trust_safety_retention_purge()'];
  clients text[] := array[
    'public.transfer_room_host(uuid,uuid)', 'public.ban_user_for(uuid,uuid,integer)', 'public.list_room_moderation(uuid,integer)',
    'public.list_community_moderation(uuid,integer,bigint)', 'public.report_reasons_for(text)',
    'public.submit_report(text,uuid,text,text,uuid,uuid[])', 'public.my_reports(integer,timestamp with time zone)',
    'public.mute_person(uuid)', 'public.unmute_person(uuid)', 'public.list_muted_people()', 'public.is_muted_by_me(uuid)',
    'public.my_account_status()', 'public.my_moderation_history(integer)', 'public.submit_appeal(uuid,text)', 'public.my_staff_role()',
    'public.admin_dashboard()', 'public.admin_search_users(text,text,integer,timestamp with time zone)', 'public.admin_user_detail(uuid)',
    'public.admin_restrict_user(uuid,text,integer,text,uuid)', 'public.admin_revoke_restriction(uuid,text)',
    'public.admin_list_reports(text,text,text,integer,timestamp with time zone)', 'public.admin_report_detail(uuid)',
    'public.admin_assign_report(uuid,uuid)', 'public.admin_add_report_note(uuid,text)', 'public.admin_set_report_status(uuid,text,text)',
    'public.admin_list_appeals(text,integer,timestamp with time zone)', 'public.admin_review_appeal(uuid,boolean,text)',
    'public.admin_list_security_events(text,text,integer,bigint)', 'public.admin_update_security_event(bigint,text,text)',
    'public.admin_list_audit(text,uuid,integer,bigint)', 'public.admin_list_moderation_actions(uuid,text,integer,bigint)',
    'public.admin_list_rooms(integer,timestamp with time zone)', 'public.admin_room_detail(uuid)', 'public.admin_close_room(uuid,text)',
    'public.admin_list_communities(text,integer,timestamp with time zone)', 'public.admin_community_detail(uuid)', 'public.admin_close_community(uuid,text)',
    'public.admin_economy_overview()', 'public.admin_list_wallet_transactions(uuid,text,integer,bigint)', 'public.admin_economy_adjust(uuid,integer,text,uuid)',
    'public.admin_list_staff()', 'public.admin_set_staff_role(uuid,text)', 'public.admin_run_security_scan()'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
  execute format('grant execute on function %s to service_role', 'public.trust_safety_retention_purge()'::regprocedure);
end $$;
