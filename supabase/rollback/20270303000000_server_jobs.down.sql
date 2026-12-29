-- Undoes 20270303000000_server_jobs.sql. Phones get no notifications any more and lost files stay; nothing a person made is touched.
do $$ begin
  perform cron.unschedule('socialhub-server-jobs');
exception when others then null;
end $$;
drop trigger if exists notification_events_push on public.notification_events;
drop function if exists public._push_wake(), public.admin_usage(), public.files_turn(), public.files_lost(integer), public.push_receipts_due(), public.push_sent(jsonb, text[]),
  public.push_release(uuid[]), public.push_claim(integer), public.register_push_device(text, text, text), public._jobs_wake(text), public.jobs_register(text);
drop table if exists public.push_tickets, public.server_jobs;
alter table public.push_tokens drop column if exists language;
create or replace function public._community_card(c public.communities, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'description', c.description, 'avatar_path', c.avatar_path, 'cover_path', c.cover_path,
    'category', c.category, 'visibility', c.visibility, 'member_count', c.member_count, 'created_at', c.created_at,
    'my_role', public._cm_role(c.id, me),
    'my_status', coalesce((select m.status from public.community_members m where m.community_id = c.id and m.user_id = me), 'none'),
    'request_status', (select r.status from public.community_join_requests r where r.community_id = c.id and r.user_id = me and r.status = 'pending'));
$$;
