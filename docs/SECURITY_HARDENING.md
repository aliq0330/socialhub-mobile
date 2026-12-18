# Security hardening (Phase 9 + 10)

What protects the app and its data, where it is enforced, and how it was checked. The rule throughout: **authorisation is decided by the
database or a server function, never by the app**. The app holds only the public anon/publishable key.

## 1. Keys and secrets
- The app refuses a `sb_secret_...` or `service_role` JWT given as its anon key (`src/core/config/env.ts`) and reports `secret_key`.
- The service-role key exists only in the Supabase Edge runtime (`SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEYS`), read by
  `subway-verify`, `racing-verify` and `account-delete`. It is not in the repository, the app, CI variables or EAS variables.
- CI checks every migration for secret keys, JWTs and database URLs with passwords (`tools/check-migrations.mjs`).
- Error reports and analytics are scrubbed of tokens, keys, e-mail addresses and URL secrets on the phone and again in the database.

## 2. Database
- RLS is on for every `public` table (CI check). Phase 9 and 10 tables grant clients **no** table privileges; everything goes through
  `SECURITY DEFINER` functions with `set search_path = ''`, which check the caller (`auth.uid()`), their role and the target.
- Functions are revoked from `public`/`anon`/`authenticated` by signature and granted back one by one (grants block at the end of each
  migration). Internal helpers and service-role functions are not executable by clients (checked by the local verification scripts).
- Platform roles (`platform_staff`: admin, moderator) are granted only by an admin or by SQL; a suspended staff member loses all powers;
  refused staff calls are logged as security events (Phase 9).
- Restrictions and suspensions are enforced by BEFORE INSERT triggers on the existing write paths, so older functions cannot bypass them.
- Rate limits (`chat_limits` + `_check_rate`, advisory-locked) cover messages, reports, friend requests, rooms, events, appeals, staff
  actions, analytics batches and error reports.
- History tables (`moderation_actions`, `admin_audit_log`) are immutable; the only UPDATE allowed is nulling the person/report links when
  an account or report is deleted, so deletion anonymises history instead of failing.

## 3. Account deletion (App Store 5.1.1(v), Google Play)
In the app: Settings → Privacy → Delete account. The person reads what is deleted and what stays, types their username and confirms.

| Step | Where | What |
| --- | --- | --- |
| 1 | `account-delete` Edge Function | takes the user id from the caller's session (`/auth/v1/user`), never from the request body |
| 2 | `account_delete_begin` (service role only) | checks the typed username, max 5 attempts per hour, records the request; hands groups and communities to the longest-standing admin/moderator/member (or closes them), closes hosted rooms, blanks the person's messages for everyone, lists their files |
| 3 | Storage API | removes the person's avatar, cover and chat uploads (only from the six user buckets; no `..`) |
| 4 | Auth admin API | deletes the auth user; every table cascades or sets null (verified locally: no row points at the deleted id afterwards) |
| 5 | `account_delete_finish` | records `completed` only if the auth user is really gone, else `failed`; the person can retry |

What stays, without the person's id: reports they filed and moderation decisions (so cases stay reviewable), the deletion record for 365 days.
Verified: `supabase/verification/local_release_phase10.py` (database steps, cascade, anonymisation, retry) and 11 handler tests with a fake
Supabase (`src/features/account/__tests__/accountDeleteFunction.test.ts`). **Not verified on the live project** (it is applied after merge).

## 4. Network and app
- All traffic is HTTPS to Supabase; the start-up check flags `http://` and local addresses outside development.
- Realtime topics for chat are private and only a hint (Phase 5); 3D movement is validated on receive (Phase 4).
- Deep links: Supabase email links use PKCE; sessions are stored in SecureStore (`src/services/supabase/secureStorage.ts`).
- iOS export compliance: `ITSAppUsesNonExemptEncryption = false` (only standard HTTPS/TLS from the OS).

## 5. Open items
- Verify on the live project that the migration role can set `auth.users.banned_until` and delete from `auth.sessions` (Phase 9 suspension).
- Leaked-password protection and MFA are Supabase Auth settings: check them in the dashboard (Free plan limits apply).
- Native crash reporting and certificate pinning need a development build; not done.
- A dependency audit is not in CI. `npm audit --omit=dev` (2026-12-18) reports 6 moderate advisories in transitive dependencies
  (`css-what`, `minimatch`); the offered fix is `npm audit fix --force` with breaking upgrades, so it needs a triage decision and a phone test.
