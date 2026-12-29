# Development

## Setup

```bash
npm install
npx expo start          # then scan the QR code with Expo Go
```

Requirements: Node.js 20+, npm, and the Expo Go app (SDK 58) on your phone.

## Daily workflow

```bash
npm run typecheck       # strict TypeScript, must be clean
npm test                # module registry unit tests
npm run doctor          # expo-doctor
npx expo install --check   # dependency versions match the SDK
```

Install native-capable packages with `npx expo install <pkg>` (never plain `npm install`) so versions
match the SDK. Prefer Expo modules that ship inside Expo Go. Anything needing custom native code
(WebRTC, push notifications) requires a development build and belongs to a later phase.

## Conventions

- TypeScript strict, plus `noUncheckedIndexedAccess`. No `any`.
- Import alias `@/*` -> `src/*`.
- No business logic in `app/`. Route files are one-line re-exports.
- Styles: `useStyles(createStyles)` with a module-level `createStyles(theme)` factory. No raw hex.
- Data: `screen -> hook -> service interface`. Query keys live next to each feature's hooks.
- Honesty: mock data shows a `DemoDataNotice`; unimplemented actions are visibly disabled.
- Environment variables: only `EXPO_PUBLIC_*`, only public values. Never a service-role key.

## Adding a completely new feature module

Example: a `polls` module. **No existing feature's code is modified.**
The only existing files touched are the registration list and (optionally) the route table.

1. **Scaffold the folder**

   ```bash
   mkdir -p src/features/polls/{components,screens,hooks,services,types}
   ```

2. **`src/features/polls/manifest.ts`**: metadata only

   ```ts
   import type { ModuleManifest } from '@/core/modules';

   export const manifest: ModuleManifest = {
     id: 'polls',
     name: 'Polls',
     description: 'Create and vote in polls.',
     version: '0.1.0',
     category: 'social',
     status: 'preview',
     icon: 'bar-chart-outline',
     dependencies: ['social'],   // modules it needs; empty if none
     defaultEnabled: true,
   };
   ```

3. **Types, service interface (+ mock), hook** in `types/`, `services/`, `hooks/`
   (copy the pattern of `src/features/games/`).

4. **UI**: a component for each place it appears, and a screen if it has its own page, built from `@/shared/components`.

5. **`src/features/polls/index.ts`**: the module's public API

   ```ts
   import { withModuleGate, type FeatureModule } from '@/core/modules';

   import { PollsSection } from './components/PollsSection';
   import { manifest } from './manifest';
   import { PollsScreen as PollsScreenBase } from './screens/PollsScreen';

   export const pollsModule: FeatureModule = {
     manifest,
     contributions: {
       // Appears on Home automatically while the module is available.
       homeSections: [{ id: 'polls.latest', order: 45, component: PollsSection }],
     },
   };

   export const PollsScreen = withModuleGate(manifest.id, PollsScreenBase);
   ```

6. **Register it** in `src/features/index.ts`: one import and one array entry. This is the only
   shared file that lists features.

   ```ts
   import { pollsModule } from './polls';
   // ...
   export const featureModules = [ /* existing */, pollsModule ];
   export { PollsScreen } from './polls';
   ```

7. **Only if it has its own page**: add a route and a path.

   ```ts
   // app/polls.tsx
   export { PollsScreen as default } from '@/features';
   ```

   Add `polls: '/polls'` to `ROUTES` in `src/core/config/routes.ts`, and an optional
   `<Stack.Screen name="polls" options={{ title: 'Polls' }} />` in `app/_layout.tsx` for a custom header title.

8. **Verify**: `npm run typecheck`, `npm test`, start the app, and check the staff panel, *Özellikler* (`/admin/features`).
   The new module appears there, can be switched off with everything that needs it, and its Home section
   shows/hides accordingly.

Existing modules gain nothing and lose nothing: Home and Profile render whatever contributions the
registry reports, and the staff panel lists whatever manifests are registered.

## Going from mock to Supabase (per module)

1. Add a migration under `supabase/migrations/` (enable RLS on every table).
2. Implement the module's service interface with `getSupabase()` from `@/services`.
3. Switch the exported `xService` constant to the Supabase implementation (optionally choose by `isSupabaseConfigured`).
4. Remove the module's `DemoDataNotice`.

## Troubleshooting

- *"Incompatible SDK version" in Expo Go*: update Expo Go from the App Store.
- *QR code does not connect*: same Wi-Fi? Otherwise `npx expo start --tunnel`.
- *Stale bundle after changing `.env`*: `npx expo start --clear`.
- *Metro cache oddities*: `npx expo start --clear`.
