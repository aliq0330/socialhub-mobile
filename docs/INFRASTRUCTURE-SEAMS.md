# Infrastructure seams (2026-12-13)

Purpose: change a service later (CDN, realtime relay, error monitoring) or stop a bad release **without rewriting features**.
Each seam below is small on purpose. None of them changes how the app behaves today; they only give the future change one place to happen.
Background and tier-by-tier plan: `docs/SCALING-ARCHITECTURE.md`. Rule: `RULES.md` A.13.

Status labels (RULES.md A.8): all four are `CODE_COMPLETE` (unit-tested, typecheck clean). The database part is also verified on a local
throwaway Postgres (24 checks) and, after the merge, on the real project (see `PROJECT_PROGRESS.md` section 10ar). **Nothing here was run on a phone.**

## 1. Remote gate: minimum version, maintenance, feature kill switches
| Piece | Where |
| --- | --- |
| Table + function | `supabase/migrations/20261216000000_app_gate.sql` (rollback in `supabase/rollback/`, local check `supabase/verification/local_app_gate.py`) |
| Pure rules | `src/core/appGate/engine.ts` (tests in `__tests__/engine.test.ts`) |
| Fetch + cache + screens | `src/core/appGate/{store.ts,AppGateScreen.tsx}`, mounted in `app/_layout.tsx` |
| Per-feature switch | `src/core/modules/ModuleGate.tsx` (uses the module id), `src/features/games/hooks/offered.tsx` (single games) |
| Staff panel | `/admin/features` and `/admin/games` (`src/features/moderation/screens/admin/AdminFeaturesScreen.tsx`); functions and the refusal of closed games in `supabase/migrations/20270306000000_feature_switches.sql` (rollback, `local_feature_switches.py`) |

How it behaves: the app renders at once; at start-up and whenever it returns to the foreground (at most once a minute) it calls `public.app_gate()`.
- **Fails open.** No network, a timeout (5 s), a missing function (migration not applied) or a malformed answer: the app runs normally. A last good answer is cached for offline starts.
- Only a well-formed `maintenance: true`, or a well-formed `min_version` above the running app version, blocks the app.
- A module id in `disabled_features` makes that module's screens show "temporarily unavailable". **Every module can be switched off (since 2026-12-29).** A switched-off module also closes what needs it: a module counts as closed when one of its `dependencies` is closed
  (`useIsModuleAvailable`), and its screens, tabs, sections, venue contents and settings rows go with it.
  `account` and `moderation` cannot be switched off in the staff panel: without them nobody could switch anything on again. A test (`src/core/__tests__/moduleDependencies.test.ts`) fails when a module uses another one without naming it in its manifest: `dependencies` when it cannot live without it, `optionalDependencies` otherwise.
- The version compared is the **store (native) version** (`app.json` `version`, today 0.1.0). An `eas update` does not change it, so the gate is for retiring old store builds, not for OTA bundles.

### The staff panel (since 2026-12-29)
**Yönetim > Özellikler** (`/admin/features`) has the switches, for everybody at once; the people's own switches in Settings are gone (that page is now "Gelişmiş": 3D quality, usage data, version). Moderators see it, only
an admin changes it (`admin_features`, `admin_set_feature`, `admin_set_game`; every change is in the audit log as `feature_switch` / `game_switch`, a refused try is a security event).
- Closing a section first lists what falls with it (`moduleRegistry.getAllDependents`) and takes a note of up to 200 characters that the closed page shows instead of its usual sentence.
- **Quick match has a page of its own** (`/admin/match`): numbers per game and the waiting times of the halls, `docs/GAME-HALLS.md`.
- **Every game is a part of the games module with three states** (`/admin/games`): *open*, *staff only* (moderators and admins see it and open rooms, and may ask others into them, to try it), *closed*. A game that is not open to somebody leaves
  their lists, search, group picker, store, missions, solo page and venue tables; its pages show the closed page. The panel names no game: games hands over its list through the extension `moderation.featureParts`.
- **The server refuses as well** (`_game_open`, triggers on `game_rooms` and `game_matchmaking_queue`, error `game_closed`): no new room, search or rematch, also from an older app; `game_catalog()` leaves the game out. On closing, waiting rooms are
  cancelled and searches ended; running matches are played to their end. Goods, chips and history stay.
- In the row: `games: {"<id>": "staff"|"off"}`, `notes: {"<module>"|"game:<id>": "..."}`; `app_gate()` adds `staff: true` for the staff. All of it fails open.
- What it cannot do: an app of before this change still offers a closed game against the computer (it needs no server), and the old direct Okey server (`/okey`, for apps of before Okey joined the shared rooms) does not ask.
- Tried with two browsers and a real database: `tools/live/switches.mjs` (not on a phone).

### With SQL
Maintenance, minimum version and store addresses are changed with SQL only (Supabase SQL editor, or the documented API path in `CLAUDE.md`). Examples:
```sql
-- maintenance on / off
update public.app_config set value = jsonb_set(value, '{maintenance}', 'true'),  updated_at = now() where key = 'app_gate';
update public.app_config set value = jsonb_set(value, '{maintenance}', 'false'), updated_at = now() where key = 'app_gate';
-- switch a feature off (module ids: games, world, chat, ...) / back on
update public.app_config set value = jsonb_set(value, '{disabled_features}', '["games"]'), updated_at = now() where key = 'app_gate';
update public.app_config set value = jsonb_set(value, '{disabled_features}', '[]'),        updated_at = now() where key = 'app_gate';
-- retire old iPhone builds (ONLY after the new build is live in the App Store)
update public.app_config set value = jsonb_set(value, '{min_version,ios}', '"1.1.0"'), updated_at = now() where key = 'app_gate';
-- where the Update button goes
update public.app_config set value = jsonb_set(value, '{store_url,ios}', '"https://apps.apple.com/app/id0000000000"'), updated_at = now() where key = 'app_gate';
```
Danger: a `min_version` higher than any live build locks everyone out, with no in-app way back (fix it by SQL). Maintenance is the same switch for all.
Expo Go reports the app's `version` from `app.json`, so a test with `min_version` above it shows the update screen in Expo Go too.

## 2. Public file addresses
`src/core/assets/publicUrl.ts`: `publicAssetUrl(bases, bucket, path)` and `assetPathFromUrl(bases, bucket, url)`.
Today the result is the same Supabase Storage address as before (the existing profile-photo tests still pass). Setting `EXPO_PUBLIC_ASSET_BASE_URL`
(https only, `<base>/<bucket>/<path>`) points every NEW address at a CDN or object store; old Supabase addresses are still recognised for deletes.
The profile-photo service is the only public-file user today (chat files are private, signed URLs). New public files go through this module.
Not built yet: a download cache and a versioned asset manifest for models/games (see the "download later" discussion in `PROJECT_PROGRESS.md` 10ar).

## 3. Realtime transport choice and send rate
- `src/features/world/services/transportProvider.ts`: `EXPO_PUBLIC_MOVEMENT_PROVIDER` picks the transport. Only `supabase` exists; an unknown name falls back to it with a console warning.
  Adding a Cloudflare (or other) relay later = its id in `MOVEMENT_PROVIDERS`, a factory in `services/index.ts`, a `WorldTransport` implementation and tests. The engine is untouched.
- `moveIntervalForRoomSize` is gone since 2026-12-28: every room sends four times a second (`docs/REALTIME-SYNC.md`).
- Not built yet: the Cloudflare relay itself, a ticket endpoint, a proximity filter.

## 4. Error reporting
`src/core/diagnostics/errorReporter.ts`: `reportError(error, {source, fatal, tags})`, `setErrorSink(sink)`, `scrubText`.
No service is installed, so nothing leaves the phone today. The global JS error handler already calls `reportError`. To add Sentry (or another): install the SDK with
`npx expo install`, create the sink in one file (`capture(report)` -> the SDK), call `setErrorSink(...)` at start-up, read the DSN from `EXPO_PUBLIC_ERROR_REPORTING_DSN`.
Built in for any service: scrubbing of e-mail addresses, tokens, API keys and secrets in URLs; one report per identical error per 30 s; at most 20 per minute (a fatal error always passes).
Not built yet: a React error boundary per route, unhandled promise rejections, the Sentry sink.

## What this does NOT do
No Cloudflare, CDN, voice provider or Sentry account exists. These seams only make adding them cheap. Hosted-service limits and prices were not measured.
