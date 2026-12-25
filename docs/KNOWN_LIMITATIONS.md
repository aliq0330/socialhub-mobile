# Known limitations (2026-12-18, after Phases 9 and 10)

Honest list of what is not done, not verified, or deliberately limited. Keep it current: remove a line only when it is really solved.

## Not verified
- **No physical-device run** of anything in Phases 9 and 10. Nothing is `DEVICE_TESTED`.
- **Phase 9 and 10 migrations are not on the production project yet**: this session cannot reach it ("Your account does not have the
  necessary privileges"). They are verified on a local Postgres (195 + 87 checks) and applied by `deploy.yml` after merge.
- The `account-delete` Edge Function is tested with a fake Supabase (11 tests), not against the real Auth and Storage APIs.
- Supabase Auth: whether the migration role can set `auth.users.banned_until` and delete from `auth.sessions` (Phase 9 suspension).
- No live multi-user run of moderation flows; rooms with more than 3 real users were never tested.
- 3D quality profiles: frame rates per profile and the automatic step-down are unit-tested only.
- CI's new `database` and `export` jobs run for the first time on the Phase 10 pull request.

## Not built
- Native crash reporting (crashes outside JavaScript) and certificate pinning: need a development build with native modules.
- Most analytics call sites (`sign_in`, `room_join`, `message_send`, ...) are declared in the schema but not yet sent.
- Staff screens for analytics and client errors: the SQL functions exist (`admin_analytics_summary`, `admin_client_errors`); read them from
  the SQL editor for now.
- A web page for account-deletion requests (Google Play asks for one in addition to the in-app button).
- Privacy policy and support URLs (the owner must publish them).
- Store builds and submissions; no Apple/Google accounts are connected to this repository.
- Report buttons for game rooms and conversations (the service supports them).
- Voice and video: interface only.

- Chat attachments of the kinds location, contact, poll and event, and a theme song on the info page: need new message types.

## Deliberate limits
- The chat's photo grid needs `expo-media-library`, `expo-image` and `expo-image-manipulator` in the installed app: Expo Go on iPhone has them, Expo Go on Android
  refuses the library, an APK built before 2026-12-23 lacks them; there the panel shows its four buttons without the grid.
- Analytics are accepted only from signed-in sessions (rate-limited per account); events wait on the phone until then.
- Signed-out error reports: max 20 per install and 2,000 per hour in total.
- Lists other than chat use server-capped pages instead of virtualised lists (`docs/PERFORMANCE_REPORT.md` §Lists).
- Photos sent before 2026-12-25 keep their full size, also in lists; only new ones are shrunk and have a small copy (`docs/DATA-USE.md`).
- Automatic 3D quality never raises itself above MEDIUM; HIGH is a manual choice.
- An account deletion blanks the person's messages for everyone and hands their groups/communities to the next admin or member.

- Posts (`docs/SOCIAL-POSTS.md`): the migration, storage policies and upload path were verified only on a local Postgres and with unit tests, not against the live project or on a phone.
- Posts: files of abandoned uploads and of posts removed by staff stay in Storage (Storage objects cannot be deleted from SQL and the storage delete policy only lets the uploader delete).
- Liquid Glass (`docs/LIQUID-GLASS.md`): the native iOS 26+ glass and Android were never run in this project's sessions (only a web build); 3D rooms and HUD buttons are deliberately not glass; Android blur is experimental and off by default.

## Pre-existing
- `npx expo-doctor` / `npx expo install --check`: four patch versions behind the SDK's recommendation (`expo` 58.1.2 vs ~58.1.4,
  `expo-router` 58.0.35 vs ~58.1.1, `react-native` 0.88.1 vs 0.88.2, `react-native-worklets` 0.13.0 vs 0.13.3). Unchanged by Phases 9/10;
  updating changes native code and needs a phone test. CI reports it without failing.
- `npm audit --omit=dev`: 6 moderate advisories in transitive dependencies (`css-what`, `minimatch`); the offered fix is a forced major upgrade.
- ESLint: 160 warnings (React Compiler rules, unused variables) in existing code; 0 errors.
- Supabase Free plan: projects pause when idle, quotas apply.
