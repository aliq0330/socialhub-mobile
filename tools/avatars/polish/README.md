# The last step of a garment: soft lines

`python3 tools/avatars/polish/polish.py <folder of finished garments> <folder to write> [regular expression of ids]` (numpy, scipy, Pillow, trimesh, rtree, embreex).
Read by the app: `runtime/studioShade.ts` (cloth, leather and metal), `engine/cape.ts` + `runtime/capeMotion.ts` (capes).

What it does: hems, necklines and the edges of plates become smooth curves; bends made of a few flat triangles become round; the shading runs over
the seams of the picture; armour keeps only its outer side and lies above the cloth under it; a cape is laid again as an even cloth; skin that came
through cuffs and skirts is hidden (`hidesBodyTriangles`). Each vertex of a costume gets `_SURFACE` (metal, roughness, place across and down the cape).

Special cases: `skirt` + `robe_picture` (`ROBE`: the three robes get a new one-sheet skirt and write their `_base.jpg` and `_normal.jpg` too, so the folder of
finished garments must hold these pictures of the garment **as built**), `lining` (`*_hoodie`: the inside of the hood from the skin of the body, `NECKLINE`; folds
under the arms, `ARMPIT`), `lid` (brown boots: the shaft is closed).

- **A new garment** (garment studio or `tools/free-clothes`) is polished last: write it to a new folder, look at it, copy it to `assets/avatars/clothes/`,
  then `node tools/packs.mjs`, `node tools/avatars/pictures/make.mjs <id>`, `npm test`. A garment without this step works too, it only has harder lines.
- **A polished garment is refused** (`extras.polished`): start from the garment as built. For the clothes of 2026-12-22 that is commit `6d35c7d`.
- A new cape: name its part `cape` in `PARTS`; the test in `cape.test.ts` lists every caped costume.
