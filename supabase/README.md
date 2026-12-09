# Supabase

Database migrations for SocialHub live in `migrations/`.

- Phase 1 ships a single baseline migration (`profiles` table + Row Level Security).
- Nothing here is applied automatically, and the app runs without a Supabase project (demo mode).
- Each feature module that needs tables should add its own timestamped migration file
  (`YYYYMMDDHHMMSS_<module>_<change>.sql`) and enable RLS on every table it creates.
- Never commit secrets. The app only uses `EXPO_PUBLIC_SUPABASE_URL` and
  `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The `service_role` key must never be placed in the app.
