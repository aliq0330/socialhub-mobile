# Homes: build, furnish, light and live in your own 3D home

Module `src/features/homes/` (id `homes`). Everybody has one home: its plot, its walls and floors, its furniture, its light, and who may come in.
Visits take place in an ordinary room of the world module, so people, chat, presence, reactions and moderation are the ones that already exist.

Status: `CODE_COMPLETE`, engine and session `UNIT_TESTED`, database `LOCAL_SQL_VERIFIED`, screens `WEB_TESTED` in demo mode (Chromium, software drawing).
**Never run on a phone, and no visit between two real accounts yet.** See "Not proven" below.

## 1. The document
`engine/types.ts` defines `HomeDoc`: plot, levels, walls, openings, stairs, roofs, areas (terrace, path, drive, pool, lawn, bed), room settings, items, light. Metres, y up,
z towards the street. Plain JSON, no pictures or models: a furnished villa is about 22 KB. Surfaces are `{s, c}`: a surface name and a colour.
- **Rooms are not stored.** `engine/plan.ts` finds them: walls are cut where they meet, corners are mitred, closed outlines become rooms. A room's name, floor and ceiling hang on a point inside it.
- **Everything from outside goes through `normalizeDoc`** (`engine/normalize.ts`): server, phone file, older version. It drops what it does not know and refuses what is no home.
- A new field: make it optional, read it in `normalize.ts`, raise `v` only when old documents need changing. Old app versions must be able to open new homes without breaking them.
- Every change is a pure function in `engine/edit.ts` that returns a new document and says why when it refuses. `engine/history.ts` keeps undo and redo.

## 2. Drawing (`rendering/`, `geometry/`)
- `geometry/` turns a document into meshes: pure numbers, tested in Node. `HomeRenderer.setDoc` rebuilds only what differs.
- **One material for the building, one for furniture.** A finish is a line in a small table texture (`finishTable.ts`); its picture is a page of a texture array (`surfaces.ts`). Changing a colour changes a line, not a shader.
- **Light that bounces** (`light/`): the home as small cubes (`voxels.ts`), a grid of light points per room (`probes.ts`), rays on the graphics card in every picture (`gi.ts`). Nothing is baked, so a moved wall or lamp lights the room anew within a second or two.
- Sun with soft shadow, room lamps, sky with clouds, stars and hills (`sky.ts`, `engine/sun.ts`: any hour of the day and five one-tap moods), water, fire, glass.
- **From light to picture** (`post.ts`): corner shading, faint glow, ACES, smoothed edges. While nothing moves, pictures with slightly shifted cameras are averaged: that is where the calm edges come from.
- Screen-space reflections were left out on purpose: they cost too much on a phone. Shiny surfaces reflect the room's own light points and the sky.
- KTX2, Draco and Meshopt cannot be used in Expo Go (expo-gl has no compressed textures, Hermes no WebAssembly). Instead: JPEG pictures, small quantised models with a far version, copies drawn together.
- **Levels** `low` / `medium` / `high` are one table (`rendering/levels.ts`); `core/gl/pacer.ts` chooses and eases (`docs/MOBILE-3D-PERFORMANCE.md`). `low` has its own light program (light per corner, no bumps, finished colours at once) and draws no picture while nothing moves.
- **Built in parts and in steps:** `buildSteps` keeps every storey, the lawn and the ground until something they are made of changes (`BuildMemory`); walls, light grid and probes run as a `Job` for a few milliseconds per picture. A new deep loop in `geometry/` or `light/` needs a `yield`.
- Behind the loading picture nothing is drawn (`FrameInfo.hidden`): everything goes into getting ready.

## 3. Editor (`editor/`, `components/editor/`, `screens/HomeEditorScreen.tsx`)
`controller.ts` holds all of the editor's behaviour without React. What a finger holds is a document of its own (`held`): the picture asks for it before every frame (`HomeSurface` `source`), the session and React see it once, when it is let go. `fingers.ts` joins the movements between two pictures into one. Orbit, top-down, level by level, cut or whole walls, walk mode (from behind or through one's own eyes).
Drawing walls and rooms with live measures; snapping to corners, walls, grid and furniture (`engine/snap.ts`); several things at once; numbers can be typed in.
On a narrow screen the panels lie at the bottom and the view moves up (`rig.ts` `cover`); while something is being drawn they make way.

## 4. Furniture and surfaces
| What | Where it comes from | Tool |
| --- | --- | --- |
| 131 pieces of our own | built by code | `tools/homes/collection.py`, `kit.py`, `pieces_*.py` |
| 125 pieces of the 3D venues | same files, no copies | `tools/homes/venue_items.json` |
| 2 cars | SocialHub Racing (CC0) | `tools/homes/cars.py` |
| surfaces | Poly Haven, ambientCG (CC0), own | `tools/homes/surfaces.json`, `fetch_surfaces.py`, `surfaces.py` |

Sources and licences: `assets/homes/THIRD_PARTY.md`. **A new piece:** model (`<id>.glb`, metres, standing on 0, front towards +z) -> entry in `collection.json` or `venue_items.json` ->
`python3 tools/homes/catalog.py` (writes `engine/generated.ts`) -> names in `homeParts` (tr and en) -> `node tools/homes/thumbs.cjs p-<id>` -> `node tools/packs.mjs`.
Never edit `engine/generated.ts` by hand. Look at a home without the app: `node tools/homes/preview/run.cjs home villa <outdir> 1000 700 medium 'a:{"eye":[14,9,20],"at":[0,2,0],"fov":40,"frames":14}'`.

## 5. Saving
`services/session.ts` is the one way to change a stored home. Saved by itself 2.5 s after the last change (at the latest after 20 s) and when the app goes to the background; a draft lies on the phone
after half a second, so nothing is lost when the app is closed or offline. Saving says which version it was made on: if another phone saved in between, the server answers `conflict`, nothing is
overwritten and the person chooses. Older versions: 12 kept by themselves, 12 named ones; going back is itself a change.
Without an account the home lives on the phone (`phoneHomeService.ts`) and nobody can visit; the screens say so.

## 6. Server (`supabase/migrations/20270108000000_homes.sql`)
Tables `homes`, `home_versions`, `home_rooms`: RLS on, no policies, no grants. Everything goes through SECURITY DEFINER functions: `home_get`, `home_save`, `home_versions_list`, `home_version_get`,
`home_settings`, `home_enter`, `home_of_room`, `home_use`, `homes_open`. Size limit 256 KB, rate limits in `chat_limits`, restrictions and blocks of trust & safety apply.
Check: `supabase/verification/local_homes.py` (60 checks on a throwaway Postgres). Until the migration has run, the app says that homes are not ready on the server yet.

## 7. Visits (`visit/`, world `stage.ts`)
- `home_enter(owner)` checks who may come in (only me, friends, everyone, or invited) and gives a room. Such a room cannot be entered any other way, and its access cannot be changed.
- The world module knows nothing about homes: a **world stage** (extension point `WORLD_STAGES_EXTENSION`) hands the world screen another view and other floor plans. `engine/walk.ts` gives walls, seats, beds, stairs and heights per level.
- Positions also carry the level (`protocol.ts`; old app versions read the messages as before).
- Doors open for whoever comes near: this follows from where people are, so nothing is sent. Lamps, television, music, taps and fire are `home_use`: written to the database first, then announced; the announcement is a hint and is read again.
- When the owner saves a change during a visit, visitors get the new plan at once.
- Guests can use things only if the owner allows it; they never change the home. Voice: the app's voice is still interface only, so homes have none either.

## 8. Knocking (`supabase/migrations/20270110000000_land.sql`)
Somebody a home is not open to may knock (`home_knock`), unless the owner has switched it off or one has blocked the other. The owner gets a notification and a card on "my home" and on the
map (`components/KnockCard.tsx`, asked every 12 s while the screen is in view). Opening lets that one person in for two hours (`home_knocks.until`); "not now" keeps it quiet for an hour; changing
who may come takes every opened door back. The guest's side asks every 4 s while it waits (`useDoor`).

`engine/mini.ts` makes the outline of a home for the world map (`docs/WORLD-MAP.md`).

## 9. Not proven
- Phone: frame rate, warmth, memory, loading time, touch, native glass. All looks were judged in Chromium with software drawing.
- A visit of two real accounts over Supabase Realtime (the database rules were tested locally with several users; the sync only in unit tests).
- Building together: by design only the owner builds. One home per account.
