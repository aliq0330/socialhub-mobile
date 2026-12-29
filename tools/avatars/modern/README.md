# Modern clothes (2026-12-28)

Hoodies, shirts, jackets, jeans, cargo trousers, joggers, skirts, sneakers from tailors' files, and t-shirts cut for our own bodies; dyed in several colours that share one mesh.
Sources (Sketchfab, CC BY 4.0, addresses in `assets/avatars/THIRD_PARTY.md`) are **not in the repository**: each is a folder `<name>/m.glb` in the sources folder (names in `wardrobe.py`, `register.py`).

```bash
pip install numpy scipy opencv-python-headless trimesh scikit-image embreex bpy
JOBS=3 python3 tools/avatars/modern/build.py <sources> <built> [regular expression of ids]
python3 tools/avatars/modern/register.py <built>          # files, ids, names, licence table
node tools/packs.mjs && node tools/avatars/pictures/make.mjs
```

| File | What it does |
| --- | --- |
| `wardrobe.py` | the list: which pieces of which source become which garment, colours, how loose, which skin is hidden |
| `source.py` | reads a source and finds its pattern pieces |
| `shell.py` | one clean outer skin of a garment sewn from many layers |
| `fit.py` | puts it on our body in the garment's own pose, pushes it off the skin as cloth, gives it the joints |
| `tailor.py` | t-shirts (`sewn=…`): our own pattern, a cloth simulation only for the folds of the trunk; hem, cuffs and neck stay clean cuts |
| `bake.py` | the light mesh, its layout, and the pictures (folds, seams, soft shade) |
| `shoes.py` | sneakers from one scanned shoe |
| `stance.mjs` | writes how the avatars really stand; run it after a change of the Idle clip or of `runtime/posture.ts` |

After `register.py` the polish, always in this order: `../polish/holes.py`, `../polish/iron.py`, `../polish/belly.py` (`CLOTHES=<built>` treats garments that are not registered yet).
The built folder must hold every registered modern garment: `register.py` writes the whole list anew.

Things learned:
- **Gowns** (`skirt`, `covers`): `flow` evens the light of soft cloth, `calm` the creases of a bodice, `hug` lays straps and shoulders on the skin with the arms hanging. With arms held against it
  a halter crumples, so only a dress with fallen sleeves asks the whole body (`sleeveless`).
- **Suits** (`suit()`): every pattern piece has its colour. White flecks at a collar are strips of the layout that shrank to a dot (`dots`); the tie's knot is painted (`KNOT`, `over`: after the
  crumbs are swept, or half the shirt counts as a crumb); cuffs follow the forearm, not the hand (`cuffs`).
- A dent in the hem of a long top came from the hand hanging beside it: what the cloth is pushed off has no hands.
- Weights are found with the **arms held away** (`weights_away`): with hanging arms the hand is next to the hem, and the hem flew up with it.
- A t-shirt's baked shade is almost off (`low=.965`): on plain cloth every baked shadow looks like a stain.
- What lies under a top is drawn in and moved with it while the avatar is dressed (`creator3d/runtime/tuck.ts`), so a garment is fitted to the body, not to other garments.
- Look at each garment in Relaxed, Walk, Run, Wave, Twist, Sit and Hip_hop from four sides, over the widest and the narrowest trousers.
