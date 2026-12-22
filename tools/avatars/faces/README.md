# Face models for the two avatars

A face model starts as the **front of one body's head**: the body's own triangles there, refined, moved onto a Meshy head and painted from the picture
that head was made from. Since 2026-12-22 the app does not draw these patches: `tools/avatars/heads/build.py` bends the full head to each of them. What
`export.py` writes therefore goes to `tools/avatars/heads/` (`patches/`, `pictures/`, `masks/`, `landmarks.json`). `pictures/` here holds the front views
of the two bodies that `face_map.py` made (input of `paint.py`).

Needs numpy, Pillow, scipy, trimesh, rtree, embreex, `npm ci` and Playwright. In an empty work folder (`HERE` = this folder):
1. `sh HERE/build.sh` renders the current heads (`ref/<sex>.png`).
2. `python3 HERE/img.py <id> ...` redraws them as the new face (`nano-banana-3`, 4 credits each; the texts are in `img.py`). Look at the pictures
   before going on. The result stays aligned with the render.
3. `python3 HERE/m3d.py <id> ...` makes the untextured heads (Meshy 7.5, 20 credits each).
4. `python3 HERE/align.py <id>` then `meas.py <id>`: the heights of the nose and the mouth line, sculpted and drawn. Write them in `faces.json`.
5. `sh HERE/build.sh <id> ...`: `align.py` (fits the head to the skull), `paint.py` (finds eyes, brows, lips and irises; look at `gen/feat_<id>.png`),
   `patch.py` (the mesh, the picture, the skin), `tone.py` (colours checked against a render).
6. `python3 HERE/export.py` writes the input of the heads for **every** id in `faces.json` (all of them must be in `gen/`), then build the heads
   (`tools/avatars/heads/README.md`) and draw the cards of the face list: `node tools/avatars/pictures/make.mjs face_`.

`faces.json`: `nose` / `mouth` = [sculpted, drawn] height in metres; `low` = how far the lips reach below the mouth line; `nose_back` = shortens a
pointed nose; `cheeks` = fuller cheeks; `beard` = the stubble's colour over the skin; `blush`. The last two give a face its own skin picture.

The Meshy key is added by the proxy; never write one here. Meshy deletes API results after 3 days, and the source heads are not committed
(RULES.md M.3), so an existing face can only be rebuilt from a new generation. Task ids: `assets/avatars/THIRD_PARTY.md`.
