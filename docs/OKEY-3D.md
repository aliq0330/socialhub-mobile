# Okey 3D table

Status (2026-12-21): **BUILT (v1), `UI_ONLY`.** The owner said "Tamam siteye entegre et ancak o sandalyeler gözükmesin yap ve merge et": the 3D table is
in the app and on the web build, without chairs. It was played in desktop Chromium (web export, 844×390 and 667×375, practice games against
the computer, classic and 101). **Not tried on a phone** (`DEVICE_TESTED` is not claimed). What was built and how it differs from the plan
below: section 10. The visual draft is a private design canvas (CSS 3D, not app code): "3D Okey masası".

The owner asked (2026-12-21): "Okey oyununu 3d yapmak istiyorum" and then "Masa ekranının da 3d görünümünü planla, gerekirse 3d asset bulabilirim
meshy.ai'dan ya da üretebilirim".

## 1. What changes and what does not

| Stays as it is | Changes |
| --- | --- |
| Rules engine, solver, bots (`src/features/games/games/okey/engine/`) | The table drawing: a three.js scene in an expo-gl view replaces the felt, tiles, racks and piles of `components/TableView.tsx` |
| Server, protocol, rooms, clocks (`server/okey/`, `client/session.ts`, `client/remote.ts`) | Input on the table: taps and drags hit 3D objects (raycast) instead of RN views |
| Rack model: 30 slots, two rows of 15 (`engine/assist.ts` `RACK_SLOTS`), `client/rackModel.ts` (groups, işlek, add plans) | A thin 3D layout module maps seats, slots, piles and meld cells to world positions |
| Everything around the table: buttons, sheets, score sheet, seat plates, turn ring, banners, confirm dialogs (RN, `t()`, design system) | Plates are placed at projected 3D anchor points (like the world's name tags) |
| Database, Supabase, migrations | nothing (this is a client-only change) |

**The 2D table stays.** The 3D table is a second view of the same `SessionState`. A setting chooses between them (section 7). If WebGL 2 is missing, the scene fails to load or a
frame budget is missed for long, the screen falls back to the 2D table with a translated note. No game state lives in the 3D view.

## 2. Scene

- **Camera:** two presets, tweened (0.5 s, ease-out):
  - `seat`: from my seat, about 52° down, the near edge under my rack (the draft canvas);
  - `top`: steeper (about 70°), further back: everything readable, the default for **101** (melds need it).
  No free orbit in v1 (it would fight the rack drag and the throw gesture). A small left/right look (±12°) on a two-finger drag can come later.
- **Light:** one hemisphere light + one directional light, no shadow maps, no point lights (`docs/MOBILE-3D-PERFORMANCE.md`). Contact shadows are painted: one soft
  blob per tile inside the tile shader and one baked shadow under each rack and the table.
- **Render on demand:** a frame is drawn only while something moves (tween, drag, blink, clock ring) or the state changes. A card game sits still most of the time;
  this keeps the battery and the phone cool. The turn clock and the green blink run on the RN overlay or as a cheap uniform with a capped 30 fps.
- **Background:** a dark vignette in v1 (no room). A coffee-house set (section 5) is optional, later.

## 3. Objects

### Tiles (procedural, never a Meshy model)
- One rounded-box geometry (about 200 triangles), **one `InstancedMesh` for all 106 tiles** (1 draw call). Faces from one **tile atlas** (1024², 8 × 8 cells of
  128 px: 4 colours × 13 numbers, the false-okey star, the back, the okey ring variant) baked at build time by a new `tools/okey/build_tile_atlas.mjs` from the colours in
  `components/art.ts` (ivory face, the four inks, the red ring). A per-instance attribute selects the cell and the face-up/face-down side.
- Why not Meshy: 106 copies, numbers must be pixel-exact and identical, the solver's colours must match; a generated mesh is heavier and irregular.
- Tile numbers in the atlas are game art (like printed tiles), not interface text, so they are not translated. Every word on screen stays RN text with `t()`.

### Racks (ıstaka), procedural
- One extruded profile (two shelves, a lip on each) along 15 slots, `ExtrudeGeometry`, a wood texture (512², repeating). My rack in front of the camera, the three others as
  instances. Slot positions come from the 3D layout module, so they are exact (a Meshy rack would not give exact slot spacing).
- Opponents: their tiles stand on their racks face away (backs instanced). The number of tiles per seat comes from the public view.

**Rack shape (owner, 2026-12-21: "istakanın dik olması iyi değil, eğimli olmalı", then a photo of a classic Turkish istaka: "güzel yap şunu"):**
the classic wedge: **vertical flat back, sloped front in two steps** (lower ledge with a small lip at the bottom, an upper ledge half way up), about
7.7 cm deep and 8.5 cm high, **medium honey-brown wood** (owner: darker than light beech), **white end caps** shaped like the profile with two screws each. Tiles lean back about 27-30° against the front slopes.
Opponents see the same racks from behind (flat wood backs and the white caps). Wood grain is a procedural texture (the Meshy wood picture was not usable); soft painted
contact shadows under racks and tiles. Render-tested in headless Chromium (seat view, close three-quarter view like the photo, 101 top view);
the profile points and the tile pose on a slope are a small pure function, to become `render3d/rack.ts` with a test.

### Table
- v1: procedural (rounded box, wood rim, felt top with a subtle noise texture, the colours of `TABLE_ART`).
- v2 (optional): the owner's Meshy table (section 5), reduced and baked.

### Piles, indicator, ground tiles, melds
- Draw pile: a stack in the centre (height follows the count), count as RN text on a projected anchor.
- Indicator face up beside it; the corner ground tiles where `tableLayout` puts them today (each player's discard to their right).
- **101 melds** lie flat on the felt on the same 13 × 13 grid per half (`client/meldGrid.ts`), the pairs strip beside it. Grid lines are drawn into the felt
  (one quad), işlek cells are emissive quads that pulse (one small mesh), meld owner colours from `MELD_OWNER` as a thin tint line under each meld.

### Opening a hand in 101 (render test, 2026-12-21)
Rendered with the Meshy table and chairs in headless Chromium (three.js), three cameras compared:
- **Seat camera** (about 35° down): the melds on the 13 x 13 grid are **not readable**, the far rows shrink to a few pixels. Not usable for 101.
- **Steep camera with a real-size table:** the grid sits in the far half of the picture; still too small.
- **Chosen: steep top camera (about 70° down) over a game-size table (1.42 m, tiles 1.1x real size), my rack fixed to the camera** at the bottom
  of the screen (it moves with the camera, like a HUD in 3D). Melds, owner colour lines, the pairs strip, the pile, the indicator and the green işlek cells are all readable.
  Cost: the rack covers the lowest grid rows (about rows 10-13); when a meld lands there, the rack slides down or turns translucent while the felt is touched.
- The opening itself: the chosen tiles lift off the rack, fly in an arc to their grid cells (0.3 s, one after another), an owner-colour line appears under the meld;
  a wrong opening shows the penalty banner and the tiles fly back.

### Where opened melds lie (owner asked, 2026-12-21; decision open)
Two layouts were rendered from the 101 top camera with the same melds:
- **A. Shared 13 x 13 grid** (the 2D table's layout, `client/meldGrid.ts`): one meld per row, column = number; same picture on every phone. Orderly, but most of the
  felt is empty grid early in a hand and the melds bunch in the top-left.
- **B. In front of each player** (like a real table): my melds in a row between my rack and the pile, each opponent's melds beside their own rack, an owner-colour
  line under every meld, **all tiles turned to face the viewer** (never upside down). Reads like a real game; the melds of the player across are smaller (perspective).
  Needs a new pure layout (per seat zones, rows that wrap) instead of `meldGrid.ts` for the 3D view; işlek cells work the same (both ends of a meld).

### Owner's choice (2026-12-21): the real-table layout
"Herkes kendi perini kendi önüne açar, desteler ortada olur ... normal oyunda öyle oluyor." Rendered and recorded as the 3D layout:
- every player lays their melds **in front of their own rack**, rows **parallel to that rack**, tiles **facing their owner** (as on a real table: the left and right
  players' melds read sideways, the player across upside down);
- **one meld per row, stacked one under the other** (owner, 2026-12-21: "açtığı her elde her per alt alta olmalı"): the first meld next to the owner's rack (about 0.37 m from the centre), each next meld one row (about 4.9 cm) closer to the centre, all aligned to the owner's left; pairs the same way, one pair per row;
- an owner-colour line under every meld; işlek cells glow at both ends of a meld that can take the selected tile;
- the **draw pile and the indicator in the middle**, the four discards in the corners;
- my rack stays fixed to the camera at the bottom of the screen; camera about 50-55° down from above my seat.
Cost to watch: the opponents' melds are small and turned (about 10-14 px digits on a 844 x 390 screen). Planned help: tapping a seat's melds zooms the
camera to that zone for a moment (or a long press shows them turned toward me in a sheet). The 2D table keeps the 13 x 13 grid.

## 4. Input and animation

- **Tap:** raycast against the tile instances (instance id → tile id), the pile, the ground tile and (101) the grid cells. Same callbacks as today
  (`onSelect`, draw, take, add to meld, open).
- **Drag on my rack:** `react-native-gesture-handler` Pan (CLAUDE.md "Lessons"), the finger ray meets the rack's front plane, the nearest slot wins; dropping on a slot
  swaps exactly like `RackView` today (`onRack(next)`), dragging up past the rack throws (`onThrow`) when allowed, otherwise `onBlocked`.
- **Animations (tween table, pure):** tile flying pile → rack and rack → ground on an arc (0.25-0.35 s), opponents' draws and throws from the public events, the
  deal at the start of a hand, the indicator flip, a selected tile lifting. Reduce Motion: jumps to the end position.
- No haptics in Okey. (`expo-haptics` is installed since 2026-12-22; Okey does not use it.)

## 5. Assets: what the owner can bring from Meshy

The owner offered to find or generate models on meshy.ai. Useful, in this order:

| # | Asset | Needed? | Meshy prompt idea | Budget after our build step |
| --- | --- | --- | --- | --- |
| 1 | **Okey table** | optional (v2) | "square wooden okey / card table, dark navy felt top, raised wooden rim, four legs, low poly, game asset" | ≤ 6k triangles, one baked texture ≤ 1024² |
| 2 | **Coffee-house set** (backdrop) | optional | "Turkish coffee house interior corner, wooden chairs, tea glasses on saucers, warm pendant lamp, low poly" | ≤ 15k triangles in all, merged, vertex colours or one 1024² texture |
| 3 | Tea glass + saucer (table prop) | nice to have | "Turkish tea glass on a small saucer, low poly" | ≤ 800 triangles |
| 4 | Wood texture for the racks | optional | Meshy texture of a warm varnished wood | 512² JPEG |

**Not from Meshy:** the tiles, the racks' shape (exact slots), any character. Players sitting at the table as their avatars is **not** planned: RULES.md M.1 and M.6
keep the two avatars out of games unless the owner asks; it is an open question (section 9).

How a Meshy file comes in: the owner sends the GLB (not committed, RULES.md M.3 style); a build script `tools/okey/build_props.py` (same approach as
`tools/avatars/build_wings.py`) reduces it, bakes it to one texture or vertex colours, centres and scales it to the table's metres, and writes
`assets/okey/models/<id>.glb`; each file is listed in `assets/okey/THIRD_PARTY.md` with its source and licence (RULES.md A.7). Folder budget: `assets/okey/` ≤ 3 MB.

### Generated on 2026-12-21 (owner's choice: the "wide" package, about 154 credits)

Made through the Meshy connection of this environment: one reference picture each (`text_to_image`, 9 credits), then `image_to_3d` with geometry
`meshy-smart-topology-latest` (triangles, a face budget per prop) and texture `meshy-n1` (10 + 10 credits). Balance 840 -> 686 (**154 credits**, as estimated).
Each GLB has one 2048² base-colour texture (to be reduced to 1024² or baked to vertex colours by the build step). The source GLBs are **not committed**;
they stay in the owner's Meshy account under these task ids:

| Asset | Meshy task | Result | Triangles |
| --- | --- | --- | --- |
| Okey table | `01a297a1-d6c7-73af-aa2a-ae5939560f1b` (image `01a297a0-bbbc-7672-ab36-70330aadc15c`) | **good**: walnut rim, navy felt, turned legs | 6,000 |
| Coffee-house chair (straw seat) | `01a297a1-e1f8-749a-b877-c6e949f67e23` (image `01a297a0-cdda-71c5-bc53-d73f198a710c`) | **good** | 3,806 |
| Pendant lamp (green enamel, brass) | `01a297a1-e6be-7676-b543-f1b9ba20a349` (image `01a297a0-d49a-7688-ba4f-cfbffd385f77`) | **good** | 2,666 |
| Tea glass + saucer | `01a297a1-dbdd-7396-bbe0-acb9fb0840e0` (image `01a297a0-c3c1-7034-b53d-3133fa892414`) | usable: the glass came out opaque red; make it translucent in code | 1,818 |
| Coffee-house corner (backdrop) | `01a297a1-ebad-7241-bba5-9e1506610068` (image `01a297a0-dd19-70b9-b7b7-19804aa4ce68`) | **not usable**: the walls became open frames | 6,848 |
| Rack wood texture | image `01a297a0-e21f-71df-857f-f82273496ef3` | **not usable**: too dark, transparent borders, not tileable | - |

A test scene (table, three chairs, lamp, tea glass, procedural racks and tiles, seat camera) was rendered in headless Chromium with three.js: the table and chairs
fit at real size (table 0.92 m). At real size tiles are small from the seat camera; the game will draw them about 1.3-1.5x larger than life. Open:
the backdrop (rebuild in code, or another Meshy try) and the rack wood (procedural in code, or another try).

## 6. Performance budget (to be measured, not yet)

| | v1 target |
| --- | --- |
| Draw calls | ≤ 12 (table 2, tiles 1, racks 1-2, felt grid + işlek 2, shadows 1, props ≤ 3) |
| Triangles | ≤ 40k with props, ≤ 25k without |
| Textures | atlas 1024², felt 512², wood 512², optional table 1024² |
| Frame | render on demand; while animating 60 fps target, 30 fps floor; three quality levels like Racing (pixel ratio 1-2) |
| Load | first frame ≤ 1.5 s on a mid phone after the bundle is cached |

## 7. Setting and fallback

- Okey settings sheet gains "Masa görünümü / Table view": `2D`, `3D` (default `2D` until a device run; the owner decides when 3D becomes the default).
- `assertWebGL2` + `withWebGL2Context` (`src/core/gl`) before the renderer, like every other 3D view. A load error, a WebGL 1 context or repeated frames over
  50 ms for 5 s switch to 2D for this session with a translated note. New texts in `src/core/i18n/locales/{tr,en}/okey.ts`.

## 8. Phases

| Phase | Content | Done when |
| --- | --- | --- |
| **3D-0** | `src/features/games/games/okey/render3d/`: GL view, renderer, camera presets, procedural table, lights, render-on-demand loop, setting + 2D fallback | the table renders on web; tests for camera presets and fallback logic |
| **3D-1** | tile atlas tool + instanced tiles; pile, indicator, ground tiles, opponents' racks and backs, all read from `SessionState` (view only) | a running hand looks right from both presets; `layout3d` tests (seat transforms, slot positions, pile height) |
| **3D-2** | my rack in 3D; tap/drag/throw/draw/take via raycast + RNGH; RN overlay (plates on projected anchors, buttons, clock, banners) | a full classic hand playable against bots in the browser; hit-test tests (ray → slot/instance) |
| **3D-3** | animations (fly, deal, flip, lift), işlek pulse, draw-place blink, Reduce Motion | tween tests (deterministic, end states) |
| **3D-4** | 101: melds on the 3D grid, pairs strip, işlek cells, action column, `top` camera by default | a full 101 hand with opening, adding, take-back against bots |
| **3D-5** | Meshy props (if the owner sends them), quality levels, measured budget, web export check | asset tests (listed in THIRD_PARTY, size), numbers written here |

Each phase: `npx tsc --noEmit`, `npm test`, `npm run i18n:check`, lint, a browser look at 844×390 and 667×375. A device run is the owner's (`DEVICE_TESTED` is never claimed
without one).

## 9. Open questions for the owner (still open)

1. Default view: keep 2D as default until you have tried 3D on the iPhone? (plan: yes)
2. Backdrop: plain dark vignette, or a coffee-house set from Meshy?
3. Players at the table as their 3D avatars (sitting, the existing `Sit_and_Drink` clip)? Not planned without your explicit request (RULES.md M).
4. 101 camera: always the steep `top` view, or the seat view with a button?

## 10. What was built (v1, 2026-12-21)

The rules engine, server, session, rack model and every button stay as they were; only the drawing of the felt, the tiles and the racks
changed. The 2D table is still there.

| Part | File | Notes |
| --- | --- | --- |
| Tile faces | `assets/okey/tiles_atlas.png`, `render3d/atlas.ts` | 2048² atlas from `tools/okey/build_okey3d_assets.py` (PIL, DejaVu Sans Bold): 53 faces × 3 ring styles (plain, real okey's red ring, işlek bullseye) + side + back cells. Cell order tested. |
| Rack shape | `render3d/rackShape.ts` | The classic wedge from the owner's photo (profile, caps, slot poses, lifted pose). Tested. |
| Table layout | `render3d/tableScene.ts` | Real-table layout (one meld per row in front of the owner, next rows toward the centre, a second column after 5 rows), corner discards (at most 4 drawn, newest on top), pile stacks, indicator, opponents' racks, hidden-tile slots, camera fit. Tested. |
| Scene | `render3d/scene.ts` | three.js: Meshy table (no chairs), floor, hemisphere + one directional light, no shadow maps, painted blob shadows (a `DataTexture` made in code), every tile one instance of a rounded box (one `InstancedMesh` for the table, one for my rack) with a small `onBeforeCompile` that takes the face from the atlas per instance. Reports screen rectangles for touch targets. |
| Assets | `render3d/assets.ts`, `assets/okey/` | The Meshy table as `table.glb` (geometry only) + `table.jpg` (1024²), the rack wood `rack_wood.png`. Licences: `assets/okey/THIRD_PARTY.md`. 828 KB in all. |
| View | `components/Table3D.tsx` | `GLView`, `assertWebGL2` + `withWebGL2Context`, draws only when the game, the selection or a drag changes (no frame loop). A failure switches to 2D with a note (`okey.table3d.failed`). |
| Touch | `components/Rack3DTouch.tsx`, `TableView.tsx` | Invisible React Native targets over the 3D picture: rack slots (tap lifts, drag re-orders, drag up throws, empty slot takes the lifted tile; the finger carries a flat copy of the tile), draw pile, the corner I may take from, melds (when a tile is lifted) and the green cells where it fits. |
| Setting | `client/tableViewPref.ts`, `OkeyTableScreen.tsx` | Table menu: "2D masaya geç" / "3D masaya geç", saved on the phone (AsyncStorage `okey:tableView:v1`). |
| Tile movement | `render3d/tween.ts`, `scene.ts` `tick`/`setMotion` | Flights, slides, deal, indicator flip; Reduce Motion snaps. Tested. |
| Close look | `scene.ts` `setFocus`, `TableView.tsx` | Tap another player's melds: the camera moves to their side; "Masaya dön". |
| Room | `render3d/room.ts` | Floor boards, lamp-light pool, panelled walls, all painted in code. Tested. |
| Scoreboard | `components/ScoreBoard.tsx` | Score card in a wooden frame over the table (not a sheet). |
| Switch animation | `render3d/intro.ts`, `scene.ts` `setIntro`, `Table3D.tsx`, `TableView.tsx` | 2D -> 3D from the menu: the flat table fades over a top-down 3D picture, the camera tilts down and moves in, my rack rises and its tiles stand up (~1.9 s). Tested timing. |

Differences from the plan, found while building:

- **Default is 3D** (the owner asked to integrate it), with the automatic 2D fallback and the menu switch. The plan said 2D until a device run.
- **The switch is in the table menu** (it is used at the table) and, since 2026-12-31, on the "Bu oyun" tab of the shared settings screen (`docs/GAME-KIT.md`), with music and effects.
- **My rack has its own small scene and camera** and is drawn in a second pass over the bottom of the screen (the 2D rack's place). Hung on the
  table camera it was stretched by the wide angle at the screen edge. It is seen from the front, 34° above, and is as large as that place allows.
- **The camera is close, like a player leaning in** (changed the same day after the owner's "masa çok uzak kalıyor"): the picture fills the
  whole screen, the table's near edge goes on behind my rack and the far rack may be cut by the top of the screen. Tilt fixed at 40° down
  (`CAMERA_PITCH`); the field of view and a vertical view offset are solved so my meld rows and the near corners stay above my seat plate and
  the far player's first meld row and the far corners stay below the top bar. The first version framed the whole table (both far corners and
  every rack) into the strip between the top bar and the plate, which left the table small in the middle of a wide screen. A 52° variant
  was also drawn for the owner.
- **The two near corners (my discards and the left player's, which I may take) are pulled in** (z 0.43 instead of 0.50) so they stay above the
  seat plate and the number pill.
- **Tiles on the felt are 1.2× the rack tiles** (cells 3.6 × 5.2 cm, rows 5.8 cm apart) so melds stay readable from the steeper camera.
- **2D -> 3D switch animation** (added after the owner saw an example video: "Yap ve merge et"). Plays only when the player switches from the
  2D table to the 3D table in the table menu, never when a table opens in 3D. The flat table stays on top, untouchable, until the 3D
  picture is ready (so no loading screen), then fades out in 0.35 s over a 3D picture of the same game seen from straight above (88°); the
  camera then tilts down to 40° and moves in over 1.5 s while my rack slides up from below and its tiles stand up from lying on their
  backs, one column after another from the left. One picture per screen frame only for those ~2 s, then back to drawing on change. No touch
  targets are reported during the move (they would point at moving tiles). Timing is pure and tested (`render3d/intro.ts`); the scene takes
  it through `setIntro(t)`; the store counts switches (`tableViewPref.ts` `intro`). Switching 3D -> 2D has no animation.
- **Tile movement (phase 3D-3, built 2026-12-21, the owner's "açık işleri kapat").** `render3d/tween.ts` (pure, tested): every drawn tile
  has a key (`t<id>` felt tiles, `m<id>` my rack, `h<rel>.<slot>` the others' hidden tiles, `p<i>` the pile, `i<id>` the indicator) and a
  target pose; a new target starts a flight from where the tile is drawn now, a tile that appears starts from a spawn pose. Thrown and laid
  tiles fly from the thrower's rack (mine: from under the bottom of the screen) in a 7 cm arc (320 ms, ease out); a meld that shifts slides
  (200 ms); a tile drawn into my rack drops into its slot from above; a lifted tile rises (110 ms); a tile moved to another slot slides;
  the others' new tiles fly from the pile top (or from the corner they took from). A new hand deals: my rack fills slot by slot and the
  others' racks fill from the pile, 28 ms apart, then the indicator turns face up. The first picture, the switch animation and Reduce
  Motion (`useReducedMotion`) snap. Shadows follow a flying tile and widen with its height. `Table3D` draws frame by frame only while
  something moves (`tick()`), then stops; touch targets are measured again once all is still. Not done: işlek pulse, draw-place blink.
- **A close look at another player's melds.** Tapping a player's meld area (only when no lifted tile can be added) moves the camera there
  (480 ms): seen from that player's side at 64°, so their rows read level, framed between the top bar and my rack. A strip shows
  "<name>: açılan perler" and "Masaya dön"; a tap anywhere on the felt also returns. It ends by itself when that player's melds are gone
  (new hand). Other touch targets are hidden meanwhile; my rack still works.
- **Kahvehane background** (`render3d/room.ts`, painted in code, no picture files): floor boards, a pool of lamp light under the table that
  darkens toward the walls (a black disc with alpha on the floor), and a round wall 3.2 m away with dark wood panelling up to about 1 m,
  a rail and a warm diamond-pattern wallpaper. Three extra draw calls, three small `DataTexture`s (128², 64², 128×256).
- **Scoreboard is part of the table** (`components/ScoreBoard.tsx`, replaces the `ScoreSheet` bottom sheet): a kahvehane score card,
  ivory paper with ruled lines in a wooden frame, laid over the middle of the table (not full screen; the table stays visible around it,
  dimmed). Owner-colour dots by the names, the running hand's column tinted, the leader's total circled in red pen; it pops in (a still
  fade with Reduce Motion) and closes with its button or a tap outside. Colours in `art.ts` `SCORE_ART`.

Budget (counted, not measured on a phone): about 18 draw calls (main pass: floor, table, shadows, table tiles, owner lines, green cells, 3 racks × 3;
rack pass: wood, caps, tiles); tiles are 300-triangle rounded boxes, about 40-50k triangles in a full 101 hand plus the 6k table; textures
2048² atlas, 1024² table, 512×128 wood. The room adds 2 draw calls (floor + light pool, wall) and three small code-made textures.
While tiles or the camera move (a few hundred ms per move) the table is drawn every screen frame; otherwise only on change.

Checked: `npx tsc --noEmit`; `npm test` (pure modules in `render3d/__tests__/render3d.test.ts`; the asset inventory test now also checks that
`assets/okey/` holds only the table and lists it); `npm run i18n:check`; lint 0 errors. In desktop Chromium (SwiftShader WebGL 2) on the web
export: practice games, classic and 101, at 844×390 (1× and 2×) and 667×375: drawing from the pile, lifting and throwing with the chip,
dragging a tile to another slot, dragging a tile up to throw it, melds laid by the computer players in front of their racks, the menu switch to
2D and back. **Not checked:** any phone (Expo Go on iOS: texture upload from Expo assets, mipmaps of the atlas, the shader patch, frame time),
online tables with real players, Safari.

