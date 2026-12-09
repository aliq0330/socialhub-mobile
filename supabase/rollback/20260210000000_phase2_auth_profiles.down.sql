-- Reverts 20260210000000_phase2_auth_profiles.sql. DESTRUCTIVE: drops settings and privacy data.
-- It does not touch auth.users or the Phase 1 baseline profiles table (only the Phase 2 additions).
-- Storage objects must be removed through the Storage API/dashboard before buckets can be dropped.

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

do $$
declare
  bucket text;
begin
  foreach bucket in array array['avatars', 'profile-covers'] loop
    execute format('drop policy if exists %I on storage.objects', bucket || '_select_own');
    execute format('drop policy if exists %I on storage.objects', bucket || '_insert_own');
    execute format('drop policy if exists %I on storage.objects', bucket || '_update_own');
    execute format('drop policy if exists %I on storage.objects', bucket || '_delete_own');
  end loop;
end;
$$;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop trigger if exists profiles_normalize on public.profiles;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles drop constraint if exists profiles_username_not_reserved;
alter table public.profiles drop constraint if exists profiles_avatar_url_owned;
alter table public.profiles drop constraint if exists profiles_cover_url_owned;
alter table public.profiles drop column if exists cover_url;

-- Restore the Phase 1 policies.
create policy "Profiles are readable by authenticated users"
  on public.profiles for select to authenticated using (true);
create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop table if exists public.user_privacy_settings;
drop table if exists public.user_settings;
drop function if exists public.username_available(text);
drop function if exists public.can_view_profile(uuid);
drop function if exists public.normalize_profile();
drop function if exists public.is_reserved_username(text);
