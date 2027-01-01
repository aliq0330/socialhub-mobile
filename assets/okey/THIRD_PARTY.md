# Okey table: files and licences

The picture of the Okey table (`docs/OKEY-TABLE.md`). Tiles, racks and buttons are drawn by the app, those of the 3D table made by its code: there is no model here, no chair and no character (RULES.md M).

| File | What | Source and licence |
| --- | --- | --- |
| `ornament.png` | The stitched flower in the middle of the classic cloth, 512 x 512 | Drawn for this project by `tools/okey/build_ornament.py`. |
| `flame-out.webp`, `flame-in.webp` | Pictures of a small flame, outer and inner part, coloured by the theme | Computed for this project by `tools/okey/build_flame.py`. |
| `faces.png` | What is printed on the tiles of the 3D table, white on black | Drawn for this project by `tools/okey/build_faces.py` with **Sora ExtraBold** (SIL Open Font Licence 1.1). |

`tools/okey/tiles_atlas.png` is not in the app: every tile face in one picture, drawn for this project with **Sora ExtraBold** (SIL Open Font Licence 1.1). `tools/venues/game_tables.py` puts it on the tiles of the okey tables in the venues.

The cloth is the shared picture `assets/games/textures/felt.jpg` (Poly Haven, CC0: `assets/games/THIRD_PARTY.md`).

Until 2026-12-31 there was another 3D table with more pictures and, before that, a Meshy model; they are in the git history.
