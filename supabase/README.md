# Supabase

Database migrations for SocialHub live in `migrations/`.

- `20260101000000_create_profiles.sql`: baseline `profiles` table + RLS.
- `20260210000000_phase2_auth_profiles.sql`: profile fields, settings tables, triggers, storage buckets, policies (idempotent). Undo with `rollback/`.
- Nothing here is applied automatically. Full steps: [../docs/SUPABASE-SETUP.md](../docs/SUPABASE-SETUP.md).
- The app runs without a Supabase project (labelled demo mode).
- Each feature module that needs tables should add its own timestamped migration file
  (`YYYYMMDDHHMMSS_<module>_<change>.sql`) and enable RLS on every table it creates.
- Never commit secrets. The app only uses `EXPO_PUBLIC_SUPABASE_URL` and
  `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The `service_role` key must never be placed in the app.
