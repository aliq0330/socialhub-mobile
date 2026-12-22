# Arcade games: sources and licences

| File | What | Source | Licence |
| --- | --- | --- | --- |
| `audio/*.m4a` | Music and sound effects | Composed and synthesised in this repository (`tools/games/synth.py`, `music.py`, `effects.py`); no samples | the project's own |
| `textures/walnut*.jpg` | Walnut veneer (colour, normal) | Poly Haven `walnut_veneer`, https://polyhaven.com/a/walnut_veneer | CC0 1.0 |
| `textures/darkwood*.jpg` | Dark wood (colour, normal) | Poly Haven `dark_wood`, https://polyhaven.com/a/dark_wood | CC0 1.0 |
| `textures/velvet*.jpg` | Velvet (colour, normal) | Poly Haven `velour_velvet`, https://polyhaven.com/a/velour_velvet | CC0 1.0 |
| `textures/oak*.jpg` | Wooden table (colour, normal) | Poly Haven `wood_table_001`, https://polyhaven.com/a/wood_table_001 | CC0 1.0 |
| `chess/chess.glb`, `chess/*.jpg` | Chess set: six pieces, marble board (mesh, colour, normal) | Poly Haven `chess_set`, https://polyhaven.com/a/chess_set, made smaller by `tools/games/build_chess.py` | CC0 1.0 |
| `textures/parquet*.jpg` | Herringbone parquet (colour, normal) | Poly Haven `herringbone_parquet`, https://polyhaven.com/a/herringbone_parquet | CC0 1.0 |
| `textures/felt.jpg` | Grey cloth, coloured in the game | Poly Haven `velour_velvet`, https://polyhaven.com/a/velour_velvet, colour removed | CC0 1.0 |
| `textures/turf.jpg` | Lawn | Poly Haven `leafy_grass`, https://polyhaven.com/a/leafy_grass, colour removed | CC0 1.0 |
| `pool/pool.glb`, `pool/stool.jpg` | Bar stool beside the billiard table | Poly Haven `bar_chair_round_01`, https://polyhaven.com/a/bar_chair_round_01, made smaller by `tools/games/build_models.mjs` | CC0 1.0 |
| `pool/balls.jpg` | Pictures of the fifteen balls | Drawn here (`tools/games/build_pool.py`, numbers in Overpass, `assets/fonts/games/`) | the project's own |
| `golf/golf.glb` | Windmill, its sails, castle, gate, arch, flag and club | Kenney "Minigolf Kit" 3.1, https://kenney.nl/assets/minigolf-kit, packed by `tools/games/build_models.mjs` | CC0 1.0 |
| `hockey/arcade.glb` | Arcade machines around the air hockey table | Kenney "Mini Arcade" 1.2, https://kenney.nl/assets/mini-arcade (downloaded from https://opengameart.org/content/mini-arcade), packed by `tools/games/build_models.mjs` | CC0 1.0 |
| `headball/ball.glb`, `headball/ball.jpg` | Football | Poly Haven `football`, https://polyhaven.com/a/football, picture made smaller | CC0 1.0 |
| `sketch/doodles.json`, `sketch/net.json` | Drawings of the computer in Çiz ve Tahmin Et (4 per word, chosen and packed), and the small network trained on such drawings by `tools/games/sketch/` | "The Quick, Draw! Dataset" by Google, https://github.com/googlecreativelab/quickdraw-dataset (changed: selected, scaled, packed) | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ |

The pictures are made smaller by `tools/games/build_textures.py`. Dice, pawns, checkers, the billiard table, the golf holes, the basketball courts, the air hockey table, the figures and stadium of Kafa Topu and the other boards of the 3D games are modelled in code; playing cards are drawn in code.
CC BY asks for credit: the exhibition after a match names the source (`arcade.sketch.credit`). CC0 asks for no credit; the sources are written down so that every file can be traced (RULES.md M, J.13).
