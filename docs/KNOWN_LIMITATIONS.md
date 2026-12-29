# Known limitations (updated 2026-12-28)

Honest list of what is not done, not verified, or deliberately limited. Keep it current: remove a line only when it is really solved.

## Not verified
- **No systematic test on a phone.** The owner opens the app in Expo Go and reports what they see, but no feature went through a written test plan, so nothing is `DEVICE_TESTED`.
- **Behaviour on the live database.** All 93 migrations are applied by `deploy.yml` (last one 2026-12-28), but many features were checked only on a
  local Postgres, not by a run against the live project. Work sessions usually have no direct access to it.
- The `account-delete` Edge Function is tested with a fake Supabase (11 tests), not against the real Auth and Storage APIs.
- Supabase Auth: whether the migration role can set `auth.users.banned_until` and delete from `auth.sessions` (Phase 9 suspension).
- No live multi-user run of moderation flows; rooms with more than 3 real users were never tested.
- 3D on phones: only a few live `perf_sample` frame-rate readings exist (an iPhone 14 Pro in the wedding hall: 44-57 frames per second with freezes, then the app restarted; fixed on 2026-12-28,
  not tried on the phone again: `PROJECT_PROGRESS.md` 10gz). Memory and battery were never measured on a phone; other measurements come from desktop Chromium (`docs/GAME-PERFORMANCE.md`).
- Two avatars on one profile (`docs/PROFILE-PAIRS.md`): drawn only in desktop Chromium, never on a phone; no holding hands or arm around the shoulder (no such movements).
- The wedding ceremony with movements for two (`docs/PLACES.md` §7): seen only in desktop Chromium, never on a phone. The licence of its salsa and arm-in-arm movements (CMU Motion Capture) is known from other sites only; read CMU's own page before a store release.
- Balon Savaşı (`docs/BALLOONS.md`): seen only in desktop Chromium, never on a phone; one arena and one way to play.
- Voice chat: the server is live and connected (`https://socialhub-voice.aliq0330.workers.dev/status`), but sound through the real Cloudflare SFU was never heard on a phone (`docs/VOICE.md` §8).

## Not built
- Native crash reporting (crashes outside JavaScript) and certificate pinning: need a development build with native modules.
- Most analytics call sites (`sign_in`, `room_join`, `message_send`, ...) are declared in the schema but not yet sent.
- Staff screens for analytics and client errors: the SQL functions exist (`admin_analytics_summary`, `admin_client_errors`); read them from
  the SQL editor for now.
- A web page for account-deletion requests (Google Play asks for one in addition to the in-app button).
- Terms and privacy texts are in the app (`/terms`, `/privacy-text`), but as a draft: no lawyer read them, and the operator's name and contact address are missing. There is no support address.
- Store builds and submissions; no Apple/Google accounts are connected to this repository.
- A report button for a game room itself (the service supports it; the people in it and conversations can be reported).
- Video calls: interface only (`src/features/video`).
- Voice in Expo Go: WebRTC is native code, so voice needs our own build (on iPhone a paid Apple developer account) or the web version.
- Push notifications: only the in-app inbox exists.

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
- **Android builds of our own show the bodies of the avatars black** (emulator, 2026-12-28; the web build of the same code shows skin). Probable cause, not proven yet: pictures bundled with plain `require` get an address under `file:///android_res/` in such a build, which expo-gl cannot read; what travels in packs (venues, clothes) is right. Expo Go downloads them as files. To be solved before the first store build (put the pictures of the bodies into a pack too).
- **Android builds of our own (not Expo Go) close at every 3D screen** as long as R8 shrinking is on (template default `android.enableMinifyInReleaseBuilds=true`; seen on the emulator 2026-12-28). Before the first store build: switch it off or keep `expo.modules.gl.**` with `expo-build-properties`.
- `npx expo install --check` (2026-12-28): six packages are behind the SDK's recommendation (`expo` 58.1.2 vs ~58.1.5, `expo-router` 58.0.35 vs ~58.1.2,
  `expo-linking` 58.0.17 vs ~58.0.18, `expo-splash-screen` 58.0.15 vs ~58.0.16, `react-native` 0.88.1 vs 0.88.2, `react-native-worklets` 0.13.0 vs 0.13.3).
  Updating changes native code and needs a phone test. CI reports it without failing.
- `npm audit --omit=dev` (2026-12-28): 9 advisories (2 high, 7 moderate), all in packages other packages bring in (`domutils`, `css-what`, `minimatch`, `node-forge`).
  **Never run `npm audit fix --force`:** it would move Expo back to version 52. `node-forge` alone has a normal fix.
- ESLint: 733 warnings (React Compiler rules, unused variables) in existing code; 0 errors in CI. Without `npm ci --prefix server/voice` one import in `tools/voice/sfu.mjs` is reported as unresolved.
- Supabase Free plan: projects pause when idle, quotas apply.
