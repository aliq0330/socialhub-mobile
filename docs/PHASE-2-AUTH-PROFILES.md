# Phase 2: Authentication, identity and profiles

Module: `src/features/account` (locked, requires a backend for real accounts).

## Status labels

`UI_ONLY` screen exists, no data · `MOCK` in-memory demo data · `BACKEND_CONNECTED` verified against a
real Supabase project · `DEVICE_TESTED` exercised on a phone · `PRODUCTION_READY` hardened and launched.

| Feature | Status | Notes |
| --- | --- | --- |
| Email sign up | BACKEND_CONNECTED | Username goes through `user_metadata`; trigger creates profile |
| Email verification (link, PKCE) | BACKEND_CONNECTED | Delivery limited by free-tier SMTP (see setup) |
| Resend verification (cooldown) | BACKEND_CONNECTED | |
| Login / logout | BACKEND_CONNECTED | Wrong password and offline errors mapped |
| Forgot / reset password | BACKEND_CONNECTED | Link opens app, recovery screen, new password |
| Session persistence + refresh | BACKEND_CONNECTED | Chunked `expo-secure-store`, AppState-driven refresh |
| Route guards | BACKEND_CONNECTED | `Stack.Protected`; loading screen before session known |
| Profile read / edit / public view | BACKEND_CONNECTED | RLS owner-only updates |
| Username uniqueness + availability | BACKEND_CONNECTED | DB unique index + `username_available()` |
| Avatar / cover upload | BACKEND_CONNECTED (policies), UI not device-tested | Storage RLS verified; picker needs a phone |
| User settings / privacy settings | BACKEND_CONNECTED | Safe defaults |
| Google / Apple sign-in | UI_ONLY | Prepared only; returns `provider_not_configured` |
| Demo mode (no backend) | MOCK | Clearly labelled, in-memory |
| Venue Engine identity | MOCK | Still uses the demo user, unchanged on purpose |
| Email delivery to arbitrary users | not ready | Needs custom SMTP |

Nothing is `DEVICE_TESTED` or `PRODUCTION_READY` until it has been run on a phone with a real email.

## Architecture

- `AuthController`: plain TS state machine (`loading | signedOut | signedIn | recovery | demo | error`).
  One subscription to the auth service, events before the first session check ignored,
  recovery events collapsed so the wrong screen never flashes, code exchange de-duplicated.
- Services (`authService`, `profileService`, `userSettingsService`, `privacySettingsService`,
  `storageService`) are interfaces with `supabase/` and `mock/` implementations chosen in one
  factory (`services/index.ts`). All return `ServiceResult<T>` with stable error codes.
- Hooks use TanStack Query; screens never touch the Supabase client.
- The shell reads identity from `store/currentUserStore` so `core` does not import features.
  `settingsSections` is a new contribution slot alongside `homeSections` and `profileSections`.
- Routes: `app/(auth)/*` (welcome, sign-up, login, forgot-password, verify-email),
  `reset-password`, `auth-callback`, `edit-profile`, `privacy`, `user/[username]`.

## Security

- Only URL + publishable key in the app; service_role/secret never. `.env` is git-ignored.
- Tokens stored in SecureStore (chunked for the 2 KB limit); never logged or returned by services.
- RLS on every table, per operation; column-level grants; `SECURITY DEFINER` helpers use `search_path=''`.
- Storage writes restricted to `<auth.uid()>/…`; client also refuses to delete outside the own folder.
- Error messages are mapped; raw server messages are not shown.

## Tests

`npm test` runs 185 tests (88 earlier + 97 new). The new ones use **fakes** (fake auth client,
in-memory database emulating owner-only update, fake upload transport). They prove how the app
reacts to success, refusal and network failure. They do **not** prove the server's rules.

Server rules were verified separately against the real project with a throwaway script
(58 checks: owner-only update, cannot read other users' settings, reserved/duplicate usernames,
column grants, defaults, storage folder isolation). That script uses a personal access token and
is not committed.

Also run: `tsc --noEmit` clean, `expo-doctor` 20/20, `expo install --check` clean,
`expo export` for iOS and Android succeeds. A web smoke test (react-native-web, temporary) covered
the unconfigured welcome/demo flow and, against the real project, login validation, wrong-password
error and username availability, with no console errors other than the expected 400 response.

## Manual dashboard steps

See [SUPABASE-SETUP.md](SUPABASE-SETUP.md): redirect URLs, confirm-email on, custom SMTP before launch.

## Known limitations

- Real email flow is untested on a device; free-tier SMTP only reaches organisation members, 2/hour.
- Avatar/cover picker UI has not been run on a phone.
- Google/Apple sign-in not implemented.
- Venue Engine still uses the demo identity.
- Language setting is stored but there is only English.
- Notification preferences are stored; nothing sends notifications yet.
