# Multiplayer architecture

```
 screens / hooks (React)        src/features/world/{screens,components,hooks}
        │  reads RenderState, calls engine methods
 ┌──────▼───────────────────────────────────────────────┐
 │ World Engine (pure TypeScript, no React/Supabase)     │  src/features/world/engine
 │  movement · interpolation · sync · connection · ...    │
 └───────┬───────────────────────────┬──────────────────┘
   port: WorldTransport         port: WorldRoomService
         │                            │
 ┌───────▼──────────┐        ┌────────▼─────────────┐
 │ Supabase Realtime │        │ Supabase RPC (SQL)    │   services/supabase      ← REAL
 │ Broadcast+Presence│        │ rooms, chat, events   │
 └───────────────────┘        └──────────────────────┘
 ┌───────────────────┐        ┌──────────────────────┐
 │ LoopbackTransport │        │ MockRoomBackend       │   engine/mock.ts, services/mock  ← MOCK
 └───────────────────┘        └──────────────────────┘
```

**Real and mock never mix.** `services/index.ts` returns either a `live` bundle (only Supabase classes) or a `demo`
bundle (only in-memory classes). Demo is used when Supabase is not configured or the user is in demo mode, and the UI
says "DEMO — simulated players". Tests that use the mock side say so in their header.

## The engine modules (as named in the Phase 4 brief)

| Brief | File | Role |
| --- | --- | --- |
| worldEngine | `engine/worldEngine.ts` | Composes everything; `tick()`, `getRenderState()`, events |
| roomManager | `engine/roomManager.ts` | "Which room am I in"; failed join keeps the old room; heartbeat outcomes |
| playerManager | `engine/playerManager.ts` | Remote players: roster, interpolation buffers, emote limiter |
| playerMovement | `engine/movement.ts`, `engine/layout.ts` | Walk/run, wall sliding, sit/stand, remote-move validation |
| playerAnimationController | `engine/animation.ts` | Emote vs movement animation; moving cancels emotes |
| multiplayerSync | `engine/sync.ts`, `engine/protocol.ts`, `engine/interpolation.ts` | Throttled sender, validating receiver, wire format, smoothing |
| presenceManager | `engine/presence.ts` + `playerManager.syncPresence` | Roster + Presence reconciliation |
| interactionManager | `src/shared/venue/emotes.ts` | Emote catalogue, cooldowns, sender and receiver rate limits |
| worldEventManager | `engine/worldEvents.ts` | Event kinds, status, which action to offer |
| connectionManager | `engine/connection.ts` | Pure state machine with effects (backoff, background, lease) |

Pure TypeScript rules: relative imports with `.ts`, no enums/parameter properties, so every file runs under `node --test`.

## Venues and layouts

`engine/registry.ts` holds `WorldLayoutRegistry`. Built-ins come from `engine/layouts/index.ts`. **Adding a venue** needs no change
to existing code: contribute a `VenueDefinition` through `venues.definitions` and a `WorldLayout` through `world.layouts`
(both are module extension points; invalid layouts are rejected with readable issues and a built-in cannot be replaced).

## Renderers

`rendering/rendererRegistry.ts` is the adapter point. Since 2026-12-10 one renderer is registered: `ThreeWorldView` (3D, Three.js on
expo-gl). The 2D map (`TopDownRenderer`) was removed at the owner's request; if a graphics context cannot be created the view says so
and offers a retry. A renderer only draws `RenderState` plus a map of the players' 3D avatars (creator settings, loaded with
`list_room_creator_avatars`); it owns no logic. Every player is drawn with their own 3D avatar (the creator's rigged character): the
nearest 8 (`chooseDetail`) as the full model playing Walk / Run / Sit / emote clips (`roomAvatars.clipFor`), the others and anyone
still loading as a light figure in their avatar's colours. The pure parts (`roomAvatars.ts`, `sceneSpec.ts`, `camera.ts`) have no
Three.js import and are unit-tested in Node.

## Trust model

Broadcast payloads cannot be checked by the database. Therefore: the **sender** is authoritative about itself (collision, speed);
every **receiver** validates (finite numbers, bounds, speed, teleport, sequence, epoch, known player, rate limits). The database is
authoritative about *membership* (who may be in the room, capacity, bans, moderation) and about *chat*.
A malicious member can still lie about their own position within plausible limits; that is inherent to client-side movement.

## Voice and video (infrastructure only)

`engine/media.ts` defines `RoomMediaService` (join/leave, mic/camera with permission states, speaking indicator, remote mute) and an
`unavailableMedia` implementation. A real adapter would use a WebRTC SFU (LiveKit-style) with a token minted by an Edge Function after a
membership check, run in a development build, and stay separate from movement sync. None of it exists beyond the interface.
