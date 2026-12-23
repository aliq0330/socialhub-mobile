# Home builder: where everything comes from

## Furniture made for this app (131)
Every model `assets/homes/models/<id>.glb` without a picture beside it is built by `tools/homes/collection.py` (`kit.py`, `pieces_living.py`, `pieces_rooms.py`). No third-party model or scan is in them.

## Furniture from the 3D venues (125)
The other pieces are the models of `assets/venues/models/`, listed with their makers and licences (CC0 1.0 or CC BY) in `ASSET_CREDITS.md` and in the app under Settings → Credits. Nothing is copied: the home builder reads the same files. Which ones: `tools/homes/venue_items.json`.

## Cars (2)
`coupe` and `supercar` are the Racing cars `falcon_s` and `pulse_e` (CC0 1.0, see `assets/racing/THIRD_PARTY.md`), converted by `tools/homes/cars.py`.

## Surfaces (71)
Pictures of 62 surfaces are CC0 1.0 (downloaded 2026-12-22 by `tools/homes/fetch_surfaces.py`, resized and evened out by `surfaces.py`). Drawn for this app: `calacatta`, `slats`, `damask`, `deco`, `botanic`, `stripes`, `boucle`, `seamroof`, `hedge`.

| Surface | Source | Maker | Licence |
| --- | --- | --- | --- |
| `oak` | [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01) | Poly Haven | CC0 1.0 |
| `whiteoak` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) | Poly Haven | CC0 1.0 |
| `ash` | [ash_veneer](https://polyhaven.com/a/ash_veneer) | Poly Haven | CC0 1.0 |
| `walnut` | [american_walnut_veneer](https://polyhaven.com/a/american_walnut_veneer) | Poly Haven | CC0 1.0 |
| `darkoak` | [black_oak_veneer](https://polyhaven.com/a/black_oak_veneer) | Poly Haven | CC0 1.0 |
| `greyoak` | [grey_oak_veneer_01](https://polyhaven.com/a/grey_oak_veneer_01) | Poly Haven | CC0 1.0 |
| `teak` | [teak_veneer](https://polyhaven.com/a/teak_veneer) | Poly Haven | CC0 1.0 |
| `cherry` | [cherry_veneer](https://polyhaven.com/a/cherry_veneer) | Poly Haven | CC0 1.0 |
| `rosewood` | [rosewood_veneer1](https://polyhaven.com/a/rosewood_veneer1) | Poly Haven | CC0 1.0 |
| `bamboo` | [bamboo_veneer](https://polyhaven.com/a/bamboo_veneer) | Poly Haven | CC0 1.0 |
| `herringbone` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) | Poly Haven | CC0 1.0 |
| `diagonal` | [diagonal_parquet](https://polyhaven.com/a/diagonal_parquet) | Poly Haven | CC0 1.0 |
| `planks` | [WoodFloor040](https://ambientcg.com/view?id=WoodFloor040) | ambientCG (Lennart Demes) | CC0 1.0 |
| `parquet` | [WoodFloor051](https://ambientcg.com/view?id=WoodFloor051) | ambientCG (Lennart Demes) | CC0 1.0 |
| `planksdark` | [WoodFloor064](https://ambientcg.com/view?id=WoodFloor064) | ambientCG (Lennart Demes) | CC0 1.0 |
| `laminate` | [laminate_floor_02](https://polyhaven.com/a/laminate_floor_02) | Poly Haven | CC0 1.0 |
| `deck` | [wood_floor_deck](https://polyhaven.com/a/wood_floor_deck) | Poly Haven | CC0 1.0 |
| `carrara` | [Marble021](https://ambientcg.com/view?id=Marble021) | ambientCG (Lennart Demes) | CC0 1.0 |
| `nero` | [Marble006](https://ambientcg.com/view?id=Marble006) | ambientCG (Lennart Demes) | CC0 1.0 |
| `marblegrey` | [Marble012](https://ambientcg.com/view?id=Marble012) | ambientCG (Lennart Demes) | CC0 1.0 |
| `marblebeige` | [Marble020](https://ambientcg.com/view?id=Marble020) | ambientCG (Lennart Demes) | CC0 1.0 |
| `travertine` | [Travertine009](https://ambientcg.com/view?id=Travertine009) | ambientCG (Lennart Demes) | CC0 1.0 |
| `granite` | [granite_tile](https://polyhaven.com/a/granite_tile) | Poly Haven | CC0 1.0 |
| `slate` | [slate_floor](https://polyhaven.com/a/slate_floor) | Poly Haven | CC0 1.0 |
| `terrazzo` | [Terrazzo005](https://ambientcg.com/view?id=Terrazzo005) | ambientCG (Lennart Demes) | CC0 1.0 |
| `terrazzodark` | [Terrazzo003](https://ambientcg.com/view?id=Terrazzo003) | ambientCG (Lennart Demes) | CC0 1.0 |
| `concrete` | [Concrete034](https://ambientcg.com/view?id=Concrete034) | ambientCG (Lennart Demes) | CC0 1.0 |
| `microcement` | [concrete_floor_02](https://polyhaven.com/a/concrete_floor_02) | Poly Haven | CC0 1.0 |
| `tilelong` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) | Poly Haven | CC0 1.0 |
| `tilesquare` | [Tiles107](https://ambientcg.com/view?id=Tiles107) | ambientCG (Lennart Demes) | CC0 1.0 |
| `mosaic` | [marble_mosaic_tiles](https://polyhaven.com/a/marble_mosaic_tiles) | Poly Haven | CC0 1.0 |
| `checker` | [Tiles074](https://ambientcg.com/view?id=Tiles074) | ambientCG (Lennart Demes) | CC0 1.0 |
| `terracotta` | [terracotta_floor_tiles](https://polyhaven.com/a/terracotta_floor_tiles) | Poly Haven | CC0 1.0 |
| `bigtiles` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) | Poly Haven | CC0 1.0 |
| `plaster` | [PaintedPlaster017](https://ambientcg.com/view?id=PaintedPlaster017) | ambientCG (Lennart Demes) | CC0 1.0 |
| `stucco` | [white_plaster_rough_01](https://polyhaven.com/a/white_plaster_rough_01) | Poly Haven | CC0 1.0 |
| `clay` | [clay_plaster](https://polyhaven.com/a/clay_plaster) | Poly Haven | CC0 1.0 |
| `brick` | [red_brick](https://polyhaven.com/a/red_brick) | Poly Haven | CC0 1.0 |
| `whitebrick` | [painted_brick](https://polyhaven.com/a/painted_brick) | Poly Haven | CC0 1.0 |
| `stonewall` | [stacked_stone_wall](https://polyhaven.com/a/stacked_stone_wall) | Poly Haven | CC0 1.0 |
| `sandstone` | [white_sandstone_bricks](https://polyhaven.com/a/white_sandstone_bricks) | Poly Haven | CC0 1.0 |
| `linen` | [rough_linen](https://polyhaven.com/a/rough_linen) | Poly Haven | CC0 1.0 |
| `velvet` | [velour_velvet](https://polyhaven.com/a/velour_velvet) | Poly Haven | CC0 1.0 |
| `tweed` | [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone) | Poly Haven | CC0 1.0 |
| `knit` | [knitted_fleece](https://polyhaven.com/a/knitted_fleece) | Poly Haven | CC0 1.0 |
| `denim` | [denim_fabric_03](https://polyhaven.com/a/denim_fabric_03) | Poly Haven | CC0 1.0 |
| `jacquard` | [quatrefoil_jacquard_fabric](https://polyhaven.com/a/quatrefoil_jacquard_fabric) | Poly Haven | CC0 1.0 |
| `carpet` | [Carpet016](https://ambientcg.com/view?id=Carpet016) | ambientCG (Lennart Demes) | CC0 1.0 |
| `leather` | [leather_white](https://polyhaven.com/a/leather_white) | Poly Haven | CC0 1.0 |
| `leatheraged` | [brown_leather](https://polyhaven.com/a/brown_leather) | Poly Haven | CC0 1.0 |
| `brushed` | [Metal009](https://ambientcg.com/view?id=Metal009) | ambientCG (Lennart Demes) | CC0 1.0 |
| `clayroof` | [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02) | Poly Haven | CC0 1.0 |
| `slateroof` | [roof_slates_03](https://polyhaven.com/a/roof_slates_03) | Poly Haven | CC0 1.0 |
| `greyroof` | [grey_roof_tiles_02](https://polyhaven.com/a/grey_roof_tiles_02) | Poly Haven | CC0 1.0 |
| `thatch` | [thatch_roof_angled](https://polyhaven.com/a/thatch_roof_angled) | Poly Haven | CC0 1.0 |
| `grass` | [Grass001](https://ambientcg.com/view?id=Grass001) | ambientCG (Lennart Demes) | CC0 1.0 |
| `meadow` | [leafy_grass](https://polyhaven.com/a/leafy_grass) | Poly Haven | CC0 1.0 |
| `gravel` | [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02) | Poly Haven | CC0 1.0 |
| `pavers` | [concrete_pavers](https://polyhaven.com/a/concrete_pavers) | Poly Haven | CC0 1.0 |
| `cobble` | [PavingStones138](https://ambientcg.com/view?id=PavingStones138) | ambientCG (Lennart Demes) | CC0 1.0 |
| `sand` | [Ground080](https://ambientcg.com/view?id=Ground080) | ambientCG (Lennart Demes) | CC0 1.0 |
| `plaid` | [wool_boucle](https://polyhaven.com/a/wool_boucle) | Poly Haven | CC0 1.0 |

## Music and pictures
`audio/evening.m4a` was composed and synthesised for this app (`tools/homes/build_music.py`). `thumbs/` and `cover.jpg` are pictures of the app's own renderer (`tools/homes/thumbs.cjs`).
