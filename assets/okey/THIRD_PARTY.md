# Okey table: files and licences

Pictures of the Okey table (`docs/OKEY-3D.md`), built by `tools/okey/build_okey3d_assets.py`; the script says how each one is made. The table, the racks and the tiles of the 3D picture are made in code: there is no model here, no chair and no character (RULES.md M).

| File | What | Source and licence |
| --- | --- | --- |
| `tiles_atlas.png` | Every tile face (numbers, star, golden okey, bullseye), the back of a tile and the faces of the tiles laid on the 101 cloth, in one 2048 x 2576 picture | Drawn by the build script for this project. The numbers use **Sora ExtraBold**, the app's own typeface: SIL Open Font Licence 1.1 (`node_modules/@expo-google-fonts/sora`). |
| `ornament.png` | The stitched flower in the middle of the cloth, 512 x 512 | Drawn by the build script for this project. |
| `room.jpg` | The coffeehouse behind the 3D table, 512 x 256, out of focus | Made from `assets/venues/cafe-evening/env.jpg`, the panorama of our own cafe scene; its models are CC0 / CC BY and listed in `ASSET_CREDITS.md`. |

The wood and the cloth are the shared pictures `assets/games/textures/oak.jpg` and `felt.jpg` (Poly Haven, CC0: `assets/games/THIRD_PARTY.md`).

Until 2026-12-31 the 3D table was a Meshy model (`table.glb`, `table.jpg`) with a painted rack wood (`rack_wood.png`); they are in the git history.
