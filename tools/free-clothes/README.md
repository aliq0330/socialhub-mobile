# Free clothes and hair (2026-12-22)

Builds the 80 free garments of the two avatars (10 hairs, 10 tops, 10 bottoms, 10 pairs of shoes for each body) from the asset packs of the
MakeHuman community (CC0 and CC BY; every source, author and licence: `assets/avatars/THIRD_PARTY.md`). No Meshy credit is used.
The packs and the MakeHuman checkout are **not** in the repository (RULES.md M.3).

Needs: Python 3 with numpy, scipy, trimesh, rtree, embreex, pillow; Node; the repository's `node_modules`. Everything runs **in a work folder outside the
repository** that holds `packs/<pack>/<kind>/<asset>/` (the unpacked packs: `makehuman_system_assets`, `shirts01/02`, `pants01/02/03`, `skirts02`, `suits01`,
`shoes01/02/03`, `hair01/02/03`; for the costumes also `suits02`, `suits03`, `dress01/02/03`, `hats02/04`, and the assets published one by one in `single_cc0` and `single_ccby`).

| Step | Command (in the work folder; `T` = this folder) |
| --- | --- |
| 1. MakeHuman's base body laid over each of our bodies (`reg_<sex>.npz`, once) | `MAKEHUMAN_DATA=<checkout>/makehuman/data python3 $T/reg.py` |
| 2. Build the pieces of `catalog.py` into `g/` (all: about 50 s; or a regular expression of ids) | `python3 $T/make.py [regex]` |
| 3. Pictures: each piece, or 10 outfits per body in a clip | `sh $T/render.sh jg.json`; `python3 $T/outfits.py Running 0.35 run 30,210 && sh $T/render.sh jo_run.json` |
| 4. Copy into the app and register (ids, slots, files, both languages, licence table) | `python3 $T/register.py g` |
| 5. **Last: soft lines** (`tools/avatars/polish/README.md`), then packs and card pictures | `python3 tools/avatars/polish/polish.py <folder> <new folder>` |

## Costumes
`costumes.py` lists the 43 costume pieces and the 19 costumes (`SETS`); `python3 $T/cmake.py [regex]` builds them into `g/`,
`python3 $T/sets.py Running 0.25 run 50,180 1 [regex] && sh $T/render.sh js_run.json` draws whole costumes. `register.py` registers both lists.
A costume piece may be several sources in one mesh and one picture (`costume.py`): each layer is laid over the ones before it, a long skirt is skinned as one
cloth, `paint` colours by the place on the body (chain mail, ermine, tabard, metal). Capes (`make_cape`) and headwear (`headwear.py`: dome, band, horns, Corinthian
helmet, crest, pointed hat, crown) are our own shapes, fitted round the head and hair. A `full` piece is a top that covers other slots (`covers`).

## How a piece is made
What a piece goes through (`final.py`): bound to MakeHuman's base mesh by its `.mhclo` file and carried to our body with it; the wanted part of a suit cut
out; pushed off the skin, shoes shaped on one foot form; trousers over the shoes and tops over the trousers by what lies below them; thinned
(7,000 triangles, hair 9,500); skinned with the body's own weights; the covered body triangles listed (found by casting rays from the garment
through the skin); pictures recoloured where `catalog.py` says so and written as JPEG (plus a cut-out PNG for hair cards). `KHR_mesh_quantization`
keeps a GLB small. Mesh extras: `hidesBodyTriangles`, `garmentLook` (`alphaTest`: cut-out picture; `hem`: shoes are drawn only below it).
A new piece is a new row in `catalog.py`; `register.py` refuses a source whose own header names a GPL, NC, SA or ND licence (a web page may say otherwise: the file counts).
