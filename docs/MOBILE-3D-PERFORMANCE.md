# Mobile 3D and performance

## State of 3D: not built

The world is drawn as a **2D top-down SVG view**. `rendering/threeWorldRenderer.ts` is a placeholder that reports
`available: false`. Reasons, stated plainly:

* `expo-gl` ships inside Expo Go for SDK 58, so a Three.js scene is *possible* without a development build, but **no GLB/PBR scene has ever
  been loaded on a phone in this project**. The only verification environment was a Linux container and a browser build.
* The Phase 3 avatar assets are 2D art plus a planned 3D pack whose licence is not verified.
* Therefore the UI says "2D view — the 3D world is not available yet" and nothing claims 3D.

Recommended spike when a phone is available: (1) one `expo-gl` + `three` triangle, (2) one GLB with a skeleton, (3) 10 instances with a shared
skeleton, measuring frame time and memory on the oldest target phone. Only then add a real renderer behind the existing adapter.

## What exists for performance

| Concern | What was done | Verified |
| --- | --- | --- |
| Frame loop | `useWorldEngine`: engine ticks every animation frame; React re-renders at most ~30×/s | design only; not measured on a device |
| Network volume | 12.5 Hz max, change detection, 1 Hz idle, 70-byte packets | unit tests (≤ 13.5 packets/s/client) |
| Background | Channel closed, heartbeat and movement stopped; simulation `tick()` is a no-op while suspended | unit tests + live (simulated app-state) |
| Leaks | `dispose()` removes timers, listeners and the channel; test asserts zero pending timers | unit test |
| Avatars | `RoomAvatarCache` keyed by user + `updated_at`; unchanged avatars are not decoded again; missing/broken → fallback disc | unit tests |
| Staged loading | join (RPC) → connect (channel) → presence; overlay "Connecting to the room…" | UI only |
| LOD / culling | **None.** 2D view draws every player and map element each frame | – |
| FPS target | 30 fps on low-end phones was the target; **never measured** | – |

## Capacity targets

| Tier | Target | Status |
| --- | --- | --- |
| small | 10 | planned default; 3 real users tested |
| medium | 25 | **unproven** |
| large | 50 | **unproven**; also needs Realtime quota review (see REALTIME-SYNC) |

The create-room screen warns above 25 people.

## 2D renderer risks to check on a phone

`react-native-svg` re-renders a `<G>` tree of walls, seats, points and players on every state update (~30/s). A venue like the
shopping mall has ~12 colliders and ~5 seats; the park has few. With 50 players that is a few hundred nodes per update, which may be too
heavy for low-end Android. Mitigations if needed: memoise the static map layer, draw players on a `Canvas`, or lower the render rate.
