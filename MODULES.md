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

## Registry API (`moduleRegistry`)

| Method | Purpose |
| --- | --- |
| `register(module)` / `registerAll(modules)` | Register. Throws on duplicate or invalid id. |
| `unregister(id)` | Remove. Refused while another module requires it. |
| `enable(id, { cascade? })` | Enable. Fails if a dependency is disabled/missing, unless `cascade` enables it too. |
| `disable(id, { cascade? })` | Disable. Fails for locked modules and while dependents are enabled, unless `cascade`. |
| `isEnabled(id)` | The raw flag. |
| `isAvailable(id)` | Registered **and** enabled **and** all required dependencies (recursively) available. **Use this to gate UI.** |
| `getUnavailableReason(id)` | `not-registered`, `disabled` or `missing-dependency`. |
| `getManifest(id)` / `list()` | Metadata. |
| `getDependencies(id)` / `getDependents(id)` / `getOptionalDependencies(id)` | Graph queries. |
| `validate()` | Missing dependencies and cycles. Run in dev at startup. |
| `getLoadOrder()` | Topological order (dependencies first). |
| `getContributions(slot)` | Section contributions from available modules, sorted. |
| `subscribe` / `getSnapshot` | `useSyncExternalStore` binding. |

React helpers (`@/core/modules`): `useIsModuleAvailable(id)`, `useModuleStates()`,
`useContributions(slot)`, `ModuleGate`, `withModuleGate(id, Screen)`, `setModuleEnabled(id, enabled, opts)`.

`enable`/`disable` return `{ ok: true, changed }` or `{ ok: false, reason, blockedBy }`; they do not throw.

## The 13 modules

| Module | Status | Requires | Optional | Contributes / provides |
| --- | --- | --- | --- | --- |
| `social` (locked) | preview | none | none | Home: Recent posts. Create tab |
| `friends` | preview | none | none | Profile: Friends |
| `chat` | preview | `friends` | none | Messages tab |
| `communities` | preview | `social` | `chat`, `moderation` | Home: Recommended communities. Communities screen |
| `events` | preview | none | `voice`, `games` | Home: Upcoming events. Events screen |
| `games` | preview | none | `events`, `friends` | Home: Popular games. Games screen |
| `voice` | preview | none | none | Home: Active rooms. Voice rooms + Room details. `VoiceTransport` interface |
| `video` | planned | `chat` | none | `VideoTransport` interface (scaffold) |
| `avatar` | preview | none | none | Profile: Avatar card |
| `rewards` | preview | none | `avatar` | Profile: Rewards |
| `notifications` | planned | none | none | Types and service contract (scaffold) |
| `moderation` | planned | `social` | `communities`, `chat` | Types and service contract (scaffold) |
| `discovery` | preview | none | `events`, `games`, `communities`, `voice` | Explore tab |

*Planned* modules are scaffolds (manifest, types, service contract), disabled by default.
*Preview* modules have real UI backed by **mock data**.

## Rules for modules

1. Business logic lives in the module (`services/`, `hooks/`), never in `app/`.
2. Talk to other modules only through their `index.ts` or through contributions, and declare
   the dependency in the manifest.
3. Gate navigable screens with `withModuleGate`.
4. Use `shared` components and theme roles; no raw colours or spacing numbers.
5. Every async section handles loading, empty and error states (use `QueryBoundary`).
6. Services expose an interface; the mock is just one implementation.
