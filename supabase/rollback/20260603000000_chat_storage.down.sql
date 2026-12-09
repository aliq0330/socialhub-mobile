-- Rolls back chat storage policies. Buckets are deleted only if empty (Supabase refuses otherwise): empty them through the Storage API first.
do $$
declare b text;
begin
  foreach b in array array['chat-images', 'chat-videos', 'chat-audio', 'chat-files'] loop
    execute format('drop policy if exists %I on storage.objects', b || '_select');
    execute format('drop policy if exists %I on storage.objects', b || '_insert');
    execute format('drop policy if exists %I on storage.objects', b || '_delete');
  end loop;
  drop policy if exists group_avatars_select on storage.objects;
  drop policy if exists group_avatars_insert on storage.objects;
  drop policy if exists group_avatars_delete on storage.objects;
  drop policy if exists community_media_select on storage.objects;
  drop policy if exists community_media_insert on storage.objects;
  drop policy if exists community_media_delete on storage.objects;
end $$;
drop function if exists public.can_manage_group_media(uuid), public.can_manage_community_media(uuid);
-- Only after the Storage API emptied them:
-- delete from storage.buckets where id in ('chat-images','chat-videos','chat-audio','chat-files','group-avatars','community-media');
