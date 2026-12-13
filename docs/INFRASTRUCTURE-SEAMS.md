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
| Per-feature switch | `src/core/modules/ModuleGate.tsx` (uses the module id) |

How it behaves: the app renders at once; at start-up and whenever it returns to the foreground (at most once a minute) it calls `public.app_gate()`.
- **Fails open.** No network, a timeout (5 s), a missing function (migration not applied) or a malformed answer: the app runs normally. A last good answer is cached for offline starts.
- Only a well-formed `maintenance: true`, or a well-formed `min_version` above the running app version, blocks the app.
- A module id in `disabled_features` makes that module's screens show "temporarily unavailable". **Only modules whose screens use `withModuleGate` can be switched off:**
  account, chat, communities, discovery, events, games (all its screens, solo games included), social, venues, voice, world.
  avatar (3D creator screen; its profile cards and the automatic first-time redirect to the creator also stop), friends (both screens and its cards on the profile and public profile) and rewards (profile card, via `withSectionGate`: the card is left out, the screen around it keeps working) are switchable too. **notifications and moderation have no screens of their own yet** (only services and types), so there is nothing to switch off for them today; wrap their screens with `withModuleGate` when they get any. Note: switching `friends` off does NOT switch off `chat` (the screen switch does not follow module dependencies).
- The version compared is the **store (native) version** (`app.json` `version`, today 0.1.0). An `eas update` does not change it, so the gate is for retiring old store builds, not for OTA bundles.

Change it with SQL (Supabase SQL editor, or the documented API path in `CLAUDE.md`). Examples:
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
- `moveIntervalForRoomSize` (`engine/sync.ts`): rooms up to 25 players keep 80 ms (12.5 Hz); 26-40 send every 100 ms; above 40 every 125 ms. Wired in `WorldEngine` on every presence change, unless a caller fixed `sync` explicitly.
  **This is a behaviour change for rooms above 25 players only.** The thresholds are a first guess from the load model in `docs/REALTIME-SYNC.md`, not measured; tune them from real numbers.
- Not built yet: the Cloudflare relay itself, a ticket endpoint, a proximity filter.

## 4. Error reporting
`src/core/diagnostics/errorReporter.ts`: `reportError(error, {source, fatal, tags})`, `setErrorSink(sink)`, `scrubText`.
No service is installed, so nothing leaves the phone today. The global JS error handler already calls `reportError`. To add Sentry (or another): install the SDK with
`npx expo install`, create the sink in one file (`capture(report)` -> the SDK), call `setErrorSink(...)` at start-up, read the DSN from `EXPO_PUBLIC_ERROR_REPORTING_DSN`.
Built in for any service: scrubbing of e-mail addresses, tokens, API keys and secrets in URLs; one report per identical error per 30 s; at most 20 per minute (a fatal error always passes).
Not built yet: a React error boundary per route, unhandled promise rejections, the Sentry sink.

## What this does NOT do
No Cloudflare, CDN, voice provider or Sentry account exists. These seams only make adding them cheap. Hosted-service limits and prices were not measured.
