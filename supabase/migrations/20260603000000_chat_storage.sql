-- SocialHub chat, part 3 of 3: PRIVATE storage buckets for chat media, group avatars and community images.
--
-- Apply AFTER 20260602000000_communities.sql. Idempotent.
-- Every bucket is private (public = false): files are read through short-lived signed URLs, and a signed URL can only be created by
-- someone the SELECT policy below allows. Hiding a URL is not the protection; these policies are.
--
-- Path layout (the policies parse it):
--   chat-images | chat-videos | chat-audio | chat-files : <conversation id>/<uploader user id>/<uuid>.<ext>
--   group-avatars                                       : <conversation id>/<uuid>.<ext>
--   community-media                                     : <community id>/<uuid>.<ext>
-- Size limits follow the Supabase FREE plan (a single upload is capped at 50 MB there); raise them only after upgrading.
-- To undo: supabase/rollback/20260603000000_chat_storage.down.sql (removes the policies; buckets are removed only when empty).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('chat-images', 'chat-images', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat-videos', 'chat-videos', false, 52428800, array['video/mp4', 'video/quicktime']),
  ('chat-audio',  'chat-audio',  false, 26214400, array['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a']),
  ('chat-files',  'chat-files',  false, 26214400, array['application/pdf', 'text/plain', 'application/zip', 'application/msword',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('group-avatars', 'group-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('community-media', 'community-media', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Policy helpers (SECURITY DEFINER so a policy can look at membership tables the caller cannot read directly)
create or replace function public.can_manage_group_media(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public._role_can('group', public._member_role(cid, (select auth.uid())), 'edit_info'), false)
     and exists (select 1 from public.conversations c where c.id = cid and c.type = 'group' and c.closed_at is null);
$$;

create or replace function public.can_manage_community_media(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public._cm_can(cid, (select auth.uid()), 'manage_settings');
$$;

revoke execute on function public.can_manage_group_media(uuid), public.can_manage_community_media(uuid) from public, anon;
grant execute on function public.can_manage_group_media(uuid), public.can_manage_community_media(uuid) to authenticated;

do $$
declare b text;
begin
  foreach b in array array['chat-images', 'chat-videos', 'chat-audio', 'chat-files'] loop
    execute format('drop policy if exists %I on storage.objects', b || '_select');
    execute format('drop policy if exists %I on storage.objects', b || '_insert');
    execute format('drop policy if exists %I on storage.objects', b || '_delete');
    -- read: anyone who may read the conversation
    execute format('create policy %I on storage.objects for select to authenticated
       using (bucket_id = %L and public.can_read_conversation(public.try_uuid((storage.foldername(name))[1])))', b || '_select', b);
    -- write: into your own folder of a conversation you may post in
    execute format('create policy %I on storage.objects for insert to authenticated
       with check (bucket_id = %L and (storage.foldername(name))[2] = (select auth.uid())::text
                   and public.can_post_conversation(public.try_uuid((storage.foldername(name))[1])))', b || '_insert', b);
    -- delete: only your own uploads
    execute format('create policy %I on storage.objects for delete to authenticated
       using (bucket_id = %L and (storage.foldername(name))[2] = (select auth.uid())::text)', b || '_delete', b);
  end loop;

  execute 'drop policy if exists group_avatars_select on storage.objects';
  execute 'drop policy if exists group_avatars_insert on storage.objects';
  execute 'drop policy if exists group_avatars_delete on storage.objects';
  execute $p$create policy group_avatars_select on storage.objects for select to authenticated
    using (bucket_id = 'group-avatars' and public.can_read_conversation(public.try_uuid((storage.foldername(name))[1])))$p$;
  execute $p$create policy group_avatars_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'group-avatars' and public.can_manage_group_media(public.try_uuid((storage.foldername(name))[1])))$p$;
  execute $p$create policy group_avatars_delete on storage.objects for delete to authenticated
    using (bucket_id = 'group-avatars' and public.can_manage_group_media(public.try_uuid((storage.foldername(name))[1])))$p$;

  execute 'drop policy if exists community_media_select on storage.objects';
  execute 'drop policy if exists community_media_insert on storage.objects';
  execute 'drop policy if exists community_media_delete on storage.objects';
  execute $p$create policy community_media_select on storage.objects for select to authenticated
    using (bucket_id = 'community-media' and public.can_view_community(public.try_uuid((storage.foldername(name))[1])))$p$;
  execute $p$create policy community_media_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'community-media' and public.can_manage_community_media(public.try_uuid((storage.foldername(name))[1])))$p$;
  execute $p$create policy community_media_delete on storage.objects for delete to authenticated
    using (bucket_id = 'community-media' and public.can_manage_community_media(public.try_uuid((storage.foldername(name))[1])))$p$;
end $$;
