-- Rollback of 20261223000000_social_posts.sql: removes the social posts feature and restores the two functions it replaced.
-- Posts, comments, likes, hashtags and their files' records are lost (the files themselves stay in Storage until removed there).
-- Reports about posts and comments are deleted, because the report constraints go back to the Phase 9 lists.
-- The two buckets are removed only when empty.

delete from public.user_reports where target_kind in ('post', 'comment');
delete from public.report_evidence where kind in ('post', 'comment');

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

create or replace function public.account_delete_begin(p_user uuid, p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uname text;
  req uuid;
  g record;
  heir uuid;
begin
  if p_user is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select p.username into uname from public.profiles p where p.id = p_user;
  -- The person types their username: a tap alone must never delete an account.
  if uname is null or lower(btrim(coalesce(p_confirm, ''))) <> lower(uname) then
    raise exception 'confirm_mismatch' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('account_delete:' || p_user::text, 0));
  if (select count(*) from public.account_deletions d where d.user_id = p_user and d.requested_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.account_deletions (user_id) values (p_user) returning id into req;

  -- Groups the person owns: the longest-standing admin, else moderator, else member becomes owner; a group with nobody else closes.
  for g in select m.conversation_id from public.conversation_members m join public.conversations c on c.id = m.conversation_id
           where m.user_id = p_user and m.role = 'owner' and m.left_at is null and c.type = 'group' loop
    select m.user_id into heir from public.conversation_members m
      where m.conversation_id = g.conversation_id and m.user_id <> p_user and m.left_at is null
      order by case m.role when 'admin' then 0 when 'moderator' then 1 else 2 end, m.joined_at limit 1;
    if heir is null then
      update public.conversations set closed_at = now(), updated_at = now() where id = g.conversation_id and closed_at is null;
    else
      update public.conversation_members set role = 'owner' where conversation_id = g.conversation_id and user_id = heir;
    end if;
  end loop;

  -- Communities the person owns: same order; a community with nobody else is closed.
  for g in select c.id from public.communities c where c.owner_id = p_user loop
    select m.user_id into heir from public.community_members m
      where m.community_id = g.id and m.user_id <> p_user and m.status = 'active'
      order by case m.role when 'admin' then 0 when 'moderator' then 1 else 2 end, m.joined_at limit 1;
    if heir is null then
      update public.communities set closed_at = coalesce(closed_at, now()), updated_at = now() where id = g.id;
    else
      update public.community_members set role = 'owner' where community_id = g.id and user_id = heir;
      update public.communities set owner_id = heir, updated_at = now() where id = g.id;
    end if;
  end loop;

  -- Rooms the person hosts close (their events are deleted with the account).
  update public.room_participants set left_at = now(), left_reason = 'room_closed'
   where left_at is null and room_id in (select r.id from public.virtual_rooms r where r.host_id = p_user and r.status <> 'closed');
  update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where host_id = p_user and status <> 'closed';

  -- The person's messages are removed for everyone (the rows stay so threads and replies keep their order).
  update public.messages set deleted_at = now(), content = null, metadata = '{}'::jsonb, edited_at = null
   where sender_id = p_user and type <> 'system' and deleted_at is null;

  return jsonb_build_object(
    'request_id', req,
    'objects', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name) order by o.bucket_id, o.name)
        from storage.objects o
       where (o.bucket_id in ('avatars', 'profile-covers') and (storage.foldername(o.name))[1] = p_user::text)
          or (o.bucket_id in ('chat-images', 'chat-videos', 'chat-audio', 'chat-files') and (storage.foldername(o.name))[2] = p_user::text)),
      '[]'::jsonb));
end;
$$;

update public.report_reasons set target_kinds = array_remove(array_remove(target_kinds, 'post'), 'comment') where 'post' = any (target_kinds);

do $$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.report_reasons'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%cardinality%';
  if c is not null then execute format('alter table public.report_reasons drop constraint %I', c); end if;
  alter table public.report_reasons add constraint report_reasons_target_kinds_check check (cardinality(target_kinds) between 1 and 12);

  select conname into c from pg_constraint where conrelid = 'public.user_reports'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%target_kind = ANY%';
  if c is not null then execute format('alter table public.user_reports drop constraint %I', c); end if;
  alter table public.user_reports add constraint user_reports_target_kind_check check (target_kind in ('user', 'profile', 'message', 'conversation', 'community',
    'community_member', 'room', 'room_participant', 'event', 'game_room', 'economy'));

  select conname into c from pg_constraint where conrelid = 'public.report_evidence'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind = ANY%';
  if c is not null then execute format('alter table public.report_evidence drop constraint %I', c); end if;
  alter table public.report_evidence add constraint report_evidence_kind_check check (kind in ('message', 'profile', 'room', 'community', 'event', 'game_room', 'conversation'));
end $$;

drop policy if exists "post-images_select" on storage.objects;
drop policy if exists "post-images_insert" on storage.objects;
drop policy if exists "post-images_delete" on storage.objects;
drop policy if exists "post-videos_select" on storage.objects;
drop policy if exists "post-videos_insert" on storage.objects;
drop policy if exists "post-videos_delete" on storage.objects;
delete from storage.buckets b where b.id in ('post-images', 'post-videos') and not exists (select 1 from storage.objects o where o.bucket_id = b.id);

drop function if exists public.admin_remove_comment(uuid, text, uuid);
drop function if exists public.admin_remove_post(uuid, text, uuid);
drop function if exists public.trending_tags(integer);
drop function if exists public.list_replies(uuid, integer, integer);
drop function if exists public.list_comments(uuid, text, integer, integer);
drop function if exists public.my_post_communities();
drop function if exists public.community_posts(uuid, timestamptz, uuid, integer);
drop function if exists public.tag_posts(text, timestamptz, uuid, integer);
drop function if exists public.user_posts(uuid, timestamptz, uuid, integer);
drop function if exists public.feed_page(text, timestamptz, uuid, integer);
drop function if exists public.get_post(uuid);
drop function if exists public.set_comment_like(uuid, boolean);
drop function if exists public.delete_comment(uuid);
drop function if exists public.edit_comment(uuid, text);
drop function if exists public.add_comment(uuid, uuid, text, uuid);
drop function if exists public.set_post_like(uuid, boolean);
drop function if exists public.delete_post(uuid);
drop function if exists public.edit_post(uuid, text);
drop function if exists public.create_post(uuid, text, text, uuid, jsonb);
drop function if exists public.can_upload_post_media(uuid);
drop function if exists public.can_read_post_media(uuid);
drop function if exists public._post_visible(public.posts, uuid);

drop table if exists public.post_hashtags;
drop table if exists public.comment_likes;
drop table if exists public.post_comments;
drop table if exists public.post_likes;
drop table if exists public.post_media;
drop table if exists public.posts;

drop function if exists public._posts_account_cleanup(uuid);
drop function if exists public._notify_mentions(text, uuid, uuid, uuid);
drop function if exists public._sync_post_tags(uuid, text);
drop function if exists public._post_notify(uuid, uuid, text, uuid, uuid, text);
drop function if exists public._comment_snapshot(uuid);
drop function if exists public._post_snapshot(uuid);
drop function if exists public._comment_json(uuid, uuid);
drop function if exists public._post_json(uuid, uuid);
drop function if exists public._post_mentions(text);
drop function if exists public._post_tags(text);

delete from public.chat_limits where action in ('post_create', 'comment_create', 'post_like', 'post_photos_max', 'post_comment_max_chars', 'post_body_max_chars');
