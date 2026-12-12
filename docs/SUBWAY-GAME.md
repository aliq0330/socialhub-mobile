# Subway Game (solo game, Phase 7 extension)

A one-hoverboard, two-lap time trial on a floating-city line, ported into the app from the MIT-licensed project **"Subway Game"** by
avenoxai (<https://github.com/avenoxai/subway-game>, (c) 2026 avenoxai). Licence text and the list of changes:
`src/features/games/solo/subway/THIRD_PARTY.md`.

Status: **`UI_ONLY` + local best time** (no server, no account). Simulation and flow are unit-tested (`npm test`); the 3D view was rendered and looked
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
  SoloGamesSection.tsx       "Play alone" section on the Games home (shown in every state, also offline / demo)
  subway/
    engine/   course.ts sim.ts tape.ts      ported 1:1 to strict TypeScript (relative .ts imports, node-testable)
              session.ts                    game flow without keys/audio/DOM (menu, run, replay, practice, take over, cues)
              best.ts                       best-time rules (only a full, won run counts)
              __tests__/subway.test.ts      19 tests (the original's checks + flow + best time)
    rendering/ view.ts rider.ts world.ts architecture.ts effects.ts   ported to strict TypeScript, post-processing dropped
    components/ SubwayGame.tsx (GLView + loop + Session), SubwayControls.tsx (touch pad)
    screens/    SubwayGameScreen.tsx (menu, HUD, pause, replay bar, result)
    assets/replay.m4a                       the original soundtrack (MIT)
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
* **Results never leave the phone.** The server catalogue holds server-judged multiplayer games only (RULES J); a score sent by a client cannot be trusted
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
* A leaderboard is not provided (see above).
