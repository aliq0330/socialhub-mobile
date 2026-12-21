# Okey 3D table: files and licences

Files of the 3D Okey table (`docs/OKEY-3D.md`). Built by `tools/okey/build_okey3d_assets.py`; the script says how each one is made.

| File | What | Source and licence |
| --- | --- | --- |
| `table.glb` | The game table (geometry only, ~6k triangles, picture removed) | Generated with Meshy (meshy.ai) in the owner's Meshy Pro account on 2026-12-21, image-to-3D task `01a297a1-d6c7-73af-aa2a-ae5939560f1b`. Under Meshy's terms for paid plans the account owner may use generated assets in their own products. The source GLB stays in the owner's Meshy account and is not in this repository. |
| `table.jpg` | The table's picture, 1024 x 1024, taken out of the Meshy GLB | Same Meshy task, same terms. |
| `tiles_atlas.png` | Every tile face (numbers, star, rings) in one 2048 x 2048 picture | Drawn by the build script for this project. The numbers use **DejaVu Sans Bold** (system font): DejaVu fonts licence (Bitstream Vera derivative, free to use, embed and redistribute; the glyphs are only rendered into the picture, the font file is not shipped). |
| `rack_wood.png` | Honey-brown wood of the rack, 512 x 128 | Drawn procedurally by the build script for this project (seeded noise). |

Not used: the Meshy chair, lamp, tea glass and coffee-house corner made in the same session. The owner asked for no chairs at the table;
no character or avatar is drawn at the table (RULES.md M).
