# Heads and bodies of the avatars

What the app draws since 2026-12-22 (the owner: the faces looked "simple and pale", with dirt at the ears and visible joins). `build.py` makes:
- `assets/avatars/heads/<id>.glb`: ten whole heads (the two the avatars were made with, the eight face models): skull, ears, face and neck as **one**
  surface, so there is no join anywhere above the collar. About 14,600 to 14,900 triangles each, taken from the owner's full-resolution Meshy sculpts.
- `assets/avatars/bodies/<sex>.glb`: the body below the neck, its curves refined with the sculpt; the neck of a head goes at least 2 cm down inside it.
  `extras.bodyTriangles` says for each triangle which triangle of `assets/avatars/<sex>.glb` it came from, so garments fitted to that body still hide the right skin.
- `assets/avatars/faces/<id>_face.jpg` and `_mask.png`: the painted face (eyes, brows, lips) and where they are; `engine/faceLandmarks.ts`, `faceModelLandmarks.ts`.

`COLOR_0` is soft shade (ears, neck, eye corners). The eyes close in the shader (`runtime/faceLook.ts`), along the lids' curves in the landmarks.
`assets/avatars/{male,female}.glb` stay: they are the bodies every garment, clip and tool was made for (garment studio, `tools/free-clothes`, tests).

## After the build (2026-12-28: "herhangi bir iz olmasın … pürüzsüz")
`paint.py` draws eyes, brows and lips by numbers (`features.json`: brow lines and lip outline, both sides alike; lids from the landmarks): nothing of the pictures the
models came with is left, so there are no smudges at the lids. `smooth.py` takes the last marks off the form and its colour (notches on the lids, streaks round the ears, blotches,
folds at the throat); it changes each head once (`extras.smooth`). `../body/shoulders.py` runs the man's neck into his shoulders and evens the join of head and body, once per file
(only the neck: on 2026-12-28 it drew the chin along and every head got a double chin; `--chin` gave it back).
Order after a new build: `smooth.py`, `paint.py`, `../body/shoulders.py`, `../body/hands.py --heads` (the heads carry the body's skeleton), then the pictures. The skin colours are a factor on the paint (`engine/skin.ts`), so all heads must stay painted in `PAINTED`.

## Running it
The full-resolution Meshy models are **not in the repository** (RULES.md M.3; task ids in `assets/avatars/THIRD_PARTY.md`). Then, as `build.py` says at its top:
`python3 tools/avatars/heads/build.py --male … --female … --male-painted … --female-painted … [--only male_soft,…]`.

Files here: `shape.py` (the shape: sculpt, bent to a face model's `patches/<id>.glb`, eyes and lips raised where they are painted), `geo.py` (mesh helpers),
`lids.json` (the edge of both lids of every eye, marked by hand on the face picture: millimetres from the middle of the face and above 1.700 m, the upper lid at the
**lower** edge of the lashes; after a change run `build.py --lids`, which needs no model: the masks and the landmarks), `patches/`, `pictures/`, `masks/`, `landmarks.json` (what the face models of `tools/avatars/faces/` give; `export.py` writes them), `landmarks.out.json` (the last result).

The heads in the repository were built before the marks existed: their lids' relief was moved once from the old curves to these (2026-12-22); a new build makes it right by itself.

Look at every head with open, half closed and closed eyes, near, from the front and the side.

After a build: `node tools/avatars/pictures/make.mjs face_`, `make.mjs bust_`, and `npm test` (`faceModels.test.ts`: neck, sliders, files).
