# New faces for the two avatars (trial, 2026-12-22)

A new face is a **patch**: the front of the body's own head, refined, moved onto a Meshy head and painted from the generated picture. Its border
lies on the body's own vertices, so the skull, ears, neck, hair, body, skeleton, clips and garment masks do not change. The body triangles it
replaces are listed as `hidesBodyTriangles`, as for a garment. **Nothing here is wired into the app yet** (the owner decides first).

Needs numpy, Pillow, scipy, trimesh, rtree, embreex, `npm ci` and Playwright. In an empty work folder:
1. `sh build.sh` renders the current heads (`ref/<sex>.png`).
2. `python3 img.py` edits those renders into the new face (Meshy Image to Image, `nano-banana-3`, 4 credits each). The result stays aligned with the render.
3. `python3 m3d.py` makes the untextured head (Meshy 7.5 Image to 3D, 20 credits each).
4. `sh build.sh` again: `align.py` (fits the Meshy head to the body's skull), `patch.py` (the patch and its picture), `tone.py` (colours checked
   against a render). Output: `gen/<sex>_patch.npz` and `gen/<sex>_newface.jpg`.

`MOUTH` (how far the sculpted mouth sits above the painted one) and `LIP` (redness limits) in `patch.py` are measured per face: a new face needs its own.
The Meshy key is added by the proxy; never write one here. Meshy deletes API results after 3 days; the source heads are not committed (RULES.md M.3).

`pilot/`: the two trial faces (arrays `Q` positions, `N` normals, `F` triangles, `J`/`W` skin, the 0.22 m front picture and the mask of its painted parts).

| Face | Image task | 3D task | Patch |
| --- | --- | --- | --- |
| Man, soft and friendly | `01a29b6c-2c3a-776c-8d2e-8c92a6bfa07c` | `01a29b6c-99c7-774d-99d2-53280d805fb8` | 338 -> 7,502 triangles |
| Woman, mature, almond eyes | `01a29b6c-2c59-77a4-9176-1905a0549d5a` | `01a29b6c-99bf-72c8-a22c-40258bac9546` | 865 -> 6,707 triangles |
