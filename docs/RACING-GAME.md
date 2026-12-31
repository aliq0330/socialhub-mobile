# SocialHub Racing

Real-time multiplayer 3D arcade racing (nitro, drift, six circuits in six worlds) inside the games module. This document is the architecture report
asked for before Phase 1, the plan for the remaining phases, and the record of what is and is not proven.

**Status (2026-12-12, Phase 2):** practice mode on one phone (`UI_ONLY` + local personal bests) and **ghost multiplayer races in game
rooms** (owner's decision: the other drivers are ghosts, §3). Phase 2 is `CODE_COMPLETE`: the code, the migration (local SQL 82/82), the
`racing-verify` Edge Function and the client are written and tested in Node, local Postgres and a desktop browser harness; it is **not
proven live** (no Supabase management token in the session that built it, so no `live_racing` run with real accounts) and has no phone run
(`DEVICE_TESTED` not claimed). Resume notes: `docs/HANDOFF-RACING.md`.

**Update (phase 5):** phases 2–4 have since been merged and proven live (§7–§9). Phase 5 (licensed cars, track dressing, sounds) is §10.

## 1. Current architecture and compatibility problems (inspected 2026-12-12)

What the repository already has and the racing game reuses:

| Area | Existing piece | Reuse |
| --- | --- | --- |
| Rooms, lobby, invitations, ready, countdown, host handover, results, history | Phase 7 server-authoritative SQL room engine (`game_rooms`, players, `game_act`, `games` catalogue, private topic `game:<room>`; `docs/GAME-ENGINE.md`) and `autoStart` / `fullScreen` from the Subway race (`docs/SUBWAY-GAME.md` §5) | yes: racing becomes one more game id in `public.games` (no new `racing_rooms` table) |
| Server-verified times | `subway-verify` Edge Function replays an input tape with the same engine and stores only the replayed time | yes for the "verify a finished race" path (§3.4) |
| Full-screen 3D on the phone | expo-gl `GLView` + Three.js 0.166, `gl.endFrameEXP()`, render scale, no post-processing (Subway Game) | yes, same pattern |
| Two thumbs at once | `react-native-gesture-handler` pads (RULES C.7) | yes |
| Solo games list | `src/features/games/solo/catalog.ts`, `SoloGamesScreen` | yes: racing card added |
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
   *(Corrected in phase 7, §12.1: `expo-screen-orientation` is included in Expo Go, so the race screens turn to landscape with an EAS Update;
   the rest of the app stays portrait. A future standalone build must list landscape in its supported orientations.)*
5. **The rewards module is a mock** (`src/features/rewards/services/rewardsService.ts` exports `mockRewardsService`). XP, coins,
   cosmetics and unlocks from races need a real rewards backend first (new tables + SECURITY DEFINER functions + RLS): Phase 6 of the plan.
6. **No licensed 3D car or track assets in the repository.** The five cars and three circuits are built in code (placeholders, labelled in
   the UI). Licensed GLB candidates must be recorded before use (`docs/AVATAR-ASSET-PIPELINE.md` rules apply to every asset).
7. **No audio pipeline for synthesised engine sound** (WebAudio does not exist in React Native; `expo-audio` plays files). Engine/tyre/
   nitro sounds need recorded, licensed loops: later phase.
8. The reference "subway-game-main.zip" is not on disk any more; its port lives in `src/features/games/games/subway/` and was read there
   (fixed-step deterministic sim, input tape, GLView loop, gesture pads, local bests).

## 2. Final architecture

```
src/features/games/games/racing/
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
    quality.ts       low/medium/high budgets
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

## 3. How multiplayer works: ghost races (owner's decision, 2026-12-12)

The owner chose the ghost model: **there is no race server**. Every phone drives its own car with the shared engine; the other drivers
appear as translucent ghosts (no contact between cars); the server replays every finished race to decide the results. §3.4 keeps the
authoritative-server design that was considered, for the record.

### 3.1 Room and lobby (Phase 7 room engine)
Migration `20261212100000_racing_race.sql` adds the game `racing` (2..8 players, `autoStart`: the race starts by itself with 3-2-1 when the
last seat is taken, like the Subway race; no spectators). Settings are validated in SQL (`_game_settings`): `track` (city_night,
coastal_highway, mountain_pass), `laps` (1/2/3/5, default 3), `mode` (classic/nitro/drift), `nitro` (boolean, default true; not in the form).
The client mirrors them in `engine/catalog.ts`; `serverParity.test.ts` reads the migration and fails if the two sides drift.
Since phase 4 each driver picks car and paint in the lobby (§9): the others see the choice in the player list, it is locked when the race
starts, and the verifier replays with it. A driver without a lobby choice (an app from before phase 4) drives the car last chosen in practice.

### 3.2 The race
- **Start:** when the room fills, `_racing_handle` writes `start_at` = now + 8 s (the green light). Phones convert it with the room's clock
  offset; the race (with its own 3-2-1) starts stepping when the server clock reaches −3 s, so GO is the same moment everywhere. Before that
  the screen says "Waiting for the green light".
- **Grid slot:** a driver's slot is their place in the room's player list (`_racing_view` → `runs[].slot`); the phone and the verifier both
  read it from the server.
- **Ghosts:** each phone sends its pose 5 times a second (`GHOST_HZ`) on the room's private topic `game:<room>:ghost` (since 2026-12-24 carried by the relay on Cloudflare, same topic name and same database permission: `docs/ROOMS-SERVER.md`; the Supabase numbers below are for the way back)
  (`can_use_subway_ghost` lets only the room's joined players use it, and only while the room is open). A packet is ~120 bytes
  (`racing/engine/ghost.ts`: user, car, paint, status, race time, position, heading, velocity, distance, lap) and is validated on receipt
  (sender must be another player of the room, known car, every number in range). The receiver draws each ghost 0.48 s in the past
  (`GHOST_DELAY_S`), interpolated with position *and* velocity (cubic Hermite), so 5 packets a second still give a smooth car; gaps over
  1 s or 80 m (lost packets, a respawn) are crossed in a straight line. Ghosts are see-through (opacity 0.6), glow faintly in their paint and
  carry a small marker; the minimap shows them as red dots. A ghost is a picture only: it never touches the physics or a result.
- **Live order** (phase 3, `engine/standings.ts`) is a hint shown in the HUD place and on the board beside the track: verified finishers
  first (the server's order), then drivers who crossed the line but are not verified yet (in crossing order, shown as "Checking…"), then the
  drivers still racing by distance (a ghost is carried forward by its speed unless its last message is older than 2 s), a driver never
  heard from last among them, and the drivers who are out at the end. Each racing row shows its lap.
- **Server clock and away time** (phase 3, `engine/clock.ts`): an online race is always at the step the room's clock says. A frame plays
  at most 8 steps with the player's controls; when the phone is more than 1 s behind (the app was in the background, a long freeze),
  the missing time is driven at once with the brake held ("away" steps, recorded in the tape like any other step, up to 30 s per frame).
  `ClockFollower` keeps the clock smooth: it runs on the phone's wall clock and only jumps to the room's clock when that moved by more
  than 0.5 s. Going to the background also releases every held button.
- **Resume** (phase 3, `engine/resume.ts`): every 3 s and when the app goes to the background the tape so far is kept on the phone
  (`games.racing.live.v1`, one race, with session, user, slot and car). When the race screen opens again in the same race (the app was
  killed, the room was left and opened), the same engine replays the kept tape to exactly the same car, the recorder continues the same
  tape and the time in between is caught up as away time; the screen says so. The verifier sees one unbroken run.
- **Crossing mark** (phase 3): when the phone crosses the line it sends `game_act {"type": "crossed"}`; the server stores ITS OWN race
  clock (`crossed_ms`, once). A mark earlier than the replayed race can be over counts for nothing, and the tape has to follow within 25 s (2026-12-31). Without internet the phone sends the run again for about half a minute. The board shows the driver as finishing and the verified result is bound by it (below).
- **Tape:** the phone records every input it applied, from the first countdown step to the step that crosses the line, plus a full car
  state snapshot every 240 steps (`racing/engine/tape.ts`, base64, version 1).
- **Verification:** since 2026-12-25 on Cloudflare (`docs/GAMES-SERVER.md`, `games/raceJudge.ts`), with the Edge Function below as the way back; both do the same.
  `supabase/functions/racing-verify` checks the session, reads the room's settings and my slot from the database
  (`racing_submit_open`, service role only), replays the tape with the same engine (`verify.ts`, bundled into `engine.bundle.js`) **in
  pieces**: from the grid to the first snapshot, compare within tolerances, continue from the snapshot, and so on. Laps and the finish are
  counted by the replay only. This absorbs the tiny floating-point differences between Hermes on the phone and V8 on the server (measured:
  1-ULP different sin/cos/atan2 → 1.2e-10 m after 3 laps), while teleports, unearned nitro, edited inputs or a wrong car/slot/circuit are
  refused (`diverged`, `bad_tape`, ...). The replay's time, best lap and drift score are recorded with `racing_submit_record`, which also
  refuses a time longer than the server's elapsed race time + 2 s (`too_fast`) or past the cut (`too_slow`). A time the phone claims is never
  sent. Phase 3 adds the other side (`20261213000000_racing_boards.sql`): the replayed time may not be much SHORTER than the real time
  between the green light and the crossing mark (or the submission when no mark arrived): more than 10 s + 5 % of the time behind is
  refused as `behind_clock` (a race driven in slow motion). An honest phone keeps to the clock (away time above), so it is never that far behind.
- **Places:** by verified time, or by drift score then time in drift mode; equal results share a place; points (n − place + 1) × 100. The
  race ends when everyone has finished or given up, 60 s after the first finisher, or at 10 minutes.
- **Leaving / giving up:** the X leaves the room (the screen confirms); "Give up" marks the driver as not finished. A driver out of the race
  (gave up, time up) only brakes and sends status `out`.

### 3.3 Limits of the ghost model (honest)
- No contact racing: cars pass through each other by design.
- *(Phase 2 text, superseded by phase 3)* A phone that falls behind real time simply had a slower clock. Since phase 3 the phone keeps to the
  server clock (away time with the brake) and the server refuses a run more than 10 s + 5 % behind the real time (`behind_clock`). What is
  still possible: a modified client can use that slack (up to ~10 s + 5 %) as slow motion, and a tool-made tape of humanly possible inputs
  passes (like the Subway verifier).
- Ghosts are drawn about half a second in the past, so a ghost beside you is really a little further ahead; the live order corrects for it.
- Quota: 8 drivers × 5 Hz → 40 messages/s sent and ~280/s delivered (each message reaches 7 others); a 3-minute 8-driver race is roughly
  50 k delivered Realtime messages. Phase 4 measured it with 8 real sockets: every packet arrived (§9); the dashboard's own message count was not read.

### 3.4 The authoritative-server design that was not chosen
A race server (e.g. Cloudflare Durable Objects) running `stepRace` for the room at 60 Hz, clients sending inputs only, snapshots at 20 Hz,
client prediction + reconciliation. It would allow car contact but needs a host, a credential and a deploy step; the owner chose ghosts.

## 4. Phases and file plan

| Phase | Content | State |
| --- | --- | --- |
| 1 | Analysis (this document), engine, Three.js render system, 5 placeholder cars, 3 circuits, chase camera, vehicle physics, practice screen, HUD, touch + keyboard controls, quality levels, local bests | **MERGED** (PR #58) |
| 2 | Ghost multiplayer: `racing` room game (migration + rollback + local verification), tape + segmented verification, `racing-verify` Edge Function, online race view with ghosts, room settings, results | **CODE_COMPLETE**, not proven live (§7) |
| 3 | Per-circuit leaderboards (day/week/year/all), race history, better live order, resume after backgrounding, tighter time bound | **MERGED** (PR #61), live test 29/29 (§8) |
| 4 | Social + lobby polish: car/paint choice per player in the lobby, invite/quick match/share to chat, host handover, 8-player load test | **MERGED** (PR #63), live test + 8-driver load test 39/39 (§9) |
| 5 | Visual quality: licensed GLB cars (recorded licence), better track dressing, light post-processing on High only, audio | **MERGED** (PR #65, `69a74a6`; §10): licensed cars, dressing and sounds; post-processing deliberately not done |
| 6 | Rewards backend (XP, coins, unlocks) computed in SQL from server results; replaces the mock rewards service | **MERGED** (PR #67, `d4c3593`, §11; Deploy applied the migration; local SQL 94/94; live test pending a working management token) |
| 7 | Device tests (iPhone, 2+ phones), quota measurement, performance tuning, landscape | **MERGED, PARTIAL** (PR #67, §12): landscape in Expo Go, culling + lighter terrain, quota estimate, device checklist; **no phone test was possible** |

## 5. Risks and performance limits

- **Ghost model limits:** see §3.3 (no contact, slow-motion bound, ghosts drawn in the past, Realtime quota).
- **Free-plan quotas:** Realtime messages are the limit: about 80 eight-driver races (85 s) a month if every delivery counts (§12.3). Edge
  Function invocations and database size are far from their limits. Estimated from the phase 4 load test; the dashboard was not read.
- **Phone GPU/CPU:** measured only on desktop software GL. Scene budget per circuit (headless Chromium, 8 cars, High): City 37 draw calls /
  41 k triangles, Coast 40 / 109 k, Mountain 34 / 178 k (phase 1 measure; phase 5 numbers with its own method in §10). Engine cost: an 8-car, 40 s race simulates in ~84 ms in Node (~4 µs per car-step),
  far inside a 16 ms frame. The profile is fixed for a race; a phone that falls behind takes small steps (§14).
  Mountain terrain triangle count is the first thing to cut on a phone (height-field resolution in `environment.ts`).
- **Expo Go limits:** no native modules beyond the SDK (no custom audio engine). Landscape works through `expo-screen-orientation`, which
  is part of Expo Go (§12.1), but iOS may ignore the lock; the race works in both orientations. Shader compile time on iOS not measured.
- **Look:** since 2026-12-22 textured models with reflections and picture effects, §13; their cost on a phone is not measured.
- **Determinism across engines:** Hermes (phone) and V8 (Edge Function) may differ in the last bits of `Math.sin/cos/atan2`; the segmented
  replay (§3.2) absorbs this and is tested with a run driven under 1-ULP-perturbed maths, but no real Hermes tape has been verified yet.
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
- Tests: `src/features/games/games/racing/engine/__tests__/racing.test.ts` (26 tests: track geometry and checkpoints, physics, drift, barrier,
  wall slide, determinism, respawn, every car finishes every circuit under the test autopilot, countdown, collisions on/off, checkpoint
  order, drift ranking, 8-car determinism and speed, input encoding, quality profiles, personal bests).

Checked in the real app's web build (demo mode, headless desktop Chromium, software GL, 390×844, en and tr): Games → Play alone →
SocialHub Racing → menu → Coastal Highway / Nomad X / 1 lap → countdown → race with the keyboard (137 km/h) → Gas + Left held together with
two CDP touch points (both pads highlighted, car steered and slid along the wall at ~80 km/h) → pause menu. No page errors.
**Not checked there:** the results card (finishing a lap by hand in the headless browser was not attempted; the result data is
covered by the engine tests), any phone, real fingers, frame rate, sound (none yet).

## 7. What Phase 2 contains

- Engine: `tape.ts` (input run-length + varint encoding, float64 snapshots, recorder), `verify.ts` (settings check, segmented replay,
  tolerances, `verifySubmission`), `ghost.ts` (packets, validation, Hermite interpolation, live order); `RacerEntry.slot`; config
  `GHOST_HZ = 5`, `SNAPSHOT_EVERY_TICKS = 240`, `RACE_LIMIT_SECONDS = 600`.
- Server: migration `20261212100000_racing_race.sql` (game row, settings, `_racing_handle/_racing_close/_racing_view`, `racing_runs` with RLS
  and no client grants, service-role `racing_submit_open/record`, rate limit `racing_submit` 20 per 10 min, ghost topic policy), rollback
  `supabase/rollback/20261212100000_racing_race.down.sql` (run it before the Subway rollback), local verification
  `supabase/verification/local_racing.py` (82 checks, including rollback and re-apply). Edge Function `racing-verify` (+ deploy step in
  `.github/workflows/deploy.yml`); bundle built by `npm run racing:verifier` and checked by a test (`verifier.test.ts` fails when the bundle is
  older than the engine).
- Client: `RacingStage` online mode (starts on the server clock, records, sends poses, draws ghosts, pause disabled),
  `games/racing/RacingRaceView.tsx` (full screen, X, give up, standings board, time left after the first finisher, verification card with
  retries, time-up / gave-up cards), `games/racing/RacingResults.tsx`, `games/racing/room.ts` (server view mapper, standings),
  `submitRacing` / `racingGhosts` in the games service, racing manifest + settings form, game-aware autoStart texts, "Practice alone" on the
  game page; Turkish and English texts.
- Tests: `verify.test.ts` (11), `verifier.test.ts` (11), `ghost.test.ts` (5), `engine/__tests__/racing.test.ts` (3), racing service tests (3),
  racing parity checks against the migration (2). `npm test` 1042/1042.

Checked in a desktop browser (web export, demo mode, headless Chromium, software GL, 390×844) with a **local harness page that was not
committed** (a fake room with one other driver whose ghost packets came from the test autopilot through the real `RacingRaceView`,
`decodeGhost` and `GhostTrack` path): waiting card → 3-2-1-GO on the "server" clock → the ghost leaves the grid and is drawn ahead (it was
nearly invisible at night, which led to the glow and marker) → live position → time left → "Time is up" card. The room creation screen shows
the racing settings (drivers, circuit, laps, mode). Practice still works. No page errors.
**Not checked:** a real room with real accounts on Supabase (needs the deploy and a live test), the finish → verification → results card
path in the browser (covered by Node tests of the handler, the bundle and the replay), any phone, two real phones seeing each other.


## 8. What Phase 3 contains

- Server: migration `20261213000000_racing_boards.sql`: `racing_leaderboard(track, laps, mode, period, lim)` (each user's best verified
  result on that circuit / laps / mode for today, this week, this year (midnight Europe/Istanbul) or all time; classic and nitro by time,
  drift by drift score then time; equal results share a rank; blocked users hidden both ways; my own row as `me`; only `racing_runs`, which
  only the service role writes), `racing_history(lim)` (my last finished races: circuit, laps, mode, drivers, my status / place / time,
  the winner without a profile when blocked), the `crossed` action and `crossed_ms` in the view, the `behind_clock` bound (§3.2), index
  `game_sessions_racing_done_idx`. Rollback `supabase/rollback/20261213000000_racing_boards.down.sql` puts back the phase 2 bodies
  (run it before the phase 2 rollback). Local verification `supabase/verification/local_racing_boards.py`: 77 checks (grants, the mark,
  slow motion, history, boards, Istanbul day boundary, blocking, rollback and re-apply); `local_racing.py` still 82/82.
- Engine: `clock.ts` (`targetTick`, `stepPlan`, `ClockFollower`), `resume.ts` (`SavedRace`, `parseSavedRace`, `replayInto`),
  `standings.ts` (`liveOrder`, `livePosition`), `GhostCar.age`. Tests `__tests__/phase3.test.ts` (15): plans, a 7 fps phone stays within
  a second, a 2-minute absence is caught up in a few frames, a resumed tape equals the original and still verifies with 6 s of away time,
  saved races only for the same session / user / slot, live order cases.
- Client: `RacingStage` online mode on the server clock (away steps, tape kept every 3 s, `saveTape()`), a long frame never lowers the
  quality; `RacingRaceView` (AppState: release the buttons and keep the tape; resume with the kept car; `crossed` before the tape is sent;
  live board with place, lap, "Checking…"); `screens/RacingLeaderboardScreen.tsx` at `/games/solo/racing-leaderboard` (circuit, laps,
  mode and period chips; my best; the list; "My races"), linked from the game page, the race results card and the practice menu;
  `racingLeaderboard` / `racingHistory` in the games service; error text for `behind_clock`; Turkish and English.
- Tests: `npm test` 1063/1063 (new: 15 engine, 4 mappers, 2 service); `i18n:check` 63/63.

Checked in a desktop browser (web export, headless Chromium, software GL, 390×844) with local harness pages that were **not committed**:
the real `RacingRaceView` with a fake room (one autopilot ghost, one driver already across the line, one who gave up): live board
"1. Checking… / 2. Lap 1/1 / 3. You Lap 1/1 / 4. Did not finish"; the page's main thread frozen for 5 s → the race clock caught up at once
(HUD 0:11.2 before, 0:17.1 right after, room clock 17.2 s); a page reload → the race resumed from the kept tape (car mid-lap, not on the
grid, "Back in the race" note); the leaderboard and "My races" screens with sample data in Turkish and English (long Turkish names fit; the
history rows were cut off at first and were changed to show result, winner and date on separate lines). No page errors.
**Not checked:** a phone; iOS really suspending and killing the app (AppState was not exercised, only a frozen page and a reload);
two real phones.

**Live** (after the merge, `supabase/verification/live_racing.py`, three throwaway users deleted afterwards): **29/29**. It covers the phase 2
path end to end for the first time (room, countdown, ghost topic, `too_fast`, tampered tape and wrong car `rejected`, verified time =
the replay's time) and phase 3 (crossing mark on the server clock, `behind_clock` for a lap sent 25 s late, a tape with away time
verified, history, leaderboards, settings refused by the database).

## 9. What Phase 4 contains

Starting point (inspected): invitations (`InvitePanel`) and sharing a room in a chat (`ShareToChatPanel`) already worked in a racing lobby
(Phase 7 common lobby), and the ghost packet already carried every driver's car and paint. Missing: a car choice in the lobby (the server
did not know the car), a quick-match race room that starts (it was built with 2–4 people and 8 seats, so it never filled and waited for
its host), host hand-over on the results screen (a gone host locked "play again"), handing the host over by hand, an 8-driver test.

- Server: migration `20261214000000_racing_lobby.sql`:
  - `racing_lobby_cars` (RLS on, no client access) and `racing_set_car(room, vehicle, paint)`: joined drivers of a waiting racing room only,
    checked against the car list and paint range of `engine/vehicles.ts` (`_racing_car_ok`; a test compares the two), rate limit
    `racing_car` 30/min, `already_started` once the race runs. `game_state` gives the joined drivers' cars as `lobby.cars`; the race view
    gives `cars`; `racing_submit_open` gives the driver's `car` to the Edge Function.
  - Quick match of an autoStart game (racing, subway): `game_rooms.auto_start_at`, set by the trigger `game_rooms_auto_start` to 20 s after
    the room starts waiting (built, or "play again"), cleared when it starts. `game_state` starts a room whose time ran out with at least 2
    drivers (lazy, like the room engine's other timers) or turns it into an ordinary lobby; `lobby.auto_start_at` drives the countdown.
    Trivia, word chain and memory quick matches are unchanged (the host starts them).
  - Host hand-over also on the results screen (90 s gone, same rule as the lobby); `game_transfer_host(room, target)` for the host (lobby or
    results), rate limit `game_host` 20/min, lock order participant row → room as in `game_leave_room`.
  - Rollback `supabase/rollback/20261214000000_racing_lobby.down.sql` puts back `game_state`, `_game_autostart`, `_racing_view`,
    `racing_submit_open` unchanged and drops the rest (run it before the phase 3 rollback). Local verification
    `supabase/verification/local_racing_lobby.py`: 89 checks (grants, cars and refusals, lock at start, rate limit, quick-match timer for
    racing/subway and not trivia, a third driver joining the waiting room, too few drivers, "play again", hand-over by hand and after 90 s
    on the results screen, other games, rollback and re-apply). The Phase 7 games script and the subway script give the same results with
    and without this migration.
- Edge Function `racing-verify`: replays with the lobby car; a phone that sends another car is refused (`car_mismatch`) before the replay.
- Client: `RacingLobby` (car chips, paint swatches; each tap goes to the server, taps in a row send only the newest; the phone's practice
  car is offered on the first visit; the choice is kept as the phone's preference), the car under each driver's name (`RacingPlayerCar`),
  generic `Lobby` / `PlayerTag` slots of a game module, the quick-match countdown in the lobby (and a fetch when it runs out), "Make host"
  next to "Remove" for the host, the race uses the lobby car for itself and for the ghosts. Turkish and English.
- Tests: `npm test` 1068/1068 (new: 2 verifier handler, 2 mappers, 1 service); `i18n:check` 63/63.

Checked in a desktop browser (web export, headless Chromium, 390×844, a harness page that was **not committed**): the lobby with three
drivers in Turkish and English (long names cut with an ellipsis, buttons fit), the countdown "Quick match: the race starts in 11 s…" →
"the race is starting…", the first visit sends the phone's car, two taps send two choices in order, "Make host" asks before handing over.
No page errors. **Not checked:** a phone; the real lobby against the live server before the merge.

**Live** (after the merge, PR #63 `a17e06a`; Deploy applied the migration and `racing-verify`): `SBT=proxy-injected python3 supabase/verification/live_racing_lobby.py` 39/39 (2026-12-12, 10 throwaway users, deleted afterwards; user / room / run / car counts equal before and after): lobby cars and refusals (not in the room, unknown car, paint 8), seven cars picked at once and seen by everyone, hand-over by hand both ways and refused for a non-host; 8 drivers in one room, the last seat starts the race, cars locked, the race view has the lobby cars (none for the late driver), another car than the lobby's `car_mismatch`, all 8 tapes verified with the replay's time, places follow the times, every run records its car; **ghosts: 8 phones at 5 Hz for the whole race (~85 s): 3154 packets sent (~37/s), 22 078 delivered of 22 078 expected (each to the 7 others, ~260/s): 100 % per pair, no throttling seen**; host gone 90 s on the results screen → another driver is host and can play again; quick match: two drivers matched, the room started by itself after ~20 s with their lobby cars. Verification round trips 1.4–2.9 s for 8 at once (measured through the sandbox proxy: NOT real latency). The Phase 2–3 live test `live_racing.py` was run again afterwards: 29/29. The Realtime usage on the dashboard was not read.

## 10. What Phase 5 contains

> **Replaced on 2026-12-22 (§13):** cars, track look, sounds, camera and dial below are history; the Kenney files are gone.

Sources (inspected 2026-12-12): Kenney **"Car Kit" 3.1** (CC0) for the cars and Kenney **"Starter Kit Racing"** (CC0 models and sounds)
for engine / skid / impact sounds. kenney.nl refuses automated downloads from the build machine; the Car Kit came from an unmodified copy of
the released pack on GitHub (with Kenney's `License.txt`). The Quaternius Cars Pack (CC0) was not used (its Google Drive was over quota).
Licence record: `src/features/games/games/racing/assets/THIRD_PARTY.md`.

- **Cars:** `tools/racing/bake_cars.py` bakes five Car Kit models into small GLBs **without textures** (React Native has no glTF image
  decoder): the palette texture is sampled per vertex (linear vertex colours); the body colour becomes a `paint` material whose vertex
  colours are a grey shading factor, so the player's paint is multiplied in and Kenney's gradient stays; head and tail lamps get their own
  materials (headlights at night, red brake lights); identical vertices welded; front and back wheels share one mesh. The GLBs are stored as
  base64 in `rendering/carMeshes.data.ts` (~270 KB of source, ~37–44 KB per car) so nothing is read from the file system at run time.
  `rendering/carGlb.ts` reads them (pure TS: no three.js, no TextDecoder, no image decoding) and `rendering/meshCar.ts` builds the same
  `CarModel` as before: steering pivots and spinning wheels from Kenney's named wheel nodes, scaled uniformly to the car's length but never
  wider than 12 % over its width (physics is unchanged). If a model is missing or unreadable, the procedural car of phases 1–4 is drawn.
  Mapping: Aurora GT = `sedan-sports`, Vortex R = `race`, Nomad X = `hatchback-sports`, Falcon S = `sedan`, Pulse E = `race-future`.
  Ghosts use the same models (see-through, glow in their paint); the ghost marker floats above the model's roof. 1 950–2 090 triangles and
  6–8 draw calls per car (procedural: 9).
- **Track dressing** (`rendering/trackDressing.ts`, procedural, one draw call): a roofed grandstand with a crowd after the finish line on the
  side where the ground is lower (the crowd thins out on lower quality), flags on the straights, yellow chevron boards (">>", pointing the
  way the road turns) behind the barrier on the outside of sharp corners. Everything stands behind the barriers; buildings and trees keep
  out of the grandstand.
- **Sounds** (`audio/mix.ts` pure, `audio/useRacingSound.ts` with `expo-audio`; m4a because iOS cannot play Ogg): engine loop whose pitch
  follows a made-up six-gear rev curve (rate 0.6–2, no pitch correction), tyre skid while drifting / sliding / braking hard, a nitro rush
  (made here, `tools/racing/make_nitro_sound.py`), a crash sound on wall and car hits (louder with the impact speed). At most 15 level
  changes per second reach the native players, only when they changed audibly. Pause, results, leaving and the app going to the background
  silence everything. A speaker button next to the pause button (practice) and above the minimap (online race) turns sounds on or off;
  the choice is kept with the racing preferences (`sound`). Every audio call is guarded: the race never depends on sound.
- **Not done: post-processing on High.** A bloom/colour pass needs extra render targets in expo-gl, costs fill rate on every frame and
  is untested on iOS; the owner's priority order puts smooth play above visual extras, so it was left out deliberately.
- Tests: `npm test` 1079/1079 (new: 3 car-model reader tests: every car readable, four wheels on the right axles, on the ground, under 3 000
  triangles, damaged files refused; 8 sound-mix tests); `i18n:check` 63/63. The verifier bundle was rebuilt only because a comment in
  `engine/vehicles.ts` changed (the bundle differs in its source-hash line only).

Checked in a desktop browser (web export, headless Chromium, software GL, harness pages **not committed**): the five cars side by side with
the procedural ones (paint, lamps, brake lights in red, wheels), each circuit from above (grandstand on the lower side, flags, chevrons) and
in a practice race on all three circuits (no page errors). Sounds, by watching the page's audio elements: the engine starts idling at the
countdown, its rate moved between 0.60 and 1.93 with drops at gear changes (121 rate changes in ~15 s), nitro played while it burned and
stopped after, the impact and skid sounds played on a wall hit while drifting, pause stopped every loop, and with sound turned off nothing
played. Scene budget (same harness, 8 cars on the grid, before → after, draw calls / triangles): City Night High 35 / 40.3 k → 32 / 49.4 k,
Low 35 / 35.4 k → 32 / 41.2 k; Coastal Highway High 22 / 104.2 k → 21 / 112.7 k, Low 22 / 69.2 k → 21 / 75.1 k; Mountain Pass High 23 /
174.6 k → 21 / 183.5 k, Low 23 / 97.6 k → 21 / 104.1 k. **Not checked:** any phone (sound on iOS, the engine pitch with AVPlayer's
varispeed, the short gap when a loop restarts, the silent switch, frame rate), how the sounds actually sound (the sandbox has no speakers).

## 11. What Phase 6 contains (rewards)

Rewards are booked **only by the database**, from results the server already wrote; the phone never reports XP or coins.

- **Migration** `supabase/migrations/20261215000000_racing_rewards.sql` (rollback `supabase/rollback/20261215000000_racing_rewards.down.sql`,
  run it **before** the phase 4 rollback; it puts the phase 4 bodies of `_racing_car_ok`, `racing_set_car` and `_racing_view` back word for word).
  Tables `reward_profiles` (one row per user: xp, coins, races, wins, podiums, streak), `reward_events` (every booked reward and every coin
  spent; one racing reward per session and user, unique index), `reward_items` (the six reward paints with level and price),
  `reward_unlocks`. RLS on, every privilege revoked from `anon` / `authenticated`: clients read only through `rewards_me()`.
- **When a reward is booked:** trigger `game_sessions_racing_award` after a `racing` session goes from `in_progress` to `completed` (the room
  engine's own finish, after `racing-verify` wrote the verified runs). Each driver of a race with at least two drivers gets:
  finished: XP = 40 + 10·laps + 20·(drivers − place) + 50 for a win + 25 for the first finished race of the Istanbul day;
  coins = 10 + 5·(drivers − place) + 15 for a win. Did not finish: 10 XP, 0 coins. Left the race: nothing. One-driver races, practice and
  other games: nothing. At most **20 rewarded races per Istanbul day**; later races are booked as `capped` with 0 / 0 (so the event shows why).
- **Level:** reaching level L needs 50·L·(L − 1) XP in total (level 2 at 100, level 5 at 1 000, level 10 at 4 500), capped at 99.
  Streak: days in a row with a finished or not-finished race (Istanbul days); `best_streak` keeps the record.
- **Achievements** (computed from the profile, nothing stored): first race, first win, 10 podiums, 25 races, 10 wins, 7-day streak, level 10.
- **Unlocks:** `rewards_unlock(item)` under a row lock on the profile: `not_found`, `already_owned`, `level_too_low`, `not_enough_coins`;
  the coins are taken and an `unlock` event with negative coins is written in the same transaction (two unlocks at once cannot spend the
  same coins: tested). Six paints (`PAINTS` 8–13: neon pink, neon cyan, chrome, gold, lime, copper; levels 1–5, 60–300 coins).
  `racing_set_car` refuses a locked paint (`item_locked`); paints 0–7 stay free. The practice screen falls back to paint 0 for a paint
  this account does not own.
- **Client:** `src/features/rewards/engine/rewards.ts` is a pure mirror of the SQL (parity with `supabase/verification/racing_rewards_table.json`:
  480 race cases + 23 level cases, and the constants / items are read from the migration in a test). The mock rewards service was
  replaced by `SupabaseRewardsService` (`rewards_me`, `rewards_unlock`); without a backend or in demo mode the Profile > Rewards page shows
  demo progress that owns nothing. The race results card shows "+XP · +coins", the first-race-of-the-day bonus, the daily cap, level-up
  and streak; the lobby shows reward paints dimmed with a lock until they are unlocked.
- **Checks:** `supabase/verification/local_racing_rewards.py` **94/94** on local Postgres 16 (grants and RLS, SQL vs table, the award flow
  through `racing-verify`'s functions, booked once, bonus once a day, left / one driver / other games give nothing, daily cap, streak,
  unlocks and refusals, parallel double spend, lobby paints, rollback and re-apply). `npm test` 1095/1095, `i18n:check` 63/63.
  **Not checked live:** the management API token of this session returned "JWT could not be decoded", so the live test after the merge
  could not be run. Deploy applied the migration ("Applying migration 20261215000000_racing_rewards.sql") and redeployed `racing-verify`.

## 12. What Phase 7 contains (device readiness, quota, performance, landscape)

### 12.1 Landscape
`expo-screen-orientation` (~58.0.4, "Included in Expo Go" in the SDK 58 docs) turns the two race screens (practice and online race) to
landscape while they are open and back to portrait when they close (`components/orientation.ts`, `useRaceOrientation`). The 3D view is
built only after the turn settled (~400 ms) so the GL buffer is created at the final size; `RacingStage` also resizes if the drawing
buffer changes later. A phone button next to the speaker switches landscape / portrait during the race, and the practice menu has the same
choice; it is kept with the racing preferences (`landscape`, default on). iOS may ignore the lock (Expo's docs warn about this), so both
layouts work: in landscape the minimap is smaller, the centre messages sit below the lap pill and the speedometer moves down between the
pads. Checked only in a desktop browser at 844 × 390 and 390 × 844 (screenshots, no overlap); **not on a phone**.

### 12.2 Performance tuning
Trees and rocks are split into a 3 × 3 grid of instanced meshes (`rendering/chunks.ts`) so the camera skips the parts behind it;
palm and pine trunks have no caps (never seen); Medium terrain resolution 104 → 88. Measured in Node with the real scene builder
(environment only, no cars), triangles **in the chase camera's view**, average of 24 points around each circuit, before → after:

| Circuit | Quality | Portrait | Landscape |
| --- | --- | --- | --- |
| Coastal Highway | High | 59.2 k → 31.6 k | 59.2 k → 36.2 k |
| Coastal Highway | Medium | 48.2 k → 22.7 k | 48.2 k → 25.9 k |
| Coastal Highway | Low | 26.5 k → 15.3 k | 26.5 k → 17.1 k |
| Mountain Pass | High | 136.4 k → 59.0 k | 136.4 k → 81.6 k |
| Mountain Pass | Medium | 106.4 k → 42.0 k | 106.4 k → 58.2 k |
| Mountain Pass | Low | 62.0 k → 26.4 k | 62.0 k → 35.9 k |

City Night is unchanged (buildings were already cheap). Draw calls for the environment rise (Coast 6 → 13, Mountain 4 → 20), still far
under the budget in `docs/MOBILE-3D-PERFORMANCE.md`. No frame rate was measured on a phone.

### 12.3 Free-plan quota (estimate from the phase 4 load test)
Free plan (supabase.com pricing, read 2026-12-12): 2 M Realtime messages, 500 000 Edge Function invocations a month, 500 MB database.

- **Realtime** (the limit): 8 drivers × 5 Hz for ~85 s sent 3 154 ghost packets and caused 22 078 deliveries (phase 4, §9). Counting
  every sent and delivered message, one 8-driver race ≈ 25 k messages → **about 80 such races a month**; a 2-driver race ≈ 1.7 k → about
  1 100 a month. Lobby and room hints (`game:<room>`) add a few dozen per race.
- **Edge Functions:** one `racing-verify` call per finished driver (up to 3 retries): 8 per 8-driver race → ~60 000 races a month.
- **Database:** per driver a `racing_runs` row (~120 B) and a `reward_events` row (~340 B, its `detail` JSON), per race a `game_sessions`
  row (~0.9 KB, local `pg_column_size`), plus indexes: roughly 10 KB per 8-driver race → ~50 000 races in 500 MB.

So with ghosts at 5 Hz the Realtime quota runs out first, after roughly 80 full rooms a month. If that becomes a problem: drop ghosts to
3 Hz (−40 %), or send ghosts only to the nearest 3 drivers. **Not read:** the project's usage dashboard (no working management token).

### 12.4 Device tests
Not possible in this environment (no phone). The owner's checklist is `docs/RACING-DEVICE-TEST.md` (one iPhone and two phones together).

## 13. The new look (2026-12-22)

Engine rules, physics and the server are unchanged; only `engine/{quality,tracks,vehicles}.ts` got new look data (so the verifier bundle was rebuilt).

- **Files:** `assets/racing/{cars,world}/`, licences in `assets/racing/THIRD_PARTY.md`; the table is `rendering/assetFiles.ts`, the loader
  `rendering/assets.ts` (only the circuit and cars a race needs; a car whose files fail is drawn by the procedural `carModel.ts`).
- **Cars** (`pbrCar.ts`): nodes `body`, `body_lod`, `well`, `wheel_front/rear`, `brake_front/rear`; colour, normal and surface pictures, a PNG
  mask (R paint, G roughness, B lamps). Rebuild: `tools/racing/build_cars.py` → `paint_cars.py` → `finish_cars.py`.
- **Track** (`trackMesh.ts`, `environment.ts`, `trackDressing.ts`, `shading.ts`): the shaders share one light model; every shader ends with
  `OUTPUT_GLSL`, which tone-maps only when it draws straight to the screen. `mirror.ts` draws the wet city's reflection (Medium and High).
- **Picture** (`post.ts`): bloom, ACES, grade, FXAA (expo-gl has no multisampled targets), radial blur, nitro streaks. It is probed once and
  switched off if the phone cannot do half-float targets. Low draws without it.
- **Camera** (`chaseCamera.ts`): only angle, distance and height are smoothed, never the world position (that lag was speed / rate = 5 to 6 m).
- **Sound** (`audio/mix.ts`, `useRacingSound.ts`): four engine layers blended at equal power, one voice per car, an electric motor for Pulse E,
  gear shifts, wind, nitro ignition. Made by `tools/racing/make_sounds.py`.
- **HUD:** `SpeedGauge.tsx`, `CarPicture.tsx`, `RacingLoading.tsx`.
- **Tests:** `rendering/__tests__/assetFiles.test.ts` (files, budgets, sizes), `chaseCamera.test.ts` (distance), `audio/__tests__/mix.test.ts`.
- **Checked** in desktop Chromium (software GL): three circuits, five cars, three quality levels, the real web build upright and wide.
  **Not checked:** any phone; how the sounds actually sound; ghosts with real players in the new look.

## 14. Pace and display (2026-12-22, after the owner's report of stutter on an iPhone 14 Pro)

- **60 pictures a second** at most (`tooEarly`): a 120 Hz screen no longer asks for twice the work.
- **No MSAA** (`msaaSamples={0}`): expo-gl's default on iOS is 4 samples, also on Low. Medium and High have FXAA.
- **Resolution** follows the level, and the time of a finished picture is measured once behind the loading card (`settle`), because
  expo-gl never tells JavaScript that the graphics chip is behind. The drawing size comes from the layout (`bufferOf`), so it is right after
  turning the phone or a level change.
- **Display** (`hudStore.ts`): the stage writes the numbers ten times a second into a store; the clock, place, gauge, map dots and messages each
  follow only their own. The screen, the stage and the buttons are no longer rendered again with them.
- **Nothing is built or compiled during a race** (second report, same day): the level is chosen behind the loading card. `view.warm()` draws
  every flame, spark, ribbon and see-through car there once, `view.verify()` looks for a black picture there, and online the cars of the
  other drivers are loaded there (`OnlineRace.vehicles`). A restart shows the card again for a moment.
- **Falling behind while racing** (`kit/stage/relief.ts`): the 3D picture gets softer in three steps (88, 78, 70 % a side, the display stays
  sharp), or the wet road's mirror and far wheels rest. If all of it was not enough, the next race starts one level lower.
- **No pile of pictures** (`kit/stage/screenQueue.ts`): at most two are on their way to the graphics chip.
- **Sound**: one engine or road loop per frame gets a new level, each at most ten times a second, and only for a change one can hear; a loop
  that is silent for a moment keeps running unheard, because starting and stopping costs more.
- Fixed on the way: messages such as "last lap" were compared with the wrong clock and never showed.
- **Not checked:** any phone.

## 15. Six worlds (2026-12-25, owner's request: complete world rebuild)

Physics, modes, cars and the layout of the three old circuits are unchanged. Their surroundings were thrown away and made anew, and three circuits
were added: `neo_city` (2300 m, an elevated road at 18 m, a tunnel), `canyon_rise` (2395 m, from 8 to 54 m, two bridges, a tunnel) and
`desert_mirage` (3311 m, a bridge, a tunnel). The server knows them since `20270202000000_racing_worlds.sql`.

| World (`look.kind`) | Circuit | What it has |
| --- | --- | --- |
| `city` | City Night | streets beside the road with crossings, parked and moving cars, shops with neon, towers with lit windows, wet mirror |
| `coast` | Coastal Highway | turquoise sea with foam, beach and boardwalk, palms, marina and yachts, villas, hotels, islands, lighthouse |
| `forest` | Mountain Pass | mixed forest with undergrowth, lake, stream, waterfalls, cabins, watchtowers, hikers, sun shafts, mist |
| `neo` | Neon Metropolis | giant towers, holograms, light bands, flying cars, skyways, wet mirror |
| `canyon` | Red Canyon | mesas, arches, river, waterfalls, cable bridges, snow peaks far away, storm with lightning |
| `desert` | Desert Mirage | dunes, solar fields, domes, reactors, wind turbines, space port, dust and heat haze |

- **Where:** `rendering/environment.ts` puts a world together from `rendering/scenery/`: `ground.ts` (the shape of the land; it never stands above the
  road), `surfaces.ts` (sky, land, water, streets, air), `kit.ts` (`Herd`: one instanced mesh per model that picks near, far and hidden by the
  camera; people, plants, signs, holograms, glows, mist, waterfalls), `blocks.ts` (glass towers), `worlds.ts` (what stands where), `weather.ts`.
- **People** stand, talk and walk by a vertex shader with a baked rig (`_RIG`), steps tied to the distance walked (RULES.md J.18). They stay behind the barrier.
- **Weather** comes from the race's number (`weatherOf`): online from the session id, so everybody has the same; alone at random. Only what is seen and
  heard changes, never the grip.
- **Camera:** chase, close, cinematic, bonnet (`CAMERA_MODES`); a button in the race and a choice in the settings, kept on the phone.
- **Quality:** Ultra was added (never chosen by Auto). Each level sets people, plants, reach, change to the far models and the weather (`engine/quality.ts`).
- **Sound:** a loop for each world, waterfall near by, rain, thunder 1.4 s after the lightning, a tunnel that shuts the world out (`audio/mix.ts`).
  Levels fade, they do not switch. Apart from the engine the sounds travel in the packs (`packedSound`), because an update may hold only 1000 files.
- **Loading:** one pack per world (`racing-<world>.bin`, 3.5 to 5.5 MB) plus `racing-worlds.bin` (what several use); only the chosen world is read and all of it
  is let go afterwards.
- **Making the files again** (Blender as a Python module, sources from mint.gg, Poly Haven and ambientCG, all CC0, `assets/racing/THIRD_PARTY.md`):
  `build_models.py` (list: `models.json`), `build_cards.py` → `build_plants.py`, `build_skyline.py` + `build_panorama.py` → `build_sky.py` → `build_env.mjs`,
  `make_ambience.py`; then `node tools/packs.mjs`.
- **Looking at it without a phone:** `node tools/racing/preview/run.cjs <out> <circuit> <level[@weather number]> 844x390 <what>...` (`tour` = all worlds in one renderer).

Measured in desktop Chromium with software GL (this is a simulation; it counts work, it says nothing about a phone's frame rate). Mean / most of a lap:

| World | High: draw calls | High: thousand triangles | Low: draw calls | Low: thousand triangles |
| --- | --- | --- | --- | --- |
| City Night | 137 / 152 | 499 / 596 | 86 / 97 | 247 / 319 |
| Coastal Highway | 101 / 124 | 337 / 481 | 63 / 82 | 200 / 263 |
| Mountain Pass | 108 / 117 | 267 / 322 | 73 / 83 | 164 / 198 |
| Neon Metropolis | 116 / 129 | 317 / 395 | 58 / 65 | 165 / 182 |
| Red Canyon | 102 / 114 | 309 / 339 | 69 / 76 | 189 / 201 |
| Desert Mirage | 95 / 108 | 346 / 396 | 56 / 63 | 220 / 239 |

Before (2026-12-22, High): city 69-75 calls / 212-254, coast 57 / 435, mountain 54 / 226. Memory after leaving: 0 geometries, 0 textures, 0 shader programs in each of
the six worlds, one after the other in the same renderer.

**Not checked:** any phone (frame rate, heat, memory, how the sounds sound), an online race on the new circuits with real people.

## 16. Rivals, steering and music (2026-12-30)

- **Alone means against rivals:** up to five drivers of the computer (three on an old phone), off / easy / medium / hard (`engine/rivals.ts`). They are real cars of the same race with the same physics
  and contact; they change their line, go round slower cars, use nitro on the straights and are put back on the road when stuck. Slightly pulled towards the player (4 to 7 %), so that there is somebody
  to fight with. Never in an online race; none in drift mode. The race ends for the player 1.6 s after their own finish; whoever is still driving stands in the list as "Yolda".
  Measured over six circuits, two laps, a steady driver: 1st against easy, 3rd against medium, 3rd or 4th against hard; 18 to 58 touches a race.
- **Steering:** two buttons, a slide under the thumb, or the phone itself (`expo-sensors`, `components/useTilt.ts`, `tiltWheel` in `engine/input.ts`); a phone without the sensor or the permission gets the
  slide. The tape already holds the wheel in 1/127 steps, so the judge needs nothing new. Automatic gas by a switch. Also in an online race (gear button).
- **Music** of our own (`race_day`, `race_night`: `tools/games/music.py`), vibration (contact, nitro, lap, checkpoint, landing), both with a switch.
- Pictures of the circuits in the menu (`assets/games/racing/*.jpg`, taken from the game's own scenes), blue dots for the others on the map, a smaller speedometer beside the steering, cards in two columns
  when the phone is on its side, a start camera that looks over the barrier upright.
- **A car nobody drives stops** (`stopInput` in `engine/input.ts`): away, given up or home. Before, the brake stayed held and drove it backwards at 40 km/h.
- Online the list of drivers begins beside the microphone on the left edge, and "Pes et" is in the sheet behind the gear.
- **Settings (2026-12-31):** the screen every game shares (`components/RacingSettings.tsx`, `docs/GAME-KIT.md`), from the menu, the pause and during a race: picture quality, frame rate limit and display,
  sliders for music and effects (kept as 0..1; an old on/off becomes the usual loudness or none), steering, gas, camera, how the phone is held. The old "Sürüş seçenekleri" sheet and the speaker buttons are gone.
- **Not checked:** the tilt of a real phone, how the music mixes with the engine on a phone, frame rate on a phone with six cars.
