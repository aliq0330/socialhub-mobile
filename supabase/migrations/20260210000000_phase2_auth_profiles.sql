-- SocialHub Phase 2: authentication, profiles, settings, privacy and avatar storage.
--
-- Apply AFTER 20260101000000_create_profiles.sql. Safe to run more than once.
-- The mobile app only holds the public anon/publishable key, so everything below
-- (RLS, column grants, constraints, storage policies) is the real security boundary.
-- To undo: supabase/rollback/20260210000000_phase2_auth_profiles.down.sql

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Names nobody may register (impersonation / routing collisions).
create or replace function public.is_reserved_username(name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select name = any (array[
    'admin', 'administrator', 'root', 'system', 'support', 'help', 'moderator', 'mod',
    'staff', 'team', 'official', 'socialhub', 'security', 'abuse', 'null', 'undefined',
    'me', 'you', 'user', 'users', 'settings', 'login', 'logout', 'signup', 'api'
  ]);
$$;

-- ---------------------------------------------------------------------------
-- profiles (table exists from the Phase 1 baseline; extend it)
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists cover_url text;

-- Usernames are stored normalised: lower-case, 3-20 chars of a-z, 0-9 and "_".
-- Lower-casing is enforced by the trigger below, so the existing UNIQUE constraint
-- on username is already case-insensitive in practice.
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles
  add constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$');

alter table public.profiles drop constraint if exists profiles_username_not_reserved;
alter table public.profiles
  add constraint profiles_username_not_reserved check (not public.is_reserved_username(username));

-- Image URLs must point at the owner's own folder in the matching public bucket.
-- This stops a user from pointing their profile at arbitrary external URLs.
alter table public.profiles drop constraint if exists profiles_avatar_url_owned;
alter table public.profiles
  add constraint profiles_avatar_url_owned check (
    avatar_url is null
    or (char_length(avatar_url) <= 500
        and avatar_url like '%/storage/v1/object/public/avatars/' || id::text || '/%')
  );

alter table public.profiles drop constraint if exists profiles_cover_url_owned;
alter table public.profiles
  add constraint profiles_cover_url_owned check (
    cover_url is null
    or (char_length(cover_url) <= 500
        and cover_url like '%/storage/v1/object/public/profile-covers/' || id::text || '/%')
  );

create or replace function public.normalize_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.username = lower(btrim(new.username));
  new.display_name = nullif(btrim(coalesce(new.display_name, '')), '');
  new.bio = nullif(btrim(coalesce(new.bio, '')), '');
  return new;
end;
$$;

drop trigger if exists profiles_normalize on public.profiles;
create trigger profiles_normalize
  before insert or update on public.profiles
  for each row execute function public.normalize_profile();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- user_settings
-- ---------------------------------------------------------------------------

create table if not exists public.user_settings (
  user_id                  uuid primary key references auth.users (id) on delete cascade,
  theme                    text not null default 'dark'
                             check (theme in ('dark', 'light', 'system')),
  language                 text not null default 'en'
                             check (language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  notification_preferences jsonb not null default
                             '{"push": true, "email": true, "mentions": true, "friend_requests": true, "venue_invites": true}'::jsonb
                             check (jsonb_typeof(notification_preferences) = 'object'
                                    and octet_length(notification_preferences::text) <= 2000),
  updated_at               timestamptz not null default now()
);

comment on table public.user_settings is 'Per-user app preferences. Private: only the owner can read or change them.';

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- user_privacy_settings (defaults are the restrictive ones)
-- ---------------------------------------------------------------------------

create table if not exists public.user_privacy_settings (
  user_id               uuid primary key references auth.users (id) on delete cascade,
  -- 'friends' and 'private' both hide the profile from strangers today; the friends
  -- relationship does not exist yet, so 'friends' behaves like 'private' until it does.
  profile_visibility    text not null default 'friends'
                          check (profile_visibility in ('public', 'friends', 'private')),
  show_online_status    boolean not null default false,
  allow_friend_requests boolean not null default true,
  allow_messages        text not null default 'friends'
                          check (allow_messages in ('everyone', 'friends', 'nobody')),
  updated_at            timestamptz not null default now()
);

comment on table public.user_privacy_settings is 'Per-user privacy choices. Private: only the owner can read or change them.';

drop trigger if exists user_privacy_settings_set_updated_at on public.user_privacy_settings;
create trigger user_privacy_settings_set_updated_at
  before update on public.user_privacy_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Who may see a profile. SECURITY DEFINER so the check can read the owner's
-- privacy row, which the caller cannot read directly.
-- ---------------------------------------------------------------------------

create or replace function public.can_view_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target = (select auth.uid())
      or exists (
        select 1
        from public.user_privacy_settings s
        where s.user_id = target and s.profile_visibility = 'public'
      );
$$;

-- Used during sign-up, before the user is authenticated. Returns false for invalid,
-- reserved and taken names. Reveals nothing beyond "taken or not".
create or replace function public.username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(btrim(candidate)) ~ '^[a-z0-9_]{3,20}$'
     and not public.is_reserved_username(lower(btrim(candidate)))
     and not exists (select 1 from public.profiles p where p.username = lower(btrim(candidate)));
$$;

-- ---------------------------------------------------------------------------
-- New auth user -> profile + settings rows, in the same transaction as the sign-up.
-- If this fails, the sign-up fails: an account can never exist without a profile.
-- The username is taken from the sign-up metadata when valid and free; otherwise a
-- unique "user_xxxxxxxx" name is generated so a race never blocks registration.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted  text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  chosen  text;
  shown   text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
begin
  if wanted ~ '^[a-z0-9_]{3,20}$'
     and not public.is_reserved_username(wanted)
     and not exists (select 1 from public.profiles p where p.username = wanted) then
    chosen := wanted;
  else
    chosen := 'user_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  end if;

  begin
    insert into public.profiles (id, username, display_name)
    values (new.id, chosen, left(coalesce(shown, chosen), 60));
  exception when unique_violation then
    -- Lost a race for the same username: fall back to a generated one.
    insert into public.profiles (id, username, display_name)
    values (new.id, 'user_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), left(coalesce(shown, chosen), 60));
  end;

  insert into public.user_settings (user_id) values (new.id) on conflict do nothing;
  insert into public.user_privacy_settings (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Rows for any account that existed before this migration.
insert into public.user_settings (user_id) select id from public.profiles on conflict do nothing;
insert into public.user_privacy_settings (user_id) select id from public.profiles on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security: one policy per operation, each scoped to the owner.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.user_privacy_settings enable row level security;

-- profiles: readable when it is your own or its owner made it public.
drop policy if exists "Profiles are readable by authenticated users" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;

create policy profiles_select on public.profiles
  for select to authenticated
  using (public.can_view_profile(id));

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
-- No DELETE policy: a profile is removed only when its auth user is deleted (cascade).

-- user_settings
drop policy if exists user_settings_select_own on public.user_settings;
drop policy if exists user_settings_insert_own on public.user_settings;
drop policy if exists user_settings_update_own on public.user_settings;

create policy user_settings_select_own on public.user_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy user_settings_insert_own on public.user_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy user_settings_update_own on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- user_privacy_settings
drop policy if exists user_privacy_select_own on public.user_privacy_settings;
drop policy if exists user_privacy_insert_own on public.user_privacy_settings;
drop policy if exists user_privacy_update_own on public.user_privacy_settings;

create policy user_privacy_select_own on public.user_privacy_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy user_privacy_insert_own on public.user_privacy_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy user_privacy_update_own on public.user_privacy_settings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Grants: only the columns the app should write. Identity and timestamps are not writable.
-- ---------------------------------------------------------------------------

revoke all on public.profiles from anon, authenticated;
revoke all on public.user_settings from anon, authenticated;
revoke all on public.user_privacy_settings from anon, authenticated;

grant select on public.profiles to authenticated;
grant insert (id, username, display_name, bio, avatar_url, cover_url) on public.profiles to authenticated;
grant update (username, display_name, bio, avatar_url, cover_url) on public.profiles to authenticated;

grant select on public.user_settings to authenticated;
grant insert (user_id, theme, language, notification_preferences) on public.user_settings to authenticated;
grant update (theme, language, notification_preferences) on public.user_settings to authenticated;

grant select on public.user_privacy_settings to authenticated;
grant insert (user_id, profile_visibility, show_online_status, allow_friend_requests, allow_messages)
  on public.user_privacy_settings to authenticated;
grant update (profile_visibility, show_online_status, allow_friend_requests, allow_messages)
  on public.user_privacy_settings to authenticated;

revoke execute on function public.can_view_profile(uuid) from public, anon;
grant execute on function public.can_view_profile(uuid) to authenticated;

revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.normalize_profile() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: two public-read buckets. Files live under "<user id>/<file>"; a user can
-- only write, replace and delete inside their own folder. Public buckets serve files by
-- URL without a policy, so no SELECT policy is granted to anonymous users.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('profile-covers', 'profile-covers', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

do $$
declare
  bucket text;
begin
  foreach bucket in array array['avatars', 'profile-covers'] loop
    execute format('drop policy if exists %I on storage.objects', bucket || '_select_own');
    execute format('drop policy if exists %I on storage.objects', bucket || '_insert_own');
    execute format('drop policy if exists %I on storage.objects', bucket || '_update_own');
    execute format('drop policy if exists %I on storage.objects', bucket || '_delete_own');

    execute format(
      'create policy %I on storage.objects for select to authenticated
         using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
      bucket || '_select_own', bucket);
    execute format(
      'create policy %I on storage.objects for insert to authenticated
         with check (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
      bucket || '_insert_own', bucket);
    execute format(
      'create policy %I on storage.objects for update to authenticated
         using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)
         with check (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
      bucket || '_update_own', bucket, bucket);
    execute format(
      'create policy %I on storage.objects for delete to authenticated
         using (bucket_id = %L and (storage.foldername(name))[1] = (select auth.uid())::text)',
      bucket || '_delete_own', bucket);
  end loop;
end;
$$;
