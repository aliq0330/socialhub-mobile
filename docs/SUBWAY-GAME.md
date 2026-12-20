# Subway Game (solo game, Phase 7 extension)

A one-hoverboard, two-lap time trial on a floating-city line, ported into the app from the MIT-licensed project **"Subway Game"** by
avenoxai (<https://github.com/avenoxai/subway-game>, (c) 2026 avenoxai). Licence text and the list of changes:
`src/features/games/games/subway/THIRD_PARTY.md`.

Status (2026-12-12, second step): **multiplayer race for 2–7 riders and server-verified leaderboards were added**, see section 5. The solo game
still runs on the phone alone; only a finished, won run is sent to the server, which replays it before recording it.

Status of the first step (kept as a record): **`UI_ONLY` + local best time** (no server, no account). Simulation and flow are unit-tested (`npm test`); the 3D view was rendered and looked
at in desktop Chromium (software GL); it was **not run on a phone** (no `DEVICE_TESTED`). Details at the end.

## 1. How the original is made (what was studied)

| Part (original file) | What it does |
| --- | --- |
| `course.js` | The track: a closed Catmull-Rom spline through 45 control points, re-parameterised by arc length (`road(s)` returns position, forward/right/up frame, banking and deck width). Banking is a sum of smooth "waves" between control points. Hazard tables: 2 `gaps` in the deck, 9 `jaws` (red rams, steer to the open side), 9 `cuts` (sweeping fan blades). |
| `sim.js` | **The whole game logic, 316 lines, no rendering.** `Run.step(control)` advances a fixed 120 Hz tick. Lap 1 (`road` mode): speed, steering, jump, hazards; every tick records a *sample* (position, orientation, time, distance). At the end of lap 1 the road falls away (`gate`) and the board flies in (`flight` mode). It can *catch* a sampled segment of its own first lap (3D nearest-segment search) and then grinds along it (`rail` mode) advancing by **distance**, so crossing another strand never changes the active one. Flip goes under the rail, jump / flip release it. Blades kill unless dodged. Reaching the end of the rail ends the run; the **ghost** follows the recorded samples with a head start and a varying pace; the margin in metres decides win or loss. |
| `tape.js` | `pilot(t)`: the recorded winning inputs (steer windows, jump and flip times). It feeds *the same* simulation as the player, for the menu demo, the replay and the tests. |
| `play.js` | Game flow: menu, run, result, retry, practice from a checkpoint (`B`), start at the knot (`K`), replay (`P`), take over from the replay (`T`); keyboard; WebAudio engine hum; HUD cues. |
| `view.js` | Chase camera (many cinematic overrides by distance along the track), lights, the draw call. |
| `architecture.js`, `world.js`, `rider.js`, `effects.js` | Everything is **procedural**: vertex-coloured batches for deck, towers, aqueducts, shrines and the sun clock; GLSL for the sky, waterfalls and cloud decks (one 512×512 noise `DataTexture`); the rider is lofted shapes with two-bone IK; light trails are camera-facing ribbons and one `InstancedMesh` holds every spark. No model, texture or font file. |
| `post.js` | Bloom and vignette through half-float, multisampled render targets (5 passes). |
| `sound.py` + `replay.m4a` | The replay soundtrack was synthesised offline (NumPy/SciPy) and mixed to a 960 KB AAC file. |
| `test.js` | 41 release-timing trials, determinism, collisions, strand locking. |

Why this design is good for us: the simulation is deterministic and pure (no `Date`, no randomness, no DOM), so it runs in `node --test`, on a phone
and in a replay without change.

## 2. What was added to the app

```
src/features/games/solo/
  catalog.ts                 solo games by id (not in the server catalogue)
  SoloGamesScreen.tsx        "Play on your phone" page (/games/solo): Subway and Racing practice cards; the Games home links to it from every state, also offline / demo
src/features/games/games/subway/      (moved here from solo/subway on 2026-12-13; the whole game now lives in one folder)
  engine/   course.ts sim.ts tape.ts      ported 1:1 to strict TypeScript (relative .ts imports, node-testable)
            session.ts                    game flow without keys/audio/DOM (menu, run, replay, practice, take over, cues)
            best.ts                       best-time rules (only a full, won run counts)
            __tests__/subway.test.ts      19 tests (the original's checks + flow + best time)
  rendering/ view.ts rider.ts world.ts architecture.ts effects.ts   ported to strict TypeScript, post-processing dropped
  components/ SubwayGame.tsx (GLView + loop + Session), SubwayControls.tsx (touch pad)
  screens/    SubwayGameScreen.tsx (menu, HUD, pause, replay bar, result), SubwayLeaderboardScreen.tsx
  assets/replay.m4a                       the original soundtrack (MIT)
  room.ts     the room's view of a race as the server describes it (was engine/subway.ts)
  SubwayRaceView.tsx SubwayResults.tsx    the multiplayer views registered in games/registry.ts
  store.ts labels.ts THIRD_PARTY.md
app/games/solo/subway.tsx    route; ROUTES.gameSolo(id); full screen, header hidden, swipe-back off (RULES C.5)
```

Texts: `games.solo.*` in `src/core/i18n/locales/{en,tr}/games.ts` (both languages, HUD cues and failure hints included).

### Mobile controls (replaces the keyboard)

| Original key | Touch |
| --- | --- |
| A / D, ← / → | hold **left** / **right** buttons (bottom left) |
| Space | **Jump** button (jump, or detach from the rail) |
| F / Shift | **Flip** button |
| W / S | small **boost** / **brake** buttons |
| R / B / K / P / T / Esc | Retry / Practise the previous sector / Practise the knot / Watch the winning line / Take control here / Menu (buttons on the cards) |

The buttons use `react-native-gesture-handler` (never `PanResponder`), react on touch-down and keep working while the other thumb holds a steering
button (RULES C.7). A jump or flip tap is latched until the next 120 Hz step, so a very short tap is never lost. Leaving the app pauses a run.

### What was changed on purpose

* **No post-processing.** The five-pass bloom/vignette pipeline needs half-float multisampled targets; a phone gets the scene drawn straight to the
  screen with ACES tone mapping (`view.ts`). The look is flatter than the original's glow.
* **Render scale 0.7** (`RENDER_SCALE` in `SubwayGame.tsx`): the GL buffer is 70 % of the screen's pixels and scaled up, to protect the frame time of
  the large transparent sky/cloud layers. Not measured on a device: tune it after a first run on a phone.
* **No engine hum / effect sounds.** They are WebAudio synthesis, which React Native does not have. The replay soundtrack plays through `expo-audio`
  and the replay follows its clock, exactly like the original. A native synth would be a separate task.
* *(Superseded on 2026-12-12 by section 5: runs are now verified by the server.)* **Results never leave the phone.** The server catalogue holds server-judged multiplayer games only (RULES J); a score sent by a client cannot be trusted
  (J.1), so a global leaderboard would need server-side replay of the input tape (a later task). The best time is kept in AsyncStorage
  (`games.solo.subway.best.v1`).
* The ghost after the end of the rail keeps its last orientation (the original reused the player's); it is scaled to zero there, so nothing is visible.

## 3. Budget (measured on the built scene, desktop Chromium, software GL)

32 draw calls, about 155 000 triangles, 32 geometries, 1 texture, 12 shader programs. Building the whole world takes about 0.26 s on desktop V8; on a
phone's Hermes it is a one-time cost behind a "Building the city…" card (not measured).

## 4. Not verified

* **No physical device run.** Frame rate, memory, touch feel, button sizes, expo-gl shader compilation, expo-audio replay sync: unknown until an iPhone run.
* The 3D view was rendered in desktop Chromium through software GL (portrait 390×844) at several moments of a replay and of a live run; no console error.
* Expo Go: `expo-gl` and `expo-audio` are part of Expo Go; the asset is bundled with the update.
* Web: the page builds with the app (`expo export --platform web`); touch/keyboard feel on the web was not checked (there is no keyboard mapping).
* Landscape: the screen is portrait (the app is portrait-locked).
* A leaderboard is not provided (see above). *(Superseded on 2026-12-12: section 5.)*

## 5. Multiplayer race and server-verified leaderboards (2026-12-12)

### What the owner asked for
Up to 7 people in the same race; the person who opens the room picks the number of riders; when everyone is in, the race starts by itself with
3-2-1; at the end the group gets a ranking of its own; leaderboards for the solo game and for races, each as best of the day, the week, the year and
all time; results kept on the server.

### How a time becomes trusted
The phone never sends a time. It sends its **input tape**: for every 1/120 s step one control code (steer, throttle, jump, flip), run-length encoded,
one list per attempt (`engine/race.ts`, `encodeAttempt`). The Edge Function **`subway-verify`** (`supabase/functions/subway-verify/`) replays the tape
with the *same* engine code (`engine.bundle.js`, built from `course/sim/tape/race.ts` by `npm run subway:verifier`; a test fails when the bundle is
older than its sources) and records only the time of the replay:

* **Solo:** one attempt that finishes and beats the ghost. The exact recorded winning line (`pilot`) is refused.
* **Race:** a crash puts you back at the last checkpoint before the crash (`checkpointTick`, the same rule as "practise the previous sector") after
  `RESPAWN_DELAY` = 1 s, and the clock keeps running. Official time = Σ (time until each crash + 1 s) + time of the last attempt. The verifier
  re-simulates the earlier attempts to find every respawn point, so a tape whose crash points do not match is refused (`mismatch`).
* Limits: 30 attempts, 6 000 steps per attempt, 160 000 steps per tape, 256 KB per request, 30 submissions per 10 minutes per user
  (`chat_limits.subway_submit`). About 25 ms of CPU per full run (node).
* The function checks the caller with `/auth/v1/user`, then calls `subway_submit_open` (rate limit, room/rider state) and
  `subway_submit_record` (service role only; a client cannot call either). Results: `subway_runs` (no client access).

### Room rules (SQL, `20261212000000_subway_race.sql`)
* `games` row `subway`, 2–7 seats, no spectators, manifest `autoStart: true`. `_game_join` starts the room by itself when the seats are full
  (`_game_autostart`); the host may still start earlier with at least 2 riders.
* Phase `countdown` (6 s on the server clock; the phone shows 3-2-1-GO! in its last seconds) → `race`.
* The first finisher sets the cut: min(3 minutes, their time + 1 minute). The room's deadline is the cut + 5 s grace; whoever has not finished
  then is `dnf`. A finish that claims more than (server elapsed + 2 s) is `too_fast`, one past the cut `too_slow`.
* Giving up (`giveup`) or leaving makes a rider `dnf` / `left`. When nobody is still racing, the room ends: place by time, equal times share a
  place; points (n − place + 1) × 100; the usual game results (rank, win for place 1) are written once.

### Ghosts (other riders on the track)
Private Realtime topic `game:<room>:ghost`, event `pose`, allowed only for joined players of a waiting or running subway room
(`can_use_subway_ghost`, two `realtime.messages` policies). Each phone samples its pose 10 times a second and sends a packet every
max(0.7 s, 0.2 s × riders); others draw it `ghostDelay` seconds in the past with interpolation (`engine/ghost.ts`, `GhostTrack`). Packets are
validated on receipt (size, numbers, known rider). Ghosts are only a picture: they decide nothing.
Quota (Free plan: 100 messages/s, 2 million/month): a full 7-rider room sends about 5 packets/s and Realtime delivers each to 6 others
(about 30 deliveries/s); a 1-minute race ≈ 2 000 deliveries, i.e. roughly 1 000 seven-rider races per month before ghosts alone reach the
monthly quota. An estimate, not measured on the dashboard.

### Leaderboards
`subway_leaderboard(mode, period, lim)`: each user's best verified time in the period, ranked (`solo` = won one-attempt runs; `race` = finished
race times). Day, week (Monday) and year start at midnight **Europe/Istanbul**; blocked users are hidden both ways; the caller's own row comes
back as `me` even outside the list. Screen: `SubwayLeaderboardScreen` (`/games/solo/subway-leaderboard?mode=`), reached from the solo menu,
the game detail and the race results.

### Client
`games/subway/SubwayRaceView.tsx` (full screen while playing: `fullScreen: true` in the games registry), `SubwayResults.tsx` (places, times,
attempts above the common results), `games/subway/components/RaceStage.tsx` (GL + `RaceSession`, frozen until the server start time),
`useKeyboardControls.ts` (web: arrows/WASD, Space, Shift/F), lobby text "starts by itself when N more riders join", create-room rider count
2–7. A finished run is sent up to 3 times on network errors; "Send again" stays on the card.

### Verification (as run on 2026-12-12)
* `npm test` 981/981 (engine, verifier bundle = source, ghost packets, parity of SQL and client, service calls); `tsc` clean; `i18n:check` 63/63.
* `supabase/verification/local_subway.py`: **95/95** on a local Postgres (grants, RLS, auto start, countdown, race, too fast/slow, give up, ties,
  leave, time up, early host start, ghost policies, leaderboards with the Istanbul day boundary, rate limit, rollback and re-apply).
  `local_games.py`: 183/183 (the earlier games unchanged).
* **Live** (`supabase/verification/live_subway.py`, three throwaway users, deleted afterwards, the deployed function version 3): **32/32**: auto
  start at 3/3, countdown ~6 s, a non-player refused the ghost topic, ghost pose delivered between players, `not_racing` before the start,
  `too_fast`, recorded line and tampered tape refused, give up, A 38.908 s verified and B 42.475 s with one crash verified, group ranking
  1/2/3, cut ≈ 100 s, leaderboards (race/day, solo/week, own row), solo run recorded, client cannot call the record function or read
  `subway_runs`, no session = 401. Run twice (the second time against the redeployed function).
* Web build against the live project, desktop Chromium (software GL), throwaway users (deleted): game detail, create room (rider count 2–7),
  lobby text, solo menu, leaderboard with a verified row, race view with countdown "3", standings, "GO!", crash and respawn; no page errors.

### Honest limits
* **No phone run** (`DEVICE_TESTED` not claimed): frame rate with up to 6 ghosts, touch feel, Hermes speed of the replay are unknown.
* **Determinism between Hermes (phone) and V8 (server):** argued, not proven on a device. The engine uses only `+ − × ÷`, `Math.sqrt`
  and trigonometry; a test (`race.test.ts`, "other math libraries") moves `sin`, `cos`, `atan2`, `exp`, `acos` and `asin` one unit in the
  last place up and down and the verified time does not change. A device whose math differs more could still see its run refused
  (`mismatch`, shown as "could not be verified").
* **Replay verification proves the inputs can produce the time, not that a person pressed them.** A tool-assisted tape (a bot) is accepted.
  The recorded winning line is refused; small variations of it are not.
* Realtime quota figures above are estimates.

