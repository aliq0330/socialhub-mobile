# Mobile 3D and performance

## Update 2026-12-12: the café's surfaces (pilot): wood grain, tile grout, plaster, weave, brick, and corner darkening

* **What.** A dressed hall can set `VenueDecor.finish`. Its lit, vertex-coloured meshes then use one shared material per venue (`finish.ts`, `finishMaterial`) instead of the plain
  Lambert one. Every vertex carries a material id (`aSurf`: wood, tile, plaster, fabric, brick) and the fragment shader draws the pattern from the **world position**:
  no textures, no UVs, no texture memory. Plus, for the whole room: ambient occlusion by formula (floor towards the walls, walls and furniture sides at the floor, under the
  ceiling, in the corners) and a glancing-angle sheen on wood and tile floors. Detail fades out between 9 and 22 m. Only the café has a finish so far; every other venue is drawn exactly as before.
* **Cost.** Draw calls and triangles are **unchanged** (café, same four views, software GL: 24/24/23/27 draw calls, 32,056 / 32,998 / 26,452 / 33,150 triangles before and after).
  One more shader program (the finish variant of the lit material). Per lit pixel: 1–4 noise lookups by material, plus the occlusion formula, beyond 22 m only the formula.
  Not measured on a phone. If it is too slow, the first levers are: drop the wood `figure` and `pores` terms, set `finish.ao` to 0 (skips the occlusion), shorten the 9–22 m fade.
* **Known risk (desktop view).** The fine wood grain far across a floor can shimmer in motion (aliasing); the fade is meant to hide it. Look for it on the phone.
* Measured only in headless desktop Chromium with software WebGL. Before/after pictures: `docs/images/cafe-finish/`.

## Update 2026-12-12: the beach's open sky (atmosphere), wind, and painted shadows that show

* **Approved budget raise (owner, 2026-12-12).** The beach draws three meshes outside its decoration, all small shaders on one clock (`threeShared.sceneClock`):
  a sky dome (radius 70 m, inside the 80 m far plane: gradient, sun disc and halo, clouds from 4-octave value noise), a sea plane (260 × 90 m, from the shore to the
  horizon: depth colour, swell, crests, swash, sun glitter, sky reflection, haze) and seven gulls (27 vertices; flapping and circling in the vertex shader). The sand is the
  ground's own Lambert material with noise in the fragment shader (no extra draw). The palms, beach grass and flags that move are one more merged mesh (`windMaterial`).
  Measured in desktop Chromium with software GL: 10 → 14 draw calls, ~16.1k → ~17.5k triangles, 3 new shader programs. No textures, no post-processing, no lights added.
* **Cost to watch on a phone:** the sky and the sea are evaluated per pixel over most of the screen (roughly 5–9 noise lookups per pixel). Not measured on a device; if
  it is too slow, the first levers are fewer cloud octaves and no glitter on the far sea.
* **Painted shadows were never drawn** (since the wedding hall, 10p): the soft shapes face down and `shadeMaterial` was one-sided, so a camera above culled every
  `blob` and `pad`. The material is now double-sided; contact shadows under tables and chairs appear in every dressed venue. Outdoors they fall away from the venue's sun
  (`decor/sun.ts`) and are stretched for tall things.


## Update 2026-12-11: dressed venues (the wedding registry office) and seats

* **Decoration is data.** `rendering/three/decor/<venue>.ts` returns `DecorPart`s in engine coordinates; `buildDecor.ts` merges them into one lit and one
  unlit mesh per wall group (static, ceiling, four walls; wall hangings follow their wall's cut-away) plus one *painted shadow* and one *painted light*
  mesh per group that has some: a whole hall is about 16 draw calls. Five venues are dressed: the wedding hall, the courtroom, the cinema hall, the café and the restaurant (each under 3000 parts, ≤22 meshes, checked by their tests; the café and the restaurant are about 1,580 parts and 15 meshes each); the other 11 venues
  keep the plain blockout. The cinema's stepped floor uses `RaisedArea.base` / `fromBack`, the courtroom's witness stand is entered from behind.
* **No shadow maps, no point lights** (expo-gl on a phone). Instead: soft round and rectangular *shadow* shapes (`blob`, `pad`, dark, alpha per vertex) under chairs,
  tables, flower stands and plants and along the walls; *light* shapes (`glow`, `shaft`, additive) for the window beams and the light patches on the floor.
  They are baked-look stand-ins: they do not move and do not follow the people.
* **Seats.** One flat ring per seat in one mesh (one draw call, vertex colours rewritten only when a seat's state changes): green free, red taken, amber reserved
  for the ceremony party, none on your own seat, fading out beyond 8–12 m. A tap on a chair or its ring walks the player there around the furniture
  (A* on a 0.25 m grid, `engine/pathfinding.ts`) and sits; moving the joystick cancels the walk.
* **Hips on the cushion.** A seated avatar's root is moved so the hips bone (measured from the pose, `rig.hipsLocal()`) lies `HIP_ABOVE_SEAT` above the seat's cushion
  top (`decor.seatHeight`, plus the dais height), eased in over 0.3 s. The two constants are tuned by eye in a desktop browser; a phone has not seen them.
* Signs ("Registrar", "Memory wall") are ordinary translated text views projected onto the 3D view, like the name tags; no text is drawn into textures.
* Measured only in a headless desktop Chromium with software WebGL (fps there says nothing). Not measured on a phone.

## Update 2026-12-10: players are their 3D avatars, no 2D map

The primitive avatars and the 2D map described below were **replaced** (kept here as history). Now:
* Every player is drawn with the 3D avatar they made in the creator (`creator_config`, read for the room with
  `list_room_creator_avatars`; default 3D avatar for someone without one). Full rigged model (base GLB + morphs + worn items +
  baked skin) for the **nearest 8** within 14 m including yourself; everyone else, and anyone whose model is still loading, is a
  light figure (4 shared primitives) in their avatar's colours. Models are built **one at a time**, freed 5 s after a player
  leaves the nearest 8 or the room. File bytes and decoded morph deltas are shared between avatars of the same sex; each avatar
  keeps its own parsed scene. Textures are shared.
* Animations are the avatar's real clips: Idle, Walk, Run, Sit idle (chair), Wave, Dance, Clap, Laugh, Cheer (`clipFor`).
* No 2D map, no 2D fallback: if the graphics context fails the view says so and offers a retry.
* **How to measure on a phone (2026-12-10):** Expo Go's developer menu (SDK 58) has no performance monitor, so the room has its own
  overlay. Tap the **pulse button** at the top right of a 3D room (next to the settings gear; it is outlined while on): three lines appear (tap again to hide).
  They show frames per second, the worst gap between two frames in the last second, how long drawing itself took (JavaScript side),
  how many players are drawn as full avatars, triangles and draw calls of the last frame, and how long full avatars took to appear
  (last, average, slowest). Pure helpers: `rendering/three/perfMeter.ts` (unit-tested). The overlay is off by default and keeps nothing.
  Suggested run: alone in a room; with the demo café bots (4 players); while walking, running and turning the camera; note the first
  avatar load time. Numbers measured in the sandbox browser (software WebGL: 12 fps, 235k triangles for 4 players, 95 draw calls,
  0.4–1.4 s per avatar) say **nothing** about a phone's speed; only the triangle count and draw calls are device independent.
* **Cost (not measured on a phone):** one full avatar is 45k–112k triangles with up to ~70 bones, so 8 full avatars can reach
  ~0.4–0.9 M triangles, well above the budget in this file. Verified only in headless desktop Chromium (software WebGL) with
  4 players in the demo café. Frame rate, memory and load time on an iPhone: **Doğrulanması gerekiyor**. If it is too slow, the
  first levers are a smaller nearest-N (e.g. 4) and LOD meshes (technical debt 24).

## State of 3D: built, verified in a desktop browser only

The world is drawn in **3D by default** (Three.js on `expo-gl`), with the 2D top-down map one tap away and as an automatic
fallback. **It has been rendered and screenshotted in a headless desktop Chromium (WebGL via SwiftShader), driving the
real world screen in demo mode. It has NOT been run on a phone**, so frame rate, memory, thermal behaviour and the
native `expo-gl` code path are unmeasured. Status label: `UI_ONLY` (renders; not device-tested).

**No model files are used.** The repo has no GLB assets and no licensed model pack, so nothing is loaded over the network
or from disk:

* **Avatars** are assembled from low-poly primitives (`rendering/three/buildAvatar.ts`) using the player's own Phase 3
  `AvatarConfig`, translated by `avatarSpec.ts`: skin tone, hair style and colour (14 styles mapped to 9 shapes), top /
  bottom / full-body colours and sleeve length, dresses and gowns, shoes, hat, glasses, bag, scarf, facial hair, and the
  height / head / shoulder / build sliders. They are stylised blocky figures, not realistic characters, and many catalogue
  items (jacket vs coat, hoodie vs sweater, chinos vs jeans) look the same apart from colour. A player without a loadable
  avatar is drawn as a generated stand-in (shirt and hair from the user id) and flagged `fallback`.
* **Animations** are procedural (`pose.ts`): idle breathing, walk, run, sit, wave, dance, clap, laugh, cry, celebrate. No clip
  files. Sitting is a rigid pose (legs straight forward), not a bent-knee sit.
* **Venues** are built from the same `WorldLayout` the engine collides against (`sceneSpec.ts` + `buildScene.ts`): outer
  walls, tables/counters, chairs and interaction markers. What you see is what blocks you. All 15 layouts convert; only the café
  and the park were looked at in a browser screenshot. They are boxes with flat colours: no textures, props or lighting design.
  Venue "personality" (stage, screen, bar) is limited to a coloured marker and the layout's own name tags.

How it works: the engine ticks as before and React hands the latest frame to the renderer; the renderer runs its own
loop (capped at ~30 fps), places each avatar at the engine's (already interpolated) position, applies the pose, follows
the local player with a third-person camera and projects name tags into ordinary React Native views (tappable, crisp text).
Outer walls between the camera and the player are hidden so a wall never fills the screen. Interior pieces
can still block the view for a moment.

If the graphics context cannot be created or the render loop throws, the view switches to the 2D map and says so
(`ThreeWorldView.tsx`). Players can also choose the 2D map themselves (HUD chip, kept in memory only).

What 3D does **not** do: jumping, camera collision against interior furniture, shadows, a skybox, textures, voice/video
tiles, real-model loading (GLB), or avatar thumbnails. It has never rendered more than ~4 avatars in a test.

### Verified vs not

| Claim | Evidence |
| --- | --- |
| Pure parts (avatar recipe, poses, scene recipe for all 15 layouts, camera maths, LOD choice) are correct | 16 unit tests |
| The scene and avatars draw, animate, face the right way, follow the camera, and name tags line up | Screenshots in headless Chromium (café, park), demo mode |
| Joystick/camera maths unchanged between 2D and 3D | Unit tests of camera direction (yaw 0 = engine +z; +90° looks toward +x) |
| Works on an iPhone in Expo Go | **Not verified.** The `expo-gl` native path (WebGL2-style context into three r166) follows what `expo-three` does but was never run |
| 30 fps on a low-end phone | **Not measured** |
| 50 avatars | **Not tested.** Design only (below) |

### Performance design (unmeasured)

* Geometries and materials are shared and cached per colour: adding a player allocates no new GPU buffers.
* The venue is merged into one mesh per material (a few draw calls whatever its size).
* **Level of detail:** the nearest 8 avatars within 14 m get the full figure (~20 meshes: face, sleeves, shoes, accessories); everyone
  else a simple one (~9 meshes). A 50-player room is therefore roughly 8×20 + 42×9 ≈ 540 meshes before culling: that
  is more than a low-end phone is comfortable with, and is the first thing to measure.
* No shadows (a dark disc under each avatar), Lambert materials, no antialiasing, pixel ratio 1, fog to hide the edge, ~30 fps cap, name tags beyond
  22 m are skipped.
* Chosen not to pay for: merged-skinned meshes, instancing, frustum-culling by hand (three already culls per object).

Next steps when a phone is available: (1) open a café room and read the frame time; (2) add 10, 25, 50 simulated players
and watch frame time and memory; (3) if needed lower `FULL_DETAIL_COUNT`, merge each avatar into 3 meshes, or instance simple avatars; (4) check
`expo-gl` context loss when the app is backgrounded; (5) replace primitives with a licensed GLB pack through the same
`AvatarSpec` seam if a more realistic look is wanted.

## What exists for performance

| Concern | What was done | Verified |
| --- | --- | --- |
| Frame loop | `useWorldEngine`: engine ticks every animation frame; React re-renders at most ~30×/s | design only; not measured on a device |
| Network volume | 12.5 Hz max, change detection, 1 Hz idle, 70-byte packets | unit tests (≤ 13.5 packets/s/client) |
| Background | Channel closed, heartbeat and movement stopped; simulation `tick()` is a no-op while suspended | unit tests + live (simulated app-state) |
| Leaks | `dispose()` removes timers, listeners and the channel; test asserts zero pending timers | unit test |
| Avatars | `RoomAvatarCache` keyed by user + `updated_at`; unchanged avatars are not refetched; missing/broken → generated stand-in avatar | unit tests |
| Staged loading | join (RPC) → connect (channel) → presence; overlay "Connecting to the room…" | UI only |
| LOD / culling | 3D: nearest 8 avatars full detail, others simple, far name tags skipped, ~30 fps cap (see above). 2D draws everything | design + unit-tested LOD choice; not measured |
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
