# SocialHub Racing

Real-time multiplayer 3D arcade racing (nitro, drift, three circuits) inside the games module. This document is the architecture report
asked for before Phase 1, the plan for the remaining phases, and the record of what is and is not proven.

**Status (2026-12-12, Phase 1):** practice mode on one phone. `UI_ONLY` + local personal bests. **Multiplayer: `NOT_STARTED`** (needs a
race server; see §3 and §5). No phone run (`DEVICE_TESTED` not claimed).

## 1. Current architecture and compatibility problems (inspected 2026-12-12)

What the repository already has and the racing game reuses:

| Area | Existing piece | Reuse |
| --- | --- | --- |
| Rooms, lobby, invitations, ready, countdown, host handover, results, history | Phase 7 server-authoritative SQL room engine (`game_rooms`, players, `game_act`, `games` catalogue, private topic `game:<room>`; `docs/GAME-ENGINE.md`) and `autoStart` / `fullScreen` from the Subway race (`docs/SUBWAY-GAME.md` §5) | yes: racing becomes one more game id in `public.games` (no new `racing_rooms` table) |
| Server-verified times | `subway-verify` Edge Function replays an input tape with the same engine and stores only the replayed time | yes for the "verify a finished race" path (§3.4) |
| Full-screen 3D on the phone | expo-gl `GLView` + Three.js 0.166, `gl.endFrameEXP()`, render scale, no post-processing (Subway Game) | yes, same pattern |
| Two thumbs at once | `react-native-gesture-handler` pads (RULES C.7) | yes |
| Solo games list | `src/features/games/solo/catalog.ts`, `SoloGamesSection` | yes: racing card added |
| i18n | `src/core/i18n`, tr default + en | yes: `games.racing.*` |

Compatibility problems found (none blocks Phase 1; each one is listed with what it means):

1. **No long-running game server.** Supabase gives Postgres, Realtime (Broadcast/Presence) and Edge Functions only. Edge Functions are
   short-lived, per-request and do not share memory between calls, so they cannot run a 60 Hz authoritative simulation for a room. A real
   server-authoritative race needs a host that keeps one process per room alive for the whole race (§3.2). **This is an external service
   and a deployment decision for the owner.**
2. **The Cloudflare connector of this session is not usable:** `GET api.cloudflare.com/client/v4/accounts` and `/user/tokens/verify`
   answered "Invalid API Token" (code 9109) on 2026-12-12. Durable Objects (the natural host, §3.2) cannot be deployed from here until the
   owner connects a valid token.
3. **Realtime quota (free plan, 2 M messages / month):** relaying 20 Hz snapshots through Supabase Broadcast to 8 players costs
   8 senders × 20 Hz × 7 receivers × 180 s ≈ 200 000 messages per race, i.e. about ten 8-player races a month. Broadcast is therefore not
   used for the race stream; it stays for lobby hints only.
4. **The app is portrait-locked** (`app.json` `"orientation": "portrait"`, no `expo-screen-orientation`). Racing is laid out for portrait.
   Landscape needs a native module (`npx expo install expo-screen-orientation`) and an EAS build, not an EAS Update: deferred.
5. **The rewards module is a mock** (`src/features/rewards/services/rewardsService.ts` exports `mockRewardsService`). XP, coins,
   cosmetics and unlocks from races need a real rewards backend first (new tables + SECURITY DEFINER functions + RLS): Phase 6 of the plan.
6. **No licensed 3D car or track assets in the repository.** The five cars and three circuits are built in code (placeholders, labelled in
   the UI). Licensed GLB candidates must be recorded before use (`docs/AVATAR-ASSET-PIPELINE.md` rules apply to every asset).
7. **No audio pipeline for synthesised engine sound** (WebAudio does not exist in React Native; `expo-audio` plays files). Engine/tyre/
   nitro sounds need recorded, licensed loops: later phase.
8. The reference "subway-game-main.zip" is not on disk any more; its port lives in `src/features/games/solo/subway/` and was read there
   (fixed-step deterministic sim, input tape, GLView loop, gesture pads, local bests).

## 2. Final architecture

```
src/features/games/racing/
  engine/            pure TypeScript, no React/Three, relative .ts imports, deterministic (no Math.random, no clock)
    config.ts        60 Hz step, max steps per frame, network rates, player limits, lap options
    math.ts          clamp/damp/approach/wrapAngle/hash01
    vehicles.ts      5 cars: stats + shape + paints
    trackGeometry.ts centripetal Catmull-Rom centre line → resampled samples (x,y,z, tangent, width, bank, curvature, tunnel, bridge),
                     projection, ground height, road/barrier edges
    tracks.ts        3 circuit definitions (control points, checkpoints, look, par lap)
    input.ts         buttons → CarInput (steer ramp, sensitivity), 16-bit network encoding
    vehiclePhysics.ts bicycle model, grip, drift state machine, nitro, jumps/landing, barrier, suspension, respawn rules
    collision.ts     car-car contacts (two circles per car, mass impulses)
    checkpoints.ts   ordered checkpoints, lap counting, lap times
    race.ts          race state machine: grid → countdown → racing → finish window → results; events for effects/HUD
    modes.ts         classic / nitro / drift challenge
    quality.ts       low/medium/high budgets + frame-time governor
    best.ts          personal bests on this phone
    autopilot.ts     line follower for tests only (never stands in for a player)
  rendering/         Three.js only (no React): materials, carModel, trackMesh, environment, effects, chaseCamera, racingView
  components/        RacingStage (GLView + loop), RacingControls (gesture pads), RacingHud, Minimap, useRacingKeyboard (web)
  screens/           RacingScreen (menu, race view, pause, results)
  store.ts           zustand + AsyncStorage: bests, preferences
```

Principles:

- **One engine for everything.** The same `stepRace` runs client prediction, the future authoritative server and replay verification.
  Determinism is tested (same inputs → identical state, including 8 cars with collisions).
- **Fixed step:** physics at 60 Hz with an accumulator (at most 5 steps per frame, so a slow frame slows time instead of exploding);
  rendering interpolates between the last two steps (`alpha`).
- **Rendering never feeds back into physics.** Effects (smoke, sparks, skids, flames, shake) come from the engine's event list.
- **Modules:** the screen is exported through `src/features/games/index.ts` (`RacingScreen`, module-gated); the route
  `app/games/solo/racing.tsx` is a one-line re-export (Phase 1 lives under "Play alone"; the multiplayer route will move to the room screen).

## 3. How multiplayer will work

### 3.1 Lobby (reuses the Phase 7 room engine)
A migration adds `racing` to `public.games` (2..8 players, `autoStart` off: the host starts when everyone is ready) with room settings
validated in SQL: track, laps (1/2/3/5), mode, nitro on/off, collisions on/off, max players. Create / join by code / invite / quick match /
leave / kick / host handover / ready flags are the existing `game_act` actions; the lobby screen shows each player's car and paint
(stored per player in the room). Room membership stays in Postgres with RLS; Broadcast is only a hint, catch-up by reading the row.

### 3.2 The race itself (authoritative server)
- When the host starts, the SQL function moves the room to `starting` and issues a short-lived **race ticket** (signed, per player, room id
  + seat) for the race server. The server loads the room settings from Postgres with its own server credential (never in the app).
- **Clients send inputs only** (16-bit `encodeInput` + tick, ~30 Hz, redundantly the last 3 inputs). The server never accepts positions,
  speeds, laps or times from a client.
- The server runs `stepRace` at 60 Hz for the room and sends **snapshots at 20 Hz** (tick, per car: pose, velocity, yaw rate, nitro,
  drift, lap/checkpoint, finish tick; ~40 bytes per car, quantised).
- **Countdown is server time:** the server sends `goTick`; clients convert with a clock offset measured on connect (ping/pong), so 3-2-1-GO
  shows at the same moment everywhere.
- **Client:** predicts its own car with the same engine from its inputs, reconciles to each snapshot (rewind to the snapshot tick, replay
  unacknowledged inputs, smooth the visual error over ~100 ms); other cars are interpolated ~100 ms in the past between snapshots, with
  short extrapolation on packet loss.
- **Reconnection:** the ticket stays valid until the race ends; a reconnecting client receives a full snapshot and continues; while it is
  away its car coasts with no input. Leaving or timing out marks DNF.
- **Host migration** in the lobby is the existing SQL handover; during the race there is no host (the server is authoritative), so a host
  leaving does not stop the race.
- **Results:** the server writes the finishing order, times, best laps and drift scores to Postgres through a SECURITY DEFINER function
  callable only with the server's credential; XP/rewards are computed in SQL from that row (Phase 6), never from the client.

Host options (owner decision; all need an account/credential and a deployment step, none is set up):

| Option | Fit | Notes |
| --- | --- | --- |
| **Cloudflare Workers + Durable Objects** (recommended) | one object per room, WebSockets, global, cheap at this scale | needs a valid Cloudflare API token on this environment (the current one is rejected) and a `wrangler` deploy step |
| Fly.io / Railway small VM (Node, `ws`) | simple, one region | always-on cost, scaling and TLS to manage |
| Deno Deploy | WebSockets, no per-room state guarantees | room affinity has to be built |

### 3.3 Why not peer-to-peer or Broadcast relay
Peer-to-peer trusts clients (forbidden: results must be server-verified) and React Native has no WebRTC data channel in Expo Go.
Broadcast relay hits the free-plan quota (§1.3) and has no authority.

### 3.4 Fallback if no race server is approved
Ghost racing like the Subway race: each player drives locally, positions are shared at low rate as ghosts (no collisions between players),
and the finished input tape is replayed by an Edge Function with the same engine to verify the time. This is honest (labelled "ghost
race"), cheap and works with the current stack, but it is **not** real-time contact racing.

## 4. Phases and file plan

| Phase | Content | State |
| --- | --- | --- |
| 1 | Analysis (this document), engine, Three.js render system, 5 placeholder cars, 3 circuits, chase camera, vehicle physics, practice screen, HUD, touch + keyboard controls, quality levels, local bests | **REVIEW** (this PR) |
| 2 | Race server prototype (chosen host), tickets, input/snapshot protocol, prediction/interpolation/reconciliation, clock sync, two-browser test | NOT_STARTED: needs host decision + credential |
| 3 | Lobby: `racing` game migration (+ rollback + local/live verification), room settings, car/paint per player, ready, synced countdown, reconnection, host handover | NOT_STARTED |
| 4 | Race UX: positions from the server, finish window, results screen for the room, history | NOT_STARTED |
| 5 | Visual quality: licensed GLB cars (recorded licence), better track dressing, light post-processing on High only, audio loops | NOT_STARTED |
| 6 | Rewards backend (XP, coins, unlocks) computed in SQL from server results; replaces the mock rewards service | NOT_STARTED |
| 7 | Device tests (iPhone, 2+ phones), quota measurement, performance tuning, landscape (needs a native build) | NOT_STARTED |

## 5. Risks and performance limits

- **Server decision blocks real multiplayer.** Until a host and credential exist, only practice (and the §3.4 ghost fallback) can ship.
- **Free-plan quotas:** Realtime messages (§1.3), Edge Function invocations for verification, database size for results. Not measured.
- **Phone GPU/CPU:** measured only on desktop software GL. Scene budget per circuit (headless Chromium, 8 cars, High): City 37 draw calls /
  41 k triangles, Coast 40 / 109 k, Mountain 34 / 178 k. Engine cost: an 8-car, 40 s race simulates in ~84 ms in Node (~4 µs per car-step),
  far inside a 16 ms frame. The quality governor steps Low/Medium/High down (never up) when the average frame is too slow.
  Mountain terrain triangle count is the first thing to cut on a phone (height-field resolution in `environment.ts`).
- **Expo Go limits:** no native modules beyond the SDK (no landscape lock change, no custom audio engine); shader compile time on iOS
  not measured.
- **Placeholder look:** the cars are lofted procedural bodies; the spec's "realistic" quality needs licensed models (Phase 5).
- **Determinism across engines:** Node V8 and Hermes must produce the same floating-point results for prediction/replay to agree; tested only
  in V8 (same risk as the Subway verifier).
- **Touch feel:** button steering with ramp and three sensitivities; not tried with real thumbs.

## 6. What Phase 1 contains (proven on desktop only)

- Practice: choose circuit, car, paint, laps (1/2/3/5), mode (classic / nitro / drift challenge), graphics level; 3-2-1-GO intro orbit;
  race; pause (resume, back on the road, restart, steering sensitivity, change car); results (time, best lap, top speed, drift score,
  laps, new personal best). Personal bests stay on the phone (`games.racing.best.v1`), never ranked (RULES J.9).
- Physics: acceleration/top speed per car, braking and reverse, lateral grip, drift with slip-dependent grip and drift points that fill
  nitro, nitro boost, crests and landings, barrier scraping (the nose is turned along the wall so a car slides instead of stopping dead),
  off-road slowdown, respawn rules (fell off, stuck off-road 4 s, wrong way 5 s, stuck, asked), car-car collisions (used by the
  multiplayer race; practice has one car).
- Camera: chase camera with damping, speed FOV, nitro FOV kick, roll in corners, shake on hits/landings, start orbit.
- HUD: speed + nitro bar, lap, position, race time, minimap, checkpoint / last-lap / drift / drift-lost / wrong-way messages, countdown and GO.
- Controls: Left/Right, Brake, Gas, Nitro, Drift as gesture-handler pads (several at once); keyboard on the web (arrows/WASD, Space =
  drift, Shift/N = nitro).
- Tests: `src/features/games/racing/engine/__tests__/racing.test.ts` (26 tests: track geometry and checkpoints, physics, drift, barrier,
  wall slide, determinism, respawn, every car finishes every circuit under the test autopilot, countdown, collisions on/off, checkpoint
  order, drift ranking, 8-car determinism and speed, input encoding, quality governor, personal bests).

Checked in the real app's web build (demo mode, headless desktop Chromium, software GL, 390×844, en and tr): Games → Play alone →
SocialHub Racing → menu → Coastal Highway / Nomad X / 1 lap → countdown → race with the keyboard (137 km/h) → Gas + Left held together with
two CDP touch points (both pads highlighted, car steered and slid along the wall at ~80 km/h) → pause menu. No page errors.
**Not checked there:** the results card (finishing a lap by hand in the headless browser was not attempted; the result data is
covered by the engine tests), any phone, real fingers, frame rate, sound (none yet).
