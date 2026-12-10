# Supabase

Database migrations for SocialHub live in `migrations/`.

- `20260101000000_create_profiles.sql`: baseline `profiles` table + RLS.
- `20260210000000_phase2_auth_profiles.sql`: profile fields, settings tables, triggers, storage buckets, policies (idempotent). Undo with `rollback/`.
- `20260301000000_phase3_avatar_social.sql`: avatars, saved looks, favourites, asset registry, friendships, blocks, presence, friend/search/block functions, `avatar-thumbnails` and `avatar-assets` buckets (idempotent). Undo with `rollback/`. See [../docs/FRIENDSHIP-SYSTEM.md](../docs/FRIENDSHIP-SYSTEM.md). Since 2026-12-10 the app uses only `avatars.creator_config` (3D); the 2D columns, saved looks, favourites, asset registry and thumbnail bucket stay in the database but are unused.
- `verification/`: scripts that test the policies locally and against a live project (see its README).
- Nothing here is applied automatically. Full steps: [../docs/SUPABASE-SETUP.md](../docs/SUPABASE-SETUP.md).
- The app runs without a Supabase project (labelled demo mode).
- Each feature module that needs tables should add its own timestamped migration file
  (`YYYYMMDDHHMMSS_<module>_<change>.sql`) and enable RLS on every table it creates.
- Never commit secrets. The app only uses `EXPO_PUBLIC_SUPABASE_URL` and
  `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The `service_role` key must never be placed in the app.
