-- Reports of problems: the small button on every screen (docs/BUG-REPORTS.md).
--   * bug_reports       who, what happened, a note, where the picture lies, the marks on it, what the phone said
--   * bucket bug-reports   private; `<user id>/<report id>.jpg`; written by the person, read by staff only
--   * submit_bug        for people; admin_bugs, admin_bug, admin_set_bug for moderators and above (opening one is audited)
-- A picture is kept for 30 days (files_lost, the daily turn of server-jobs), a report for 180 days.
-- Adds only; may be applied again. Undo: supabase/rollback/20270329000000_bug_reports.down.sql

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('bug_report', 10, 3600, 'reports of a problem per user per hour')
on conflict (action) do nothing;

create table if not exists public.bug_reports (
  id           uuid primary key,
  reporter_id  uuid not null references public.profiles (id) on delete cascade,
  reason       text not null check (reason in ('frozen', 'button', 'picture', 'text', 'sound', 'connection', 'slow', 'other')),
  note         text check (char_length(note) <= 500),
  image        text check (char_length(image) <= 120),
  marks        jsonb not null default '[]'::jsonb check (jsonb_typeof(marks) = 'array'),
  info         jsonb not null default '{}'::jsonb check (jsonb_typeof(info) = 'object'),
  status       text not null default 'new' check (status in ('new', 'looking', 'fixed')),
  handled_by   uuid references public.profiles (id) on delete set null,
  handled_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists bug_reports_status_idx on public.bug_reports (status, created_at desc);
create index if not exists bug_reports_time_idx on public.bug_reports (created_at desc);
create index if not exists bug_reports_reporter_idx on public.bug_reports (reporter_id);
create index if not exists bug_reports_handler_idx on public.bug_reports (handled_by) where handled_by is not null;
comment on table public.bug_reports is 'Problems reported with the button on every screen. No client reads it: submit_bug writes, the admin_bug functions read.';
alter table public.bug_reports enable row level security;
revoke all on public.bug_reports from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The pictures
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('bug-reports', 'bug-reports', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Somebody suspended sends nothing; nobody fills the store: thirty pictures a day are far more than the reports one may send.
create or replace function public.can_upload_bug() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and not public.is_restricted((select auth.uid()), 'suspended')
     and (select count(*) from storage.objects o
           where o.bucket_id = 'bug-reports' and o.name like (select auth.uid())::text || '/%' and o.created_at > now() - interval '1 day') < 30;
$$;
create or replace function public.can_read_bugs() returns boolean
language sql stable security definer set search_path = '' as $$
  select public._staff_rank(public._staff_role((select auth.uid()))) >= public._staff_rank('moderator')
     and not public.is_restricted((select auth.uid()), 'suspended');
$$;
drop policy if exists "bug-reports_insert" on storage.objects;
create policy "bug-reports_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'bug-reports' and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$') and public.can_upload_bug());
drop policy if exists "bug-reports_select" on storage.objects;
create policy "bug-reports_select" on storage.objects for select to authenticated
  using (bucket_id = 'bug-reports' and public.can_read_bugs());

-- ---------------------------------------------------------------------------
-- Sending one. The id comes from the phone: the same report sent again (a lost answer) changes nothing.
-- ---------------------------------------------------------------------------
create or replace function public.submit_bug(p_id uuid, p_reason text, p_note text default null, p_image text default null,
                                             p_marks jsonb default '[]'::jsonb, p_info jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  who uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if public.is_restricted(me, 'suspended') then raise exception 'account_restricted' using errcode = 'P0001'; end if;
  if p_id is null or p_reason is null or p_reason not in ('frozen', 'button', 'picture', 'text', 'sound', 'connection', 'slow', 'other')
     or char_length(coalesce(p_note, '')) > 500
     or jsonb_typeof(coalesce(p_marks, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_info, '{}'::jsonb)) <> 'object' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p_marks, '[]'::jsonb)) > 40 or octet_length(coalesce(p_marks, '[]'::jsonb)::text) > 65536
     or octet_length(coalesce(p_info, '{}'::jsonb)::text) > 12288 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select b.reporter_id into who from public.bug_reports b where b.id = p_id;
  if found then
    if who <> me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
    return jsonb_build_object('id', p_id);
  end if;
  if p_image is not null and (p_image !~ ('^' || me::text || '/' || p_id::text || '\.(jpg|png|webp)$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'bug-reports' and o.name = p_image)) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public._check_rate('bug_report');
  insert into public.bug_reports (id, reporter_id, reason, note, image, marks, info)
  values (p_id, me, p_reason, nullif(btrim(coalesce(p_note, '')), ''), p_image, case when p_image is null then '[]'::jsonb else coalesce(p_marks, '[]'::jsonb) end, coalesce(p_info, '{}'::jsonb))
  on conflict (id) do nothing;
  -- old ones go by the way
  delete from public.bug_reports where id in (select b.id from public.bug_reports b where b.created_at < now() - interval '180 days' order by b.created_at limit 50);
  return jsonb_build_object('id', p_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- For the staff
-- ---------------------------------------------------------------------------
create or replace function public._bug_json(b public.bug_reports) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'reason', b.reason, 'note', b.note, 'status', b.status, 'created_at', b.created_at, 'reporter', public._person_json(b.reporter_id),
    'image', case when b.created_at > now() - interval '30 days' then b.image end, 'marks', b.marks, 'info', b.info);
$$;

create or replace function public.admin_bugs(p_status text default null, p_before timestamptz default null, p_lim integer default 20) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_bugs', 'moderator'); end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(public._bug_json(x) order by x.created_at desc) from (
      select b.* from public.bug_reports b
       where (p_status is null or b.status = p_status) and (p_before is null or b.created_at < p_before)
       order by b.created_at desc limit greatest(1, least(coalesce(p_lim, 20), 50))) x), '[]'::jsonb),
    'counts', (select jsonb_build_object('new', count(*) filter (where b.status = 'new'), 'looking', count(*) filter (where b.status = 'looking'),
                                         'fixed', count(*) filter (where b.status = 'fixed')) from public.bug_reports b));
end;
$$;

create or replace function public.admin_bug(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bug_reports;
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_bug', 'moderator'); end if;
  select * into b from public.bug_reports x where x.id = p_id;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  perform public._audit((select auth.uid()), 'bug_view', 'bug_report', p_id::text);
  return public._bug_json(b);
end;
$$;

create or replace function public.admin_set_bug(p_id uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was text;
begin
  if public._staff_gate('moderator') is null then return public._deny('admin_set_bug', 'moderator'); end if;
  if p_status is null or p_status not in ('new', 'looking', 'fixed') then return jsonb_build_object('error', 'invalid_input'); end if;
  select b.status into was from public.bug_reports b where b.id = p_id for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if was <> p_status then
    update public.bug_reports set status = p_status, handled_by = (select auth.uid()), handled_at = now() where id = p_id;
    perform public._audit((select auth.uid()), 'bug_status', 'bug_report', p_id::text, jsonb_build_object('from', was, 'to', p_status));
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Lost files, as in 20270303000000_server_jobs.sql, and the pictures of reports that are older than 30 days or whose report is gone
-- ---------------------------------------------------------------------------
create or replace function public.files_lost(lim integer default 500) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  with old as (
    select o.bucket_id, o.name, regexp_replace(o.name, '(\.(?:jpg|jpeg|png|webp))[sl]$', '\1') as main
      from storage.objects o
     where o.bucket_id in ('post-images', 'post-videos', 'bug-reports') and o.created_at < now() - interval '1 day'
  )
  select coalesce(jsonb_agg(jsonb_build_object('bucket', x.bucket_id, 'path', x.name)), '[]'::jsonb) from (
    select old.bucket_id, old.name from old
     where not exists (select 1 from public.post_media m join public.posts p on p.id = m.post_id
                        where m.bucket = old.bucket_id and m.path = old.main and (p.deleted_at is null or p.deleted_at > now() - interval '30 days'))
       and not exists (select 1 from public.post_comments c
                        where c.image ->> 'bucket' = old.bucket_id and c.image ->> 'path' = old.main and (c.deleted_at is null or c.deleted_at > now() - interval '30 days'))
       and not (old.bucket_id = 'bug-reports' and exists (select 1 from public.bug_reports b where b.image = old.name and b.created_at > now() - interval '30 days'))
     order by old.name limit greatest(1, least(coalesce(lim, 500), 1000))) x);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public._bug_json(public.bug_reports), public.files_lost(integer) from public, anon, authenticated;
revoke execute on function public.submit_bug(uuid, text, text, text, jsonb, jsonb), public.admin_bugs(text, timestamptz, integer), public.admin_bug(uuid), public.admin_set_bug(uuid, text),
  public.can_upload_bug(), public.can_read_bugs() from public, anon;
grant execute on function public.submit_bug(uuid, text, text, text, jsonb, jsonb), public.admin_bugs(text, timestamptz, integer), public.admin_bug(uuid), public.admin_set_bug(uuid, text),
  public.can_upload_bug(), public.can_read_bugs() to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.files_lost(integer) to service_role;
  end if;
end $$;
