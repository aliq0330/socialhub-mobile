# Mobile 3D and performance

The games have their own plan for old phones: `docs/GAME-PERFORMANCE.md`.


## Venue rooms: people as one mesh (2027-01-02, third)
- Everybody further than 4.5 m from the camera (with the usual lens) is one drawing instead of five to eight; on a light level everybody always, and the parts leave the memory (`figureFor` in `ThreeWorldView.tsx`,
  `avatar/creator3d/figure/`). It is joined and painted in parts of 2.5 ms a picture before the person appears, and again when they change their clothes.
- Who is not on the picture is not drawn and moves no bone (`src/core/gl/sight.ts`); staff are left out of that, things are carried in their hands.
- Café with four people, Low: 89 -> 74 drawings, 196k -> 104k triangles; pictures 99 -> 107 MB (the one picture of each person). Where people stood was not the same in both runs, so read it as an order of size.
  Alone at Medium 75 -> 73 drawings. Count: `tools/live/weight.mjs <database> <dist> <folder> cafe low 3`.
- Not in homes and the street: the light there is the room's own, which the one mesh does not know yet.
- STATUS: seen in a desktop browser (café, night club); not tried on a phone.

## Venue rooms: the stops (2027-01-02, second)
Measured by the owner (iPhone, café, alone): 58.5 pictures a second, but 2 stops and one picture of 210 ms.

* **The pictures of somebody new were not sent one at a time on a phone.** `sendPictures` left out every texture marked `isDataTexture`, and on a phone every picture that expo-gl reads from a file carries that mark; the pictures of people at work were halved all in one go besides. Now `core/gl/sendPictures.ts` (venues, homes, the street): one picture with every picture of the view, halved there if it has to be, then the shaders, one at a time. Counted in a browser: at the barista's coming 6 pictures in one before, 1 now.
* **Another quality level made all shaders of the venue anew in one picture** (12 in the café), at the very moment a phone is late. Now one sort with every picture (`VenueScene.dress`), and a venue that is still loading is built for the level it will be drawn at. Medium and High share their shaders: nothing to do between them.
* **The venue view counts the parts of a slow picture** (people and camera, drawing, the chip, the rest), as the games do: staff panel, 3D performansı, "Bu telefon".
* **Try it here:** `node tools/live/stops.mjs`. **Not measured on a phone after the change**; that these two made the 210 ms is likely, not proven: the parts will say.

## Venue rooms: 60 pictures a second and room to see (2027-01-02)
The owner: the venues stand too close to the character and nothing is fluent. What `perf_sample` of the owner's iPhone 14 Pro (A16) said that day, before this change:

| Setting | Level drawn | Pictures a second | Stops a minute |
| --- | --- | --- | --- |
| High, by hand | high | 58.2, 58.8 | 4, 0 |
| Automatic | low, very low | 29, 28 | 10, 9.8 |

* **A strong phone was taken for a weak one.** Slow matches had lowered its class twice, for two weeks, in every 3D view. Now never more than one class under the chip (`foundClass`, `core/gl/phone.ts`); what is stored on a phone is corrected when it is read.
* **The pace was tied to the level:** all but High were held at 30. Now the governor of the map and the homes paces the rooms too: 60, then fewer pixels, then an even 30; at most two pictures on their way to the graphics chip (`screenQueue`); the first picture is measured when the venue stands. Only old phones begin at an even 30.
* **Another number of pixels means another surface:** it gets its size a moment after it was asked for, and a picture drawn in between covers only a part of the screen. So the last picture stays until the size is there (`resizing` in `ThreeWorldView.tsx`, 250 ms at most). A level down never brings more pixels than the level above had last (`easeAfter` in `quality.ts`).
* **Avatars were built again and again:** at the light levels staff farther than 9 to 11 m were freed after 5 s and built anew on coming back. That this made the stops is likely (none at High, where nobody is freed), not proven. Now they are kept (staff always, others 90 s, at most four unseen; not after a memory warning), and the pictures of somebody new are sent one at a time (`sendPictures.ts`; on a phone only since the change above).
* **Names and signs** were placed by React up to 8 times a second and hopped after the people; now with every picture on the phone's own thread (`Pins.tsx`).
* **The camera** follows softly and by time (`FollowEase`), opens at zoom 0.8 (6.7 m behind instead of 5.4 m), and where a wall leaves no room (café door 2.2 m, cinema 2.6 m) climbs a little and opens its lens.
* **Measured here only for comparing** (Chromium, software graphics, café, Very low, walking and turning): labels moved in 10.2 of 11.3 pictures a second, before in 4.0 of 7.7.
* **Cost:** 60 pictures a second warm a phone more than 30; Low Power Mode gives 30 on automatic. **Not measured on a phone after the change.** Compare `perf_sample`, area `world`, chip `Apple_A16`.

## Venue rooms after the night club closed on a phone (2026-12-29)
The owner's phone closed the club at the first visit, alone, and stuttered and warmed up in every venue, even at "Very low". Measured in the real app, one person at rest (`tools/live/weight.mjs`; exact counts, no phone):

| | before | now |
| --- | --- | --- |
| Club, Very low: pictures on the graphics card | 207 MB | 71 MB (at most 75 while loading) |
| Club, Very low: triangles | 216,000 | 126,000 |
| Café, Very low: pictures | 213 MB | 97 MB (at most 101) |
| Club, Automatic: most while loading | 143 MB with the first cuts below | 75 MB |
| The screen around the picture is worked out, at rest | 10 to 30 times a second | once a second |
| JavaScript it takes, per picture (browser without compiler and graphics card, few pictures a second) | 16 ms, twice the 3D drawing | 2 ms |

* **The screen rests** (`world/hooks/screenPace.ts`): it was worked out 30 times a second (10 on the low levels) and for every move of the camera; now when something on it changes, four times a second while one walks, once a second at rest. People and camera are read by the 3D view itself; the camera is changed in place, never React state.
* **"Very low" and "Low" mean small pictures** on every phone, not only on a weak one (`spare`); people farther than 6 m move with every second picture.
* **Staff** are built after the venue, one by one, with small pictures at every level, and are light figures beyond `staffRange`.
* **Automatic begins at Low** (until 2027-01-02, see above). The sky behind the windows is a `large` picture too. The club opens its muffled music file only when it is first needed.

**Not proven:** there is no crash report, so that memory closed the app is the likely reason, not a certain one. Frame rate and heat on a phone are not measured.

## Update 2026-12-28 (second): "Very low", a level for old phones

* **Why:** phones with an Adreno 610 drew about 18 pictures a second at "Low" in the rooms, with 16 stops a minute (`perf_sample`, before the first update of this day). 17 of 18 of those samples had "Low" chosen by hand.
* **What it is** (`quality.ts`, `VENUE_VERY_LOW`): 1.15 pixels per point and at most 0.48 million; two complete avatars within 6 m (oneself always); furniture in its light meshes from about 1.2 m on; no beams, glows and halos in the air (screens, candles, the dance floor stay); name tags placed every 200 ms.
* **Less JavaScript, also at "Low":** the whole screen around the picture was worked out 30 times a second. Now 10 times; people and camera still move with every picture. Not during a ceremony, whose camera moves with the screen, and not in homes.
* **Who gets it:** "automatic" on a weak chip begins there; "Low" chosen by hand steps down to it when the room stutters; anybody can choose it. The map and the homes treat it as "Low". A weak phone at any level up to "Low" loads the large pictures in half size (Android never warns about memory).
* **Measured in desktop Chromium** (demo rooms, 9 people, iPhone 14 Pro size): wedding hall, "Low" -> "Very low": 0.59 -> 0.34 million pixels, about 180k -> 129k triangles; night club from "Medium" 106k -> 69k triangles. In a small window 22 pictures a second with 11 renderings of the screen.
* **Not measured on a phone.** Compare `perf_sample` (area `world`, level `verylow`, chip `Adreno_610`).

## Update 2026-12-28: the venue rooms got lighter (the wedding hall froze and closed on an iPhone 14 Pro)

* **Found:** measured on the phone at "High": 57 pictures a second falling to 44, one stop of 2.3 s, then the app closed. The room's `GLView` did not say `msaaSamples`, so expo-gl took 4 per pixel; "High" drew the screen's full 3 million pixels; a level chosen by hand switched every protection off. That the app closed for lack of memory is likely, not proven.
* **Now:** `msaaSamples={0}`; at most 0.9 / 1.5 / 2.0 million pixels (low / medium / high) on phones and tablets; "Low" really gives 30 pictures a second (its 40 ms limit became 20 on a 60 Hz screen); a level chosen by hand steps down too when the room stutters; a level that was too much twice is not tried again during the visit; the seconds behind the loading screen are not judged.
* **Memory:** walls, bumps and furniture pictures are marked `large` (`core/gl/halve.ts`): halved one after the other while loading on a phone that ran short of memory in the last two weeks (or a weak one on automatic), and at once in a running room on a memory warning. Wedding hall with nine people in desktop Chromium: 172 -> 93 MB of pictures.
* **Not measured on a phone yet.** Compare `perf_sample` (area `world`, chip `Apple_A16`) with the numbers above.

## Update 2026-12-27: the five open venues with fine light (café, arcade, night club, cinema, wedding hall)

* **What is new:** a finer light map with the direction of the light beside it (`dir.jpg`), relief on walls and floors, light at the corners of the furniture (`light.bin`), a mirror floor. Still no light calculated live and no shadow maps. How: `docs/VENUE-SCENES.md` (Fine light).
* **The limits did not change** (`venues.test.ts`): furniture under 280k triangles, pictures under 140 MB on the GPU, all venues under 60 MB.

| Venue | Furniture, light meshes | Pictures on the GPU (MB), before -> now |
| --- | --- | --- |
| cafe | 107k | 111 -> 135 |
| game-arcade | 86k | 95 -> 138 |
| cinema-hall | 74k | 65 -> 101 |
| nightclub | 90k | 40 -> 93 |
| wedding-registry-office | 172k | 77 -> 112 |

* All venues together are about 58.5 MB in the update (they were about 48 MB).
* **Not measured on a phone.** If the café or the arcade is slow or closes on an old phone, make their pictures smaller first (`tex` in `tools/venues/models.json`).

## Update 2026-12-22: all venues are real models with baked light (the venue sections of 2026-12-11 and 2026-12-12 below are history)

* **New budget (owner's request of 2026-12-21, RULES.md K.2):** the old "fewer than 3000 parts, 22 meshes" limit went with the box decoration. How the venues are made: `docs/VENUE-SCENES.md`.
* **What a venue costs** (counted from the files). "Furniture" is everything in the venue in its light meshes / full meshes; only what is in view is drawn and only the nearest pieces with the full mesh.
  In desktop Chromium one picture had 45k to 145k triangles (park up to 260k at high quality) in 31 to 76 draw calls, people not counted.

| Venue | Models | Pieces | Building (triangles) | Furniture light / full | Files to read (MB) | Pictures on the GPU (MB) |
| --- | --- | --- | --- | --- | --- | --- |
| beach | 40 | 247 | 11k | 110k / 341k | 6.5 | 108 |
| cafe | 50 | 217 | 5k | 78k / 265k | 7.0 | 111 |
| cinema-hall | 20 | 167 | 11k | 56k / 194k | 3.8 | 65 |
| concert-arena | 33 | 243 | 25k | 86k / 276k | 5.1 | 67 |
| courtroom | 19 | 49 | 19k | 24k / 83k | 3.9 | 72 |
| festival | 54 | 239 | 18k | 125k / 413k | 9.0 | 109 |
| game-arcade | 38 | 123 | 8k | 62k / 195k | 5.4 | 95 |
| home | 50 | 83 | 3k | 35k / 124k | 5.9 | 95 |
| hotel-lobby | 37 | 96 | 15k | 51k / 183k | 5.8 | 93 |
| nightclub | 21 | 137 | 18k | 68k / 221k | 3.2 | 40 |
| park | 34 | 548 | 15k | 268k / 924k | 7.8 | 126 |
| park-evening | 34 | 548 | 15k | 268k / 924k | 7.3 | 109 |
| restaurant | 46 | 270 | 14k | 124k / 421k | 6.4 | 101 |
| shopping-mall | 59 | 349 | 39k | 159k / 549k | 7.4 | 116 |
| stadium | 30 | 412 | 27k | 81k / 263k | 4.4 | 63 |
| wedding-registry-office | 20 | 374 | 22k | 168k / 590k | 4.3 | 77 |

* **Why it is cheap to draw:** no lights are calculated for the venue (light map, light per piece, mirror picture of the room), no shadow maps, instanced furniture sorted by distance every few pictures, quantised meshes read without WASM.
* **No huge triangles near people:** `build.mjs` cuts every side longer than 6 m (`cutBig`, tested). A floor made of two triangles has corners right beside the camera; its depth is then so coarse on some devices that it covered the rugs 1 cm above it.
* **Loading:** only the venue you enter is read, six files at a time, two pictures per step go to the GPU, a progress bar shows it; leaving or changing the venue frees everything. A file that cannot be read gives the plain room, never an error.
* **Quality profiles** (`quality.ts`): `low` / `medium` / `high` now also set the pixels per point (1.5 / 2 / 3), the distance of the full meshes and how far small pieces are drawn. Automatic quality steps down as before.
* **People far away** are one light figure: one draw call each (it was four), shared by everybody who wears the same. Since 2026-12-29 it is dressed like the person: colour, sleeves and trousers of each garment from `clothColours.ts` (`tools/avatars/cloth_colours.py`, run it again after adding a garment; a test asks for every one). Whom the hall watches (the DJ at the decks, `star`) is drawn complete from everywhere. The two lamps for people carry the light of the player's own place; everybody else's colours are multiplied by how their place differs (`VenueLayer.tone`, `toneOf`, `toneRig`), so a bartender seen from the violet stage stands in the warm light of the bar. No extra lamp, no extra draw call.
* **App size:** all venues together were about 48 MB in the update (about 58.5 MB since 2026-12-27). Expo downloads them once with the update.
* **Not measured on a phone:** frame rate, memory, heat and load time. First levers if it is slow: quality `low`, then fewer full meshes (`VENUE_*` in `venue/venueScene.ts`), then 256 px pictures.

## Update 2026-12-13: WebGL 2 is required (Android OpenGL ES 2 phones)
- Found with the start-up trail on the owner's Android phone: `creator:gl:context`, then `Error: THREE.WebGLRenderer: WebGL 1 is not supported since r163.` (fatal). Expo Go's expo-gl on Android asks for OpenGL ES 3 and falls back to OpenGL ES 2 (= WebGL 1) when the driver refuses; three.js 0.166 only renders into WebGL 2. The throw was not caught in the creator, so the app closed.
- Every expo-gl view now calls `assertWebGL2(gl)` (`src/core/gl`) before `new THREE.WebGLRenderer`. On a WebGL 1 context it records `gl:webgl1 <driver version>` in the start-up trail, remembers it on the device (the 3D creator is then not opened automatically) and throws an error whose message is translated (`common.gl.webgl2Unsupported`); each view shows it in its error card. A new 3D view must do the same.
- **Correction (same day, tablet screenshot):** the owner's device (Xiaomi Pad 8, Android 16) does give **WebGL 2**; the message came from three.js itself. Expo Go's native expo-gl on Android makes `WebGL2RenderingContext` inherit from `WebGLRenderingContext` (expo-gl 58.0.4's C++ no longer does), so three.js's one `instanceof WebGLRenderingContext` check rejects a real WebGL 2 context. Every view now builds its renderer through `withWebGL2Context(gl, () => new THREE.WebGLRenderer(...))` (`src/core/gl`), which hides that global for the length of the constructor call only (fallback: a `Symbol.hasInstance` that answers false for that one context) and only when the context is WebGL 2. Checked in Chromium with the same prototype chain: without it the creator shows the tablet's error, with it the avatar renders.
- A phone that really only has OpenGL ES 2 still shows **no 3D** (creator, profile avatar, rooms, Subway, Racing). Showing 3D there would need three.js r162 (the last release with WebGL 1) or a change in expo-gl; neither is done (owner's decision).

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
| Network volume | 4 Hz max, change detection, one per 10 s idle, 70-byte packets | unit tests |
| Background | Channel closed (the relay keeps the character for 60 s, marked away: `docs/ROOMS-SERVER.md`), heartbeat and movement stopped; simulation `tick()` is a no-op while suspended | unit tests + live (simulated app-state) |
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

## What made Racing and NIGHTFALL stutter on a phone (2026-12-22)

(NIGHTFALL was removed from the app on 2026-12-28; what was learned from it stays valid for every always-moving game.)

Owner's report: iPhone 14 Pro, also on the lowest settings. Causes found by reading expo-gl/expo-audio and measuring the JavaScript (no phone
was at hand): 4x MSAA by default on iOS; the display (full-screen SVG, map, the whole screen in Racing) drawn again 10-12 times a second at
every quality; NIGHTFALL's skeletons, more than half of each frame's JavaScript; no frame limit in Racing on a 120 Hz screen; no way to see that
the graphics chip is behind. Fixes: `docs/RACING-GAME.md` §14; rule: RULES.md J.14. Phone numbers: **not measured**.

### The second report, and what was still wrong (2026-12-22)

The first round made each frame cheaper; the owner still saw stutter AND freezes. The freezes had other causes, found by reading expo-gl's and
expo-audio's native code and by recording every GL call of a match and a race (Chromium without a JIT, software GL, 320x160, Medium):

| Cause | Before | After |
| --- | --- | --- |
| The automatic quality built the whole scene again in the middle of the game | Coastal Highway: one frame of **1922 ms**; City Night: **625 ms** and 19 shaders compiled | no such frame; small steps only (`stage/relief.ts`) |
| Shaders compiled when something is seen for the first time (nitro, sparks, a grenade, a rival) | NIGHTFALL 1-2, Racing 2 per game | **0** (`warm()` behind the loading picture) |
| Longest JavaScript frame of about 25 s: NIGHTFALL training / bots, City, Coast | 31-37 / 24, 53-625, 1922 ms | 17 / 20-39, 13-14, 12 ms |
| expo-gl never makes the game wait: a late graphics chip gets ever more pictures, the thumb is answered later and later, then all stands still | no limit | at most two pictures on their way (`stage/screenQueue.ts`) |
| NIGHTFALL drew its own player at 30 steps a second on a 60 Hz picture | every second picture stood still | evenly between two steps (`Predictor.at`) |
| Every sound call waits for the phone's audio system; players made in the middle of a fight; audio session off and on between two sounds | no limit | at most two starts a frame, all players made before the match (`kit/voices.ts`) |

Racing's chunks of trees and houses shared one geometry name, so the graphics chip was told their layout again for every chunk in every
frame: 710 → 594 calls a frame in City Night (`rendering/chunks.ts`). **Phone numbers: not measured.** Racing sends `perf_sample`
(average rate and longest frame of the whole game) for players who allow analytics.

## SocialHub Racing (2026-12-22, desktop software GL only)

New look (`docs/RACING-GAME.md` §13), 5 cars. Draw calls / triangles including the mirror and shadow passes: City Night High 130 / 372 k,
Medium 127 / 344 k, Low 65 / 206 k; Coastal Highway High 103 / 474 k, Medium 103 / 459 k, Low 60 / 328 k; Mountain Pass High about 110 / 431 k.
Low has no picture effects, shadows or mirror. A phone that falls behind takes small steps (`kit/stage/relief.ts`). Phone numbers: **not measured**.
The paragraph below is the earlier look (2026-12-12), kept for comparison.


Full-screen GLView like the Subway Game, no post-processing, render scale 0.55 / 0.72 / 0.9 (Low / Medium / High). Measured with 8 cars
on High in headless Chromium: City Night 37 draw calls / ~41 k triangles, Coastal Highway 40 / ~109 k, Mountain Pass 34 / ~178 k (the
height-field terrain is most of it). Each car is ~9 draws; cars farther than a distance scaled by `detailedCars` (3 / 5 / 8) hide their wheel-spin detail (a small saving; a real
level-of-detail mesh is still open).
The level is fixed for a race; a phone that falls behind takes small steps (`kit/stage/relief.ts`). Phone numbers: **not measured**.
See `docs/RACING-GAME.md` §5.

## World map (2026-12-23, new look)
Headless Chromium, 390 x 700, main island and one more; triangles include the shadow pass. Whole island 260-290 k (Medium) / 143 k (Low); a street from near 560-780 k (Medium) / 200-340 k (Low);
90-340 draw calls. The shadow is drawn again only when the view has moved on. Fine houses exist only near the camera. A person's own home has 1,300-6,200 triangles from near, 350-1,600 from above and under 200 from afar. Building the main island: about 0.35 s in Node, 2.2 s with an interpreter only
(closer to Hermes), in steps of at most about 60 ms, once per start of the app. Phone numbers: **not measured**.

## World map and homes: one pace for every phone (2026-12-23)
The owner reported that the map stuttered on Android and on phones of four or five years ago, and the home editor very badly. Both views now share `src/core/gl/`:

| File | What |
| --- | --- |
| `device.ts` | A first guess of the level (`low` / `medium` / `high`) from the name of the graphics chip. An unknown Android chip counts as weak |
| `memory.ts` | What this phone could carry the last time (`socialhub.graphics.v1` on the phone; raise the number when the views get much lighter or heavier). `useGraphicsNow` tells the settings which level "automatic" has chosen |
| `governor.ts` | Which screen refresh gets a picture (60 or an even 30 a second), and small easing steps while something moves: less work, fewer pixels (100, 86, 74, 62 % of each side), half the pictures. Which one comes first depends on who is late, JavaScript or the graphics chip. One step may be taken back once |
| `pacer.ts` | The three together. `measure` times real pictures behind the loading screen; when no easing helps, the view begins again one level lower and remembers it |
| `surface.ts`, `screenQueue.ts`, `warm.ts`, `pictures.ts` | Size of the drawing surface, at most two pictures on the way, every shader before the first touch |

The levels are tables: `map/engine/levels.ts`, `homes/rendering/levels.ts`. The choice (Automatic, Low, Medium, High) is one setting for all 3D views; `GraphicsMenu` (world) opens it from the settings, the map and the editor. A level chosen by hand never changes by itself. Automatic goes up to `high` on the map and up to `medium` in homes.

**What was slow in the editor:** every step of a finger wrote the document, stored an undo step, rendered the whole React screen and built the house, its light grid and all furniture anew. Now a held thing exists only in the controller (`held`), finger movements are joined per picture (`FingerQueue`), only the parts of the house that changed are built (`BuildMemory`), long work runs in steps of a few milliseconds (`geometry/steps.ts` `Job`), and labels move without React.

`tools/perf/run.cjs <map|home> <level> [js|gpu]` measures without a phone. Same computer, no JIT (closer to Hermes), before and after; **these are no phone numbers**:

| JavaScript per picture | Before | After |
| --- | --- | --- |
| Home, medium: turning | 4.4 ms | 4.3 ms |
| Home, medium: dragging furniture | 142.6 ms | 4.9 ms |
| Home, medium: dragging a wall | 281.5 ms | 17.8 ms |
| Home, low: dragging a wall | not measured | 15.3 ms |
| Map, low: whole island / house | 3.2 / 1.9 ms | 1.2 / 1.5 ms |
| Map, medium: whole island | 4.3 ms | 1.6 ms |

| Graphics work per picture (software card, 200 x 432) | Before | After |
| --- | --- | --- |
| Home, low: turning / furniture / wall | 101 / 180 / 212 ms | 55 / 54 / 61 ms |
| Home, medium: turning / furniture / wall | 139 / 278 / 307 ms | 117 / 111 / 126 ms |

On top of that `low` draws fewer pixels and a slow phone fewer still while something moves. Phone frame rates, warmth and memory: **not measured**.
