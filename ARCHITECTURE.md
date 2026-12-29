# Architecture

SocialHub uses a **hybrid modular architecture**: a thin app shell plus independent feature
modules that plug into it through a registry.

```
app/                 Expo Router: routing ONLY (re-exports screens)
src/core/            App shell: module registry, theme, navigation, config, shell screens
src/features/        15 independent feature modules
src/shared/          Reusable, feature-agnostic UI components, hooks and utils
src/services/        Infrastructure clients (Supabase, TanStack Query client)
src/store/           Global client state (Zustand)
supabase/migrations/ SQL migrations
assets/              Icons and images
```

## Dependency rules

```
app  ->  core, features
features  ->  core/modules, core/theme, core/config, shared, services, store
core  ->  shared, services, store      (and src/features, in ONE place: core/bootstrap.ts)
shared  ->  core/theme                 (and nothing else in core)
services / store  ->  core/config
```

- A feature **never imports another feature's internals**. If it needs something from another
  feature, it imports from that feature's `index.ts` and declares the dependency in its manifest.
  Prefer *contributions* (below), which need no import at all.
- `shared` has no business logic and no knowledge of any feature.
- **Route files contain no business logic.** They re-export a screen
  (`export { EventsScreen as default } from '@/features'`) or, at most, read route params
  and pass them as props (`app/room/[id].tsx`).

## The app shell and contributions

The shell does not know which features exist. Features **contribute** UI into named slots:

| Slot | Rendered by | Example |
| --- | --- | --- |
| `homeSections` | Home tab | Active rooms (voice), Upcoming events (events) |
| `profileSections` | Profile tab | Profile card (account), Avatar card (avatar), Rewards (rewards), Friends (friends) |
| `settingsSections` | Settings screen | Account, Notifications (account) |

A module is registered with `{ manifest, contributions }`. The Home tab calls
`useContributions('homeSections')`, which returns only contributions from **available** modules,
sorted by `order`. Switch the Events module off (staff panel) and its Home section disappears,
with no `if` anywhere in Home.

**Auth guard.** `app/_layout.tsx` reads the auth state and uses `Stack.Protected`: app screens only when signed in (or in demo mode), the `(auth)` group only when signed out, `reset-password` only during password recovery. A loading screen is shown until the stored session is known. Every route must be declared inside a guard. See [docs/PHASE-2-AUTH-PROFILES.md](docs/PHASE-2-AUTH-PROFILES.md).

Screens reached by navigation are exported through `withModuleGate(id, Screen)`. If the module is
disabled or a dependency is missing, the route shows a "Module unavailable" state instead of crashing.

## Module registry

`src/core/modules/registry.ts` is pure TypeScript (no React), unit-tested in Node. It supports
registering modules, enabling/disabling (with dependency checks and optional cascade), metadata,
dependency resolution, validation (missing dependencies, cycles) and availability checks.
React binds to it with `useSyncExternalStore` (`src/core/modules/hooks.ts`).
See [MODULES.md](MODULES.md).

Modules are switched for everybody by an admin in the staff panel (`/admin/features`); `core/bootstrap.ts` hands the
switches of the remote gate to the registry (docs/INFRASTRUCTURE-SEAMS.md §1). People have no switches of their own.

## Design system

- **Tokens** (`src/core/theme/tokens.ts`): spacing (4pt grid), radius, typography scale, layout constants.
- **Colour roles** (`colors.ts`): semantic names (`background`, `surface`, `surfaceSecondary`,
  `primary`, `text`, `textSecondary`, ...). Dark palette is the default
  (`#0B0F14 / #141B23 / #1B2530 / #39D6A0 / #F5F7FA / #91A0AE`).
- **Themes** (`theme.ts`): `darkTheme` and `lightTheme` are just two palettes over the same tokens.
- Components never use raw hex values. They call `useTheme()` or `useStyles(createStyles)` and
  reference roles. **A new theme is a new palette object; no component changes.** The light theme
  is shipped as a preview to prove this (*Settings → Appearance*).
- Safe areas: `SafeAreaProvider` at the root, `Screen` applies the top inset for tab screens
  (no native header) and the tab bar applies the bottom inset.

## Data flow

```
Screen -> hook (TanStack Query) -> service (interface) -> data source
```

- Each feature defines a service **interface**. The real implementation runs on Supabase and Cloudflare; several modules also have a **mock** one,
  used only in demo mode (no Supabase project or no account).
- Hooks use `useQuery` with per-feature query keys; `QueryBoundary` renders loading / error (with retry) / empty states.
- Screens that show mock data render a `DemoDataNotice`. Create/join/send actions that would need a
  backend are visibly disabled ("Soon"); nothing pretends to persist.
- The choice between real and mock is made in one place per module (`services/index.ts`); the two are never mixed.

## Supabase

`src/services/supabase/client.ts` creates the client only when both
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are valid; otherwise `supabase` is
`null` and `getSupabase()` throws a descriptive `SupabaseNotConfiguredError`. `core/config/env.ts`
also rejects service-role/secret keys (`sb_secret_...` or a JWT with `role: service_role`).

## Avatars and social graph

`avatar` is the 3D avatar (since 2026-12-10 the only avatar): `creator3d/engine` (pure, unit-tested settings document, sliders,
wardrobe rules), `creator3d/runtime` (Three.js rig: base GLB, morphs, items, clips), `creator3d/services` (Supabase
`avatars.creator_config` and an in-memory demo), and the UI (creator screen, live 3D view on profiles). Other modules use
`createAvatarRig` and the settings through `index.ts` / `public.ts` (the 3D rooms draw every player with it). The Phase 3 2D avatar
(SVG renderer, catalogue, saved looks) was removed. See `docs/AVATAR-CREATOR.md`.
`friends` follows the same split, and every relationship change is a database function (`docs/FRIENDSHIP-SYSTEM.md`).

## Virtual Venue Engine

> **Since 2026-12-28** the app no longer builds simulated venue rooms and the old venue screens are gone. `venues` keeps the registry of venue types and this
> tested engine; the rooms people enter are real and live in `world` (next section). The in-memory backend below is used by tests only.

`src/features/venues` runs shared virtual places (wedding office, courtroom, concert arena, cinema, nightclub,
cafe, restaurant, park, stadium and any custom venue). It is built in layers so the rules do not depend on the
UI, the network or a renderer:

```
screens / components (React Native)
        |   hooks (TanStack Query)
        v
services/  ->  VenueRoomService, VenuePresenceService   (ports)
        |        mock/      in-memory backend (tests)
        |        realtime/  Supabase Realtime stub (throws NotImplemented)
        v
engine/ (pure TS)  venue-core  venue-registry  venue-room  venue-presence
                   venue-participants  venue-interactions  venue-types
```

- **Definitions are data.** A `VenueDefinition` lists roles (rank, permissions, max count), zones (capacity,
  allowed roles), interactions (permission, cooldown), optional phases (a small state machine), a settings schema,
  features (text chat, voice, video) and visual hints. One engine runs all of them.
- **`VenueRoom` is the rules.** It owns capacity, join/leave, roles, permissions, moderation (mute, kick, ban,
  lock, close), host succession, phases, interactions and an event log. Operations return `Result<T>` with an error
  code instead of throwing. Time and ids are injected (`VenueRuntime`), which keeps tests deterministic.
- **Permissions.** `evaluatePermission` checks, in order: in the room, room open, role grants it, not muted, phase allows it.
  Client-side checks only improve UX. **Production must enforce the same rules on the server** (Postgres RLS / Edge Functions).
- **Presence.** `PresenceTracker` derives `active / idle / away / disconnected` from heartbeats; the UI sends one every 20 s.
- **Realtime-ready.** `VenueRealtimeTransport` and the service ports describe what Supabase Realtime must provide
  (channel per room, presence, broadcast of `VenueEvent`s). Real rooms do not use this port; they go through `world`.
- **Honest data.** Every room view carries `dataSource: { source: 'mock', simulated: true }`; simulated participants
  are flagged and the UI shows "Simulated" next to counts. Nothing pretends to be live.
- **Chat, users, permissions are not duplicated.** A room stores only a reference to a channel created through the
  `chat` module (`RoomChatPort`). Identity comes from the existing app user.
- **3D readiness.** The engine produces a renderer-independent `SceneModel` (zones, slots, avatar anchors). A renderer is
  registered by id (`rendererRegistry`); `placeholder-2d` ships today and a React Three Fiber renderer can be registered
  later with no change to engine or screens. `VenueMediaPort` is the future audio/video seam.
- **Module integration.** `venues` is a normal feature module: a manifest, a Home section, gated screens, and the
  `venues.definitions` extension point. Venues can require other modules (`modules.requires`) and are shown as
  unavailable while they are off.

## Realtime virtual world

`src/features/world` is the real multiplayer layer on top of `venues` (which stays the rules/mock layer). A pure-TS engine
(`engine/`: layouts, movement, interpolation, sync, connection state machine, interactions, `WorldEngine`) talks only to two
ports, `WorldTransport` and `WorldRoomService`. Two implementations exist and are never mixed: **Supabase**
(`services/supabase/`: SECURITY DEFINER RPCs, private Realtime channel per room, Presence, Broadcast for movement/emotes,
Postgres Changes for chat) and **mock** (loopback hub, bots, labelled "Demo"). `services/index.ts` is the only place that picks.
Rendering goes through `rendering/rendererRegistry`: a Three.js 3D view on expo-gl (the only renderer since 2026-12-10: every player is drawn with their own 3D avatar, venues from primitives; desktop-browser verified only; the 2D map was removed). Voice is the `voice` module (`docs/VOICE.md`); there is no video.
See `docs/PHASE-4-REALTIME-WORLD.md`, `MULTIPLAYER-ARCHITECTURE.md`, `ROOM-LIFECYCLE.md`, `REALTIME-SYNC.md`, `MOBILE-3D-PERFORMANCE.md`.

## Real-time voice and video

Voice chat exists in every game room since 2026-12-25 (`docs/VOICE.md`): Cloudflare Realtime SFU for the sound, a Worker with one object per room
(`server/voice/`) that decides who hears whom, `react-native-webrtc` in our own builds and the browser's WebRTC on the web. Expo Go cannot run WebRTC, so the
button is hidden there. The voice *rooms* screens and `video` are still interfaces only (`requires.nativeBuild: true`).
