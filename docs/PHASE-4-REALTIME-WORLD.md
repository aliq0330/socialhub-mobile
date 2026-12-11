# Phase 4: Realtime multiplayer virtual world

Module: `src/features/world` (depends on `venues`; `account`, `avatar`, `friends`, `chat` are optional).
Migration: `supabase/migrations/20260401000000_phase4_realtime_world.sql` (rollback in `supabase/rollback/`), applied to the project.
Deeper reading: [MULTIPLAYER-ARCHITECTURE](MULTIPLAYER-ARCHITECTURE.md) · [ROOM-LIFECYCLE](ROOM-LIFECYCLE.md) ·
[REALTIME-SYNC](REALTIME-SYNC.md) · [MOBILE-3D-PERFORMANCE](MOBILE-3D-PERFORMANCE.md).

## Read this first: what is and is not proven

| Question | Honest answer |
| --- | --- |
| Does real multiplayer work? | **Yes, at the backend and transport level, from a Node process.** Three real (throwaway) users each ran the real engine over real Supabase Realtime and saw each other move, emote, chat, get kicked and reconnect (`live_engine.mjs`, 41/41). |
| On how many **devices**? | **0.** No phone or second device was available. "Three users" means three clients in one Node process on one network path. |
| How many users per room were tested? | **3** for real. Rooms of 10/25/50 are only **targets**; 10 simulated bots through the loopback test double (not Supabase) were used to count packets. |
| Does movement sync work? | Yes for 3 real clients (A walks, B and C converge to < 0.5 m of A's true position). Smoothness on a phone and under mobile network conditions is **untested**. |
| Are there 3D avatars with real assets? | **3D avatars yes, real model assets no.** The world is drawn in 3D (Three.js on expo-gl): avatars are built from low-poly primitives out of each player's own Phase 3 avatar (skin, hair, outfit colours, accessories, proportions), venues from the layouts. There are no GLB files. **Rendered and screenshotted in a desktop browser only; never run on a phone.** *Update 2026-12-10:* the primitive avatars and the 2D map were replaced; every player now walks as their own 3D avatar from the avatar creator (rigged GLB model, real clips), and there is no 2D map. Still not run on a phone. See [MOBILE-3D-PERFORMANCE](MOBILE-3D-PERFORMANCE.md). |
| Is chat on the real backend? | Yes: `post_message` RPC + Postgres Changes, verified live with 3 users (rate limit, deletion, history). |
| Voice / video? | **Architecture only** (`engine/media.ts`). No audio or video flows; the mic/camera buttons are disabled. |
| Cost / capacity? | Not measured. See *Capacity and cost risks* in [REALTIME-SYNC](REALTIME-SYNC.md). |

## Status labels

`UI_ONLY` · `MOCK` · `BACKEND_CONNECTED` (verified against the real project) · `REALTIME_CONNECTED` (verified over real
Supabase Realtime) · `MULTI_DEVICE_TESTED` · `DEVICE_TESTED` · `PRODUCTION_READY`.
**Nothing is `MULTI_DEVICE_TESTED`, `DEVICE_TESTED` or `PRODUCTION_READY`.**

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| 15 venue types with spatial layouts (bounds, colliders, spawns, seats, interaction points, capacity) | UI_ONLY (data) | Unit-tested: all layouts valid, spawns walkable, seats reachable |
| Venue registry + new venue without touching existing code | UI_ONLY (data) | `world.layouts` extension point + `venues.definitions` |
| Create / join / leave / quick-join room | BACKEND_CONNECTED | Local Postgres 109/109, live API 38/38 |
| Capacity, password, private / friends / invite access, ban, lock | BACKEND_CONNECTED | Enforced in SQL, not in the app |
| One active room per user, atomic join, failed join keeps the old room | BACKEND_CONNECTED | Unique index + advisory lock; concurrency tested live |
| Host handover, auto-close of empty rooms, stale-member cleanup | BACKEND_CONNECTED | Heartbeat lease (75 s) swept lazily |
| Presence ("who is here") | REALTIME_CONNECTED | 3 clients |
| Movement sync (Broadcast, ~12.5 Hz, interpolation) | REALTIME_CONNECTED | 3 clients, one machine |
| Emote / animation sync, sit / stand | REALTIME_CONNECTED (emotes); sit unit-tested only | |
| Receiver-side validation (stale / forged / impossible packets) | REALTIME_CONNECTED | Forged packets injected over the real channel were dropped |
| Private-channel authorisation (non-members refused) | REALTIME_CONNECTED | `live_realtime.py` 12/12 |
| Reconnect after socket loss, background/foreground, second device, kicked, room closed, host left | REALTIME_CONNECTED | App-state events are *simulated* by calling the engine; real iOS backgrounding not exercised |
| In-room chat (history, rate limit 5/10 s, 500 chars, delete) | REALTIME_CONNECTED | |
| Moderation: kick (5-min ban), ban, mute, moderator role, delete message | BACKEND_CONNECTED; kick notice REALTIME_CONNECTED | |
| Events: create, RSVP, start (creates room), enter, end | BACKEND_CONNECTED | Screens not device-tested |
| 14 screens, joystick, camera drag on the 3D view (turn, tilt, pinch zoom, reset button; the camera pad was removed 2026-12-11), 3D world view (2D map view removed 2026-12-10) | UI_ONLY on device | Type-checked, exported for iOS + Android; see *Smoke test* below |
| Avatar loading for room members (cached, fallback avatar) | BACKEND_CONNECTED (lookup) | Since 2026-12-10: the players' 3D avatars through `list_room_creator_avatars` (local SQL 21/21; live not tested), drawn as the creator's 3D character |
| Demo world (no backend / demo accounts) | MOCK | Scripted bots, labelled "DEMO" in the UI |
| 3D world (Three.js on expo-gl, procedural avatars from `AvatarConfig`, procedural animation, LOD) | UI_ONLY | Screenshots in desktop Chromium; **not run on a phone**, not measured |
| 3D with GLB model files | **NOT IMPLEMENTED** | No licensed assets in the repo |
| Voice / video | **NOT IMPLEMENTED** (interface only) | |
| Jump | **NOT IMPLEMENTED** | No vertical axis in the 2D view |
| Camera obstruction handling | Partial | Outer walls between camera and player are hidden; interior furniture can still block the view briefly |

## Screens (14)

| # | Screen | Where |
| --- | --- | --- |
| 1 | Discover world | `app/world/index.tsx` |
| 2 | Venue detail | `app/world/venue/[id].tsx` |
| 3 | Active rooms list | `app/world/rooms/[venueId].tsx` (+ top 5 on venue detail) |
| 4 | Create room | `app/world/create/[venueId].tsx` |
| 5 | Join room (password prompt, errors) | `app/world/join/[roomId].tsx` |
| 6 | Room loading | "Connecting to the room…" overlay in the world screen |
| 7 | World (2D today) | `app/world/room/[roomId].tsx` |
| 8 | Player list | sheet in the world screen |
| 9 | Player profile card | sheet (also opens on approach, ≤ 2.5 m) |
| 10 | In-room chat | sheet |
| 11 | Interaction menu (emotes) | sheet |
| 12 | Connection status | banner + retry |
| 13 | Room settings (host: rename, capacity, access, lock, close; everyone: leave) | sheet |
| 14 | Event join | `app/world/events/*`, `app/world/event/[id].tsx` |

Private messages open the **existing Messages tab**; no second messaging system was built.

## Venues (15)

Wedding hall, courtroom, concert arena, cinema, nightclub, café, restaurant, park, stadium, game arcade, shopping mall,
beach, hotel lobby, home, festival. Definitions: `src/features/venues/engine/venue-types/*` (Phase 2 venue engine).
Maps: `src/features/world/engine/layouts/index.ts`. They are **blockouts** (walls, furniture boxes, seats, points of interest), not art.

## Security summary

* No secret or `service_role` key in the app. The app only holds the project URL and the publishable key.
* Clients cannot write any world table; every write is a `SECURITY DEFINER` function with a fixed `search_path`.
* Realtime channels are **private** (`room:<id>`); `realtime.messages` policies call `can_use_room_channel`, so only
  live members subscribe, track presence or broadcast.
* Known limits (not hidden): broadcast payloads cannot be validated by the server, so receivers validate them; channel
  authorisation is evaluated at (re)join, so a kicked user keeps the channel until it reconnects (mitigated by a `kicked`
  broadcast and by the heartbeat); no password brute-force counter (bcrypt cost only); presence keys are client-chosen.

## Tests and how to run them

| Layer | Command | Result at hand-off |
| --- | --- | --- |
| Unit + mock (layouts, movement, interpolation, sync, connection state machine, interactions, engine over loopback, adapters with fake clients) | `npm test` | 412 / 412 (**mock tests are not evidence of real multiplayer**) |
| SQL on throwaway local Postgres | `supabase/verification/local_world.py` | 109 / 109 |
| Real project, REST/RPC, incl. races | `supabase/verification/live_world.py` | 38 / 38 |
| Real project, Realtime primitives | `live_realtime.py realtime_probe.mjs 3` | 12 / 12 |
| **Real project, real engine, 3 users** | `live_realtime.py live_engine.mjs 3` | **41 / 41** |
| Types | `npx tsc --noEmit` | clean |
| Bundles | `npx expo export --platform ios --platform android` | both bundle |
| Lint | – | the project has no ESLint configuration |

Sandbox latencies measured by `live_engine.mjs` (about 0.3 s to see movement, about 0.1 s for an emote, ~1 s to connect) include
this environment's HTTPS/WebSocket proxy. **Do not quote them as real-world latency.**

## Not verified at all

Anything on a phone (rendering speed, touch controls, battery, thermals, real backgrounding), more than 3 concurrent users,
Supabase plan quotas under load, 3D, voice, video, bad-network behaviour (loss/jitter were only simulated in the loopback double).

## Cleaning up after testing

The verification scripts create throwaway users and delete them. They need a Supabase personal access token in `SBT`; revoke it
afterwards. (Also delete the old Expo token that was used earlier.)
