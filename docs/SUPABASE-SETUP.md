# Supabase setup

SocialHub talks to Supabase only through the **public** URL and **publishable (anon)** key.
Without them the app starts in an honest "no backend" state (see below); nothing is faked.

## 1. Create the project

1. Create a Supabase project (free tier is fine).
2. **Project Settings → API**: copy the *Project URL* and the *publishable / anon* key.
3. Never copy the `service_role` / secret key into the app, `.env`, or the repository.

## 2. Environment variables

```bash
cp .env.example .env     # .env is git-ignored
```

```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<publishable key>
```

`EXPO_PUBLIC_*` values are bundled into the app and readable by anyone: only public values belong
here. For EAS builds/updates set the same two variables in the EAS environment (not in git).
Restart Metro with `npx expo start --clear` after changing them.

## 3. Database

Apply, in order, in the Supabase SQL editor (or with the CLI):

1. `supabase/migrations/20260101000000_create_profiles.sql` (baseline)
2. `supabase/migrations/20260210000000_phase2_auth_profiles.sql`

Both are idempotent (safe to run twice). The second one creates/updates:

| Object | Purpose |
| --- | --- |
| `profiles` (extended) | username (unique, normalised, reserved names blocked), display name, bio, avatar/cover URL, timestamps, check constraints |
| `user_settings` | theme, language, notification preferences (safe defaults) |
| `user_privacy_settings` | profile visibility, online status, friend requests, messages (restrictive defaults) |
| `handle_new_user()` trigger | creates profile + settings rows when someone signs up |
| `username_available()` | availability check callable by the app |
| Storage buckets `avatars`, `profile-covers` | public read, writes only inside `<user id>/` |

RLS is enabled on every table, with one policy per operation. Rollback: `supabase/rollback/`.

> The project has "Grant API access automatically" off, so the migration grants explicitly,
> column by column where it matters. Keep that setting off.

## 4. Auth settings (Dashboard → Authentication)

- **Providers → Email**: enabled; *Confirm email* on.
- **URL Configuration → Redirect URLs**: add `socialhub://**` and, for Expo Go, `exp://**`
  (the exact Expo Go URL is printed by `Linking.createURL('auth-callback')`).
  Set *Site URL* to `socialhub://`.
- The app uses the **PKCE** flow. Verification and reset arrive as **links**, not codes.

### Email limits on the free tier

- The built-in sender allows about **2 emails per hour** per project.
- The built-in sender only delivers to **members of your Supabase organisation**.
- Email templates cannot be edited without a custom SMTP server.

For real users, configure custom SMTP (Authentication → SMTP Settings) before launch.
Until then, test with an address that belongs to your organisation and avoid repeated attempts.

## 5. Google and Apple sign-in (not enabled)

The code path exists (`AuthService.signInWithProvider`) but returns `provider_not_configured`.
The buttons say "prepared, not set up". To enable later:

- **Google**: create OAuth client IDs (Google Cloud), add the Web client ID/secret under
  Authentication → Providers → Google, add the redirect above, and use a native Google sign-in flow
  or `signInWithOAuth` with `expo-web-browser`. Needs a development build for native flows.
- **Apple**: needs an Apple Developer account, Services ID and key; native flow via
  `expo-apple-authentication`, which also requires a development build (not Expo Go).

## 6. What the app does when something is missing

| Situation | Behaviour |
| --- | --- |
| No URL / key | Welcome screen explains "No backend connected". Sign up / sign in are unavailable. An explicit, labelled **demo mode** (in-memory sample profile) can be entered. |
| Offline | Auth and profile actions show a network error; nothing reports success. |
| Wrong password | "Incorrect email or password." |
| Email not verified | Prompts to verify; resend is available (with a cooldown). |

## 7. Verifying the setup

The `docs/PHASE-2-AUTH-PROFILES.md` verification section lists the checks that were run against a
real project (RLS isolation, storage folder policy, defaults, username rules).
