# Modules

Every feature in `src/features/<id>/` is a module with the same shape:

```
src/features/<id>/
  components/   UI used by this feature
  screens/      Screens (routes re-export these)
  hooks/        TanStack Query hooks and other React hooks
  services/     Data-access interfaces and implementations (mock today)
  types/        TypeScript types
  manifest.ts   Static metadata (no React, no feature imports)
  index.ts      Public API: the FeatureModule + what other code may import
```

## Manifest

```ts
export const manifest: ModuleManifest = {
  id: 'communities',                 // unique kebab-case id
  name: 'Communities',
  description: '...',
  version: '0.1.0',
  category: 'social',                // social | entertainment | realtime | platform
  status: 'preview',                 // active | preview | planned
  icon: 'people-circle-outline',     // Ionicons name
  dependencies: ['social'],          // REQUIRED modules
  optionalDependencies: ['chat'],    // enhance this module when present
  defaultEnabled: true,
  locked: false,                     // true = can never be disabled
  requires: { backend: true, nativeBuild: false },
};
```

`dependencies` and `optionalDependencies` name **every** module whose public entry points are imported; a test compares them with the code (RULES.md A.14).
Admins switch modules off and on for everybody in the staff panel (`/admin/features`); people have no switches of their own. A module switched off (`docs/INFRASTRUCTURE-SEAMS.md` §1) closes the modules that need it and everything it puts into other screens.

## Registry API (`moduleRegistry`)

| Method | Purpose |
| --- | --- |
| `register(module)` / `registerAll(modules)` | Register. Throws on duplicate or invalid id. |
| `unregister(id)` | Remove. Refused while another module requires it. |
| `enable(id, { cascade? })` | Enable. Fails if a dependency is disabled/missing, unless `cascade` enables it too. |
| `disable(id, { cascade? })` | Disable. Fails for locked modules and while dependents are enabled, unless `cascade`. |
| `isEnabled(id)` | The raw flag. |
| `isAvailable(id)` | Registered **and** enabled **and** all required dependencies (recursively) available. **Use this to gate UI.** |
| `getUnavailableReason(id)` | `not-registered`, `switched-off`, `disabled` or `missing-dependency`. |
| `setSwitchedOff(ids)` / `isSwitchedOff(id)` / `switchedOffBy(id)` | The switches of the staff panel; the last names the switch that closes `id` (its own or that of a module it needs). |
| `getAllDependents(id)` | Everything that falls when `id` is switched off. |
| `getManifest(id)` / `list()` | Metadata. |
| `getDependencies(id)` / `getDependents(id)` / `getOptionalDependencies(id)` | Graph queries. |
| `validate()` | Missing dependencies and cycles. Run in dev at startup. |
| `getLoadOrder()` | Topological order (dependencies first). |
| `getContributions(slot)` | Section contributions from available modules, sorted. |
| `subscribe` / `getSnapshot` | `useSyncExternalStore` binding. |

React helpers (`@/core/modules`): `useIsModuleAvailable(id)`, `ClosedPage`,
`useContributions(slot)`, `ModuleGate`, `withModuleGate(id, Screen)`, `withSectionGate(id, Card)`.

`enable`/`disable` return `{ ok: true, changed }` or `{ ok: false, reason, blockedBy }`; they do not throw.

## The modules

| Module | Status | Requires | Optional | Contributes / provides |
| --- | --- | --- | --- | --- |
| `account` (locked) | active | none | none | Profile: Profile card. Settings: Account, Notifications. Auth screens, Edit profile, Privacy, Public profile. Requires a Supabase backend for real accounts; demo mode otherwise |
| `social` (locked) | preview | none | none | Home: Recent posts. Create tab |
| `friends` | preview | none | none | Profile: Friends |
| `chat` | preview | `friends` | none | Messages tab |
| `bugs` | preview | `account`, `moderation` | none | Floating button on every screen, report sheet, switch in Settings, staff pages `/admin/bugs` and `/admin/bug/[id]` (row through the extension point `moderation.staffRows`). `docs/BUG-REPORTS.md` |
| `communities` | preview | `social` | `chat`, `moderation` | Home: Recommended communities. Communities screen |
| `events` | preview | none | `voice`, `games`, `venues` | Home: Upcoming events. Real events (Supabase): discover, agenda, detail, create/edit, people under `/events`. No backend = "unavailable" note, never demo events. Pure rules in `engine/` |
| `games` | preview | none | `friends`, `notifications`, `chat`, `rewards` | Home: Games (server catalogue). Real multiplayer games (Supabase, server-authoritative): discover, detail, create room, lobby, play (trivia, word chain, memory), results, quick match, leaderboard, history under `/games`. Venue game tables (`VenueGameTables`, used by `world`) and game-room cards in chat (registered on `chat.messageCard`). No backend = "unavailable" note, never demo games. Pure platform engine in `engine/`; every game is one folder `games/<id>/` (own `definition.ts` + `client.ts`, listed once in `games/definitions.ts` and `games/clients.ts`; catalogue and registry are derived, contract test `games/__tests__/contract.test.ts`). See `docs/GAME-ENGINE.md`. **Solo games** (`solo/`, run on the phone alone, no server, offered on the games home in every state): the Subway Game hoverboard time trial under `/games/solo/subway`, see `docs/SUBWAY-GAME.md`; SocialHub Racing practice (nitro/drift arcade racing, 3 circuits, 5 textured car models, licence record `assets/racing/THIRD_PARTY.md`, race sounds through `expo-audio`; deterministic engine in `racing/engine/`, also bundled into the `racing-verify` Edge Function) under `/games/solo/racing`; the multiplayer racing room game (other drivers as ghosts; car and paint chosen in the lobby, `RacingLobby`) is `games/racing/`; its leaderboards per circuit and the race history are under `/games/solo/racing-leaderboard` (`screens/RacingLeaderboardScreen.tsx`), see `docs/RACING-GAME.md` |
| `homes` | preview | `world`, `avatar` | `friends`, `chat` | Profile: My home; public profile: visit; Home: open homes. Plan editor, furniture, visits (`docs/HOMES.md`). Extends the world screen through a world stage |
| `map` | preview | `world`, `venues` | `homes` | The Dünya tab: a 3D map of venues, neighbourhoods, plots and people's homes; the venue list stands in for it (`docs/WORLD-MAP.md`) |
| `voice` | preview | none | none | **Voice chat of all game rooms, venues and groups** (`live/`, `talk/`, `server/voice/`): `docs/VOICE.md` |
| `video` | planned | `chat` | none | `VideoTransport` interface (scaffold) |
| `avatar` | preview | none | none | Profile: 3D avatar card; public profile: live 3D avatar; 3D creator at `/avatar/creator` (required on first sign-in) |
| `rewards` | preview | `account` | `games`, `friends`, `chat` | Profile: Rewards. Real rewards from Supabase (`rewards_me`, `rewards_unlock`): level, XP, coins, daily streak, achievements and the racing reward paints. XP and coins are booked only by SQL from server-verified race results (`docs/RACING-GAME.md` §11) and from the results of every other multiplayer game (trivia, word chain, memory, subway race; `docs/GAME-REWARDS.md`); without a backend or in demo mode it shows demo progress that owns nothing. Pure mirror of the SQL rules in `engine/rewards.ts`; public entry for other modules `public.ts` |
| `notifications` | planned | none | none | Types and service contract (scaffold) |
| `moderation` | preview (locked) | `account` | `friends`, `chat`, `communities`, `rewards` | Phase 9 trust & safety: report sheet (profiles, 3D rooms, communities, events), restriction banner (Home, Settings), Settings → Safety, my reports, muted people, account status + appeals, staff panel (14 screens under `/admin`). No mock: needs Supabase |
| `discovery` | preview | none | `venues`, `events`, `games`, `communities`, `voice` | Explore page (from the top of Home) |
| `venues` | preview | none | `chat`, `avatar`, `friends`, `voice`, `video`, `moderation`, `notifications`, `rewards` | Registry of venue types and the pure venue engine; no screens of its own since 2026-12-28 (rooms are in `world`). Extension point `venues.definitions` |
| `world` | preview | `venues` | `account`, `avatar`, `friends`, `chat`, `moderation`, `notifications` | Home: Virtual world card. 9 screens under `/world` (discover, venue, rooms, create, join, world, events). Extension point `world.layouts`. Real rooms need Supabase; otherwise a labelled demo with bots |

*Planned* modules are scaffolds (manifest, types, service contract), disabled by default.
*Preview* modules are in use and run on real servers for a signed-in account, but were not systematically tested on a phone.
Some also have mock data for demo mode.

## Extension points

Besides `homeSections` / `profileSections`, a module can offer **named extension points** that other
modules fill in through `FeatureModule.extensions`:

```ts
export const myModule: FeatureModule = {
  manifest,
  extensions: { 'venues.definitions': [myVenueDefinition] },
};
```

`moduleRegistry.getExtensions<T>(point)` returns the entries of **available** modules only, so turning a module
off removes what it contributed. The point name is owned by the module that consumes it. `venues` reads
`venues.definitions` (custom venue types), validates them and registers them in its venue registry.

**`account.publicProfile`** (owned by `account`, constant `PUBLIC_PROFILE_EXTENSION` in `account/public.ts`) adds sections to
someone else's profile page. Each entry is `{ id, order, component }` and the component receives `{ userId, username, isMine }`.
`friends` contributes the friend count and relationship actions, `avatar` contributes the live 3D avatar. Because `account` only
reads the point, it never imports either module; both declare `dependencies: ['account']`.

**`home.first-steps`** (constant `FIRST_STEPS_EXTENSION` in `src/core/firstSteps/`, drawn by `account`) is what somebody new does first. Each entry is `{ id, order, icon, title, text, useDone, open }`;
`useDone` answers null while that is not known. `avatar`, `games` and `friends` bring one each; with a module off, its step is gone. While the card stands, home sections with `later: true` wait.

## Virtual venues module (`venues`)

`src/features/venues` has two halves:

| Part | Path | Depends on |
| --- | --- | --- |
| Engine (pure TypeScript, no React/Expo) | `engine/` | nothing |
| Backend ports + mock/realtime implementations | `services/` | engine |
| React hooks, components, screens, renderers | `hooks/`, `components/`, `screens/`, `rendering/` | engine, services, `shared` |

Engine sub-systems: `venue-core` (types, Result, events, ports, scene model, availability),
`venue-registry`, `venue-room` (the `VenueRoom` aggregate), `venue-presence`, `venue-participants` (roles and
permissions), `venue-interactions`, `venue-types` (the 9 built-in manifests). Other modules are reached through
ports and the registry, never duplicated: chat channels come from `chat` (`chatChannelsService`), and a venue that
lists `modules.requires: ['voice']` is shown as unavailable while that module is off.

### Adding a custom venue

1. Write a `VenueDefinition` (copy a file in `engine/venue-types/`, e.g. `cafe.ts`): id, category, capacity,
   roles (rank, permissions, max count), zones, interactions, optional phases, settings schema, features, visual.
2. Register it, either in `engine/venue-types/index.ts` for a built-in, or from another module via the
   `venues.definitions` extension point.
3. Done: it appears in Virtual places, gets a detail screen and rooms. No screen code is needed.
   `validateVenueDefinition` reports mistakes (unknown roles in zones, a phase graph that cannot be reached, ...).

## Rules for modules

1. Business logic lives in the module (`services/`, `hooks/`), never in `app/`.
2. Talk to other modules only through their `index.ts` or through contributions, and declare
   the dependency in the manifest.
3. Gate navigable screens with `withModuleGate`.
4. Use `shared` components and theme roles; no raw colours or spacing numbers.
5. Every async section handles loading, empty and error states (use `QueryBoundary`).
6. Services expose an interface; the mock is just one implementation.
