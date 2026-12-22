# Heads and bodies of the avatars

What the app draws since 2026-12-22 (the owner: the faces looked "simple and pale", with dirt at the ears and visible joins). `build.py` makes:
- `assets/avatars/heads/<id>.glb`: ten whole heads (the two the avatars were made with, the eight face models): skull, ears, face and neck as **one**
  surface, so there is no join anywhere above the collar. About 14,600 to 14,900 triangles each, taken from the owner's full-resolution Meshy sculpts.
- `assets/avatars/bodies/<sex>.glb`: the body below the neck, its curves refined with the sculpt; the neck of a head goes at least 2 cm down inside it.
  `extras.bodyTriangles` says for each triangle which triangle of `assets/avatars/<sex>.glb` it came from, so garments fitted to that body still hide the right skin.
- `assets/avatars/faces/<id>_face.jpg` and `_mask.png`: the painted face (eyes, brows, lips) and where they are; `engine/faceLandmarks.ts`, `faceModelLandmarks.ts`.

`COLOR_0` is soft shade (ears, neck, eye corners), `_BLINK` the way each point of the lids goes when the eye closes (`engine/blink.ts`).
`assets/avatars/{male,female}.glb` stay: they are the bodies every garment, clip and tool was made for (garment studio, `tools/free-clothes`, tests).

## Running it
The full-resolution Meshy models are **not in the repository** (RULES.md M.3; task ids in `assets/avatars/THIRD_PARTY.md`). Then, as `build.py` says at its top:
`python3 tools/avatars/heads/build.py --male … --female … --male-painted … --female-painted … [--only male_soft,…]`.

Files here: `shape.py` (the shape: sculpt, bent to a face model's `patches/<id>.glb`, eyes and lips raised where they are painted), `geo.py` (mesh helpers),
`patches/`, `pictures/`, `masks/`, `landmarks.json` (what the face models of `tools/avatars/faces/` give; `export.py` writes them), `landmarks.out.json` (the last result).

After a build: `node tools/avatars/pictures/make.mjs face_`, `make.mjs bust_`, and `npm test` (`faceModels.test.ts`: neck, sliders, files).
