# How the 3D venues are made

All six venues (plus the café's sunset and evening) are scenes of real models with light calculated beforehand. The phone draws pictures of light; it does not calculate any.

## From idea to phone
| Step | File | What it does |
| --- | --- | --- |
| Models | `tools/venues/models.json`, `sources.json`, `convert.py`, `pictures.py`, `pack.mjs` | A downloaded model becomes a clean mesh in metres with a near and a far version (`<id>.glb`, quantised) and two pictures (`_c.jpg` colour, `_n.jpg` bumps/roughness or leaf cut-out) |
| Trees, own models, posters | `trees.mjs`, `own_models.py`, `posters.py` | EZ-Tree (MIT) trees; models and pictures drawn here |
| Seats and walkable ground | `src/features/world/engine/layouts/<venue>.ts` | Seats, spawn rows, raised floors. `node tools/venues/layouts.mjs <out.json>` hands them to Blender |
| Scene | `tools/venues/scenes/<venue>.py` | The venue itself: walls, floors, furniture, lamps, moving effects, solids (`S.solid`), things the camera may not enter (`S.occluder`). Helpers: `kit.py`, `common.py`, `outdoor.py` |
| Light | `tools/venues/scenes/bake.py` | Blender Cycles + denoiser: light map of the building, light from six sides for every piece of furniture, a grid of light for people, a mirror picture of the room (`--fast` for a quick look; 2 to 10 minutes per venue in full quality) |
| App files | `tools/venues/build.mjs <bake dir> <models dir> <venue>` | `assets/venues/<venue>/`, `venue/assets.ts`, `engine/layouts/solids.ts` |
| Pictures in lists | `tools/venues/covers.mjs <working dir> [venue ...]` | `assets/canli/<name>.webp` (tiles, venue page, home screen; `src/core/venueArt.ts`); run it again after a venue's look has changed |
| Packs | `tools/packs.mjs` (by itself after `npm install` and `build.mjs`) | `assets/packs/*.bin`, not in git: one Expo update may hold 1000 files, so the venues travel in 22 packs (the clothes and Racing in 16 more; the files of chess, Körebe, Gemideki Hain, Efsane Geçitler, Hangisi Sahte?, Dev Top, the places around the tables and the shared surfaces and the sheets of the 3D cards in one pack each: `GAME_PACKS`, read through `packed(game, file)` in `games/kit/stage/assets.ts`). Phones read single files out of a pack and keep the pictures in the cache; the web asks for byte ranges (`src/core/packs`) |
| Names | `tools/venues/credits.mjs` | `ASSET_CREDITS.md` and the Credits screen |
| Look | `tools/venues/preview/run.cjs` | Screenshots of a venue from any point, in headless Chromium |

`VENUE_PYTHON` names a Python with `bpy`, `numpy` and `Pillow`. Source models are not in the repository.

## Fine light (2026-12-27; the five open venues: café, arcade, night club, cinema, wedding hall)
A scene with `S.fine = True` gets three things more.
- **Light on every corner of the furniture** (`light.bin`, three bytes per corner of the full mesh, piece after piece; `b.v` in `scene.glb` says where a batch begins). A chair is dark under its seat and warm on the side of the lamp. Before, a whole piece had one light from six sides; leaves, plants, bottles and chandeliers (`PLAIN` in `build.mjs`) still do, which saves about 2 MB.
- **Where the light on the building comes from** (`dir.jpg`, half the size of the light map). With it the bumps of brick, wood, cloth and tiles are lit from the right side.
- **Bumps and polish of the surfaces** (`textures/<name>_n.jpg`: red and green the slope, blue the roughness), for every texture with `"bump"` in `textures.json`.

More pieces of this work: `own_surfaces.py` draws the tiles, the damask, the art deco fans, the billiard cloth and the arcade's carpet; `game_tables.py` builds the square okey table, the card table, the backgammon table, the tea glass and the brass lamp;
`lighter.py` saves model pictures again in a lower quality when their sources are not at hand. On 2026-12-28 the café's two new lights needed 2 MB: the pictures of models only hidden venues show (quality 55, bumps at most 512) and the light maps of the ten hidden venues (quality 66) were saved again; these venues were taken away the day after (`docs/PLACES.md` §1), which brought all venues from 59 MB to about 42 MB. In `common.py`: `wainscot` (panelled wood), `neon` (a line of light with its shine), `chandelier`; in `kit.py`: `S.aura` (the shine around a lamp).
`build.mjs` removes textures no venue shows and models that neither a venue nor the homes' catalogue (`tools/homes/venue_items.json`) uses.

## In the app (`src/features/world/rendering/three/venue/`)
- `loader.ts` reads the files of one venue (six at a time), `glb.ts` parses them without WASM, `venueLayer.ts` shows one venue at a time: progress, upload in small steps, plain room when a file cannot be read, everything freed on leaving.
- `props.ts`: every model is one instanced mesh per surface; copies outside the view are not drawn, far ones use the far mesh. Quality `low` / `medium` / `high` sets distances and pixels (`quality.ts`).
- `shaders.ts`, `effects.ts`: light map, room mirror, leaves in the wind, water, flames, beams, screens; all on one clock.
- **Light of the hour** (`sceneIdFor`, by the phone's clock; seats and ground are the same): a venue with an `-evening` scene opens in it between 18:00 and 06:00. The café has three (2026-12-28): day, sunset from an hour before the sun goes down until half an hour after (Istanbul's times by month), evening until 07:00. One scene file with a table of hours (`HOURS` in `cafe.py`; `cafe_sunset.py` and `cafe_evening.py` only name the hour): sky, sun, strength of the lamps, brightness, white balance.
- **What the café added** (2026-12-28): `effects.ts` draws steam over cups, beams of sun with dust in them, and a wall clock that shows the real time; `S.prop(..., solid=True)` gives a piece its own outline to walk around (`solids.mjs`); a lamp or beam declared `hangs` fades when it comes between the camera and the head of the player (`uHead` in `shaders.ts`); `chalk.py` draws the menu board; `hours.py` paints the same canal at sunset and at night from its picture by day.

- **What the club added** (2026-12-29): `show.ts` gives every shader the beat, the three colours of the DJ's light and how wild the hall is (`ShowUniforms`); glowing surfaces, beams, lasers, screens and the dance floor dye themselves with it, and only while music plays. To look at it: `MUSIC='{"beat":70.1,"energy":0.8,"light":0}'` before `tools/venues/preview/run.cjs`.

## A new venue
Layout first, then the scene file, `--fast` bake, look at it from all sides, full bake, `credits.mjs`, `npm test`. The tests in `three/__tests__/venues.test.ts` and `camera-space.test.ts` take it up by themselves.
