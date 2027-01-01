-- Undoes 20270329000000_bug_reports.sql: the reports are gone with it. The bucket is emptied and removed by hand in the dashboard (Supabase refuses to delete
-- files by SQL); without its policies nobody reaches it.
drop policy if exists "bug-reports_insert" on storage.objects;
drop policy if exists "bug-reports_select" on storage.objects;
drop function if exists public.submit_bug(uuid, text, text, text, jsonb, jsonb), public.admin_bugs(text, timestamptz, integer), public.admin_bug(uuid), public.admin_set_bug(uuid, text),
  public.can_upload_bug(), public.can_read_bugs(), public._bug_json(public.bug_reports);
drop table if exists public.bug_reports;
delete from public.chat_limits where action = 'bug_report';
-- as in 20270303000000_server_jobs.sql
create or replace function public.files_lost(lim integer default 500) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  with old as (
    select o.bucket_id, o.name, regexp_replace(o.name, '(\.(?:jpg|jpeg|png|webp))[sl]$', '\1') as main
      from storage.objects o
     where o.bucket_id in ('post-images', 'post-videos') and o.created_at < now() - interval '1 day'
  )
  select coalesce(jsonb_agg(jsonb_build_object('bucket', x.bucket_id, 'path', x.name)), '[]'::jsonb) from (
    select old.bucket_id, old.name from old
     where not exists (select 1 from public.post_media m join public.posts p on p.id = m.post_id
                        where m.bucket = old.bucket_id and m.path = old.main and (p.deleted_at is null or p.deleted_at > now() - interval '30 days'))
       and not exists (select 1 from public.post_comments c
                        where c.image ->> 'bucket' = old.bucket_id and c.image ->> 'path' = old.main and (c.deleted_at is null or c.deleted_at > now() - interval '30 days'))
     order by old.name limit greatest(1, least(coalesce(lim, 500), 1000))) x);
end;
$$;
