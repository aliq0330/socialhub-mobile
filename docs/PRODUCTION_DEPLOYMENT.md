# Production deployment (Phase 9 + 10)

The general pipeline is in `docs/DEPLOYMENT.md` (GitHub → Supabase → phone). This file lists what Phases 9 and 10 need, in order.
**Nothing here was run against production from this session**: the session's Management API token cannot reach the production project.
Every step below is for the owner (or the `deploy.yml` workflow after an approved merge).

## 1. Merge order
1. PR "Phase 9: Trust, Safety & Moderation" (`phase-9-trust-safety-moderation`).
2. PR "Phase 10: Performance, Analytics & Release" (`phase-10-performance-analytics-release`, built on top of Phase 9).
Merging Phase 10 alone would also merge Phase 9 (its commits are included). Each merge to `main` runs `deploy.yml`.

## 2. What `deploy.yml` does after each merge
- `database`: `supabase db push --remote` applies `20261219000000_trust_safety_phase9.sql`, then `20261220000000_release_phase10.sql`.
- `functions`: deploys `subway-verify`, `racing-verify` and the new `account-delete` (`--no-verify-jwt`: the function checks the session).
- `app`: `eas update --branch preview`.
The `database` job runs in the GitHub `production` environment: add a required reviewer there to approve each push.

## 3. Checks after the database job (SQL editor, read-only)
```sql
select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in
  ('user_reports','user_restrictions','security_events','account_deletions','analytics_events','client_error_reports');      -- 6
select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity;  -- 0
select has_function_privilege('authenticated', 'public.account_delete_begin(uuid,text)', 'execute');                       -- false
select name from public.analytics_schema order by 1;                                                                        -- 17 rows
```

## 4. One-time owner steps
1. **First platform admin** (Phase 9): `insert into public.platform_staff (user_id, role) values ('<your auth user id>', 'admin');`
2. **App environment**: EAS → Environment variables → `preview`: `EXPO_PUBLIC_APP_ENV = production` (see `docs/ENVIRONMENT_SETUP.md`).
   Without it Settings shows a "build environment is not set" warning; nothing else changes.
3. **Retention jobs** (optional but recommended): with pg_cron (Database → Extensions), as the postgres role:
   ```sql
   select cron.schedule('trust-safety-retention', '17 3 * * *', $$select public.trust_safety_retention_purge()$$);
   select cron.schedule('release-retention', '23 3 * * *', $$select public.release_retention_purge()$$);
   ```
   Without them nothing is purged automatically; run the two functions by hand now and then.
4. **Auth checks** (Phase 9 suspension): in the SQL editor, as a test, suspend a test account with `admin_restrict_user` and confirm the
   answer contains `"auth_ban": true` and `"sessions_revoked"`. If not, suspension still blocks every write through the database, but the
   person's current session is not ended early.
5. **Account deletion smoke test**: create a throwaway account, add a photo and a message, delete it from Settings → Privacy → Delete
   account, then confirm `select status, objects_removed from public.account_deletions order by requested_at desc limit 1;` reads
   `completed` and the auth user is gone (Authentication → Users).

## 5. Rollback
Database, newest first: `supabase/rollback/20261220000000_release_phase10.down.sql`, then `supabase/rollback/20261219000000_trust_safety_phase9.down.sql`
(SQL editor). Phase 10's rollback deletes analytics, error reports and deletion records; accounts already deleted stay deleted.
App: republish an earlier update from expo.dev (Updates → the update → Republish), or revert the merge and let `deploy.yml` publish.
Edge Function: `supabase functions delete account-delete` (the app then shows "could not be completed" on deletion).

## 6. Store builds (not done yet)
Store builds need Apple/Google accounts and credentials that are not in this repository: `npx eas-cli build --profile production
--platform ios|android`, then `eas submit`. Before the first submission go through `docs/RELEASE_CHECKLIST.md`.
