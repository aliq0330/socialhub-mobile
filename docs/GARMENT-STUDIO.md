# Garment studio ("Giysi Atölyesi")

A private page that only the owner opens. In it the owner fits a garment file to one of the two fixed bodies and sends it to Claude,
who brings it into the app. Owner's request (2026-12-17): "Araç sadece benim açtığım bir sayfa olsun … AAA kalitesinde olsun".

- **Page:** a claude.ai artifact, private to the owner: <https://claude.ai/artifact/LzZYxEECFDpqagpNnSvCHV>
  (slug `a1e716f2-4d7f-4e8c-984b-e5c52ae53c00`, title "Giysi Atölyesi"). Nobody else can open it unless the owner shares it.
- **Code:** `tools/garment-studio/` (not part of the app bundle; the root `tsconfig.json` leaves it out, it has its own).
- **Status:** `UI_ONLY` tool. Checked in headless Chromium (desktop and 390×844) with made-up garments. **Not yet used with a real file
  by the owner, not tried on the iPhone.**

## How the owner uses it
1. Opens the page and picks **Kadın / Erkek** and a slot: **Üst / Alt / Ayakkabı / Saç**.
2. Drops a GLB (Meshy: Download → GLB). The studio scales it, places it and fits it to the body on its own (a worker; a few seconds).
3. Refines it in the tabs:
   - **Yerleşim** (scale, width, depth, length, position, turn, limb angle);
   - **Oturma** (ease off the skin, looseness, smoothing, drape);
   - **Kesim** (hem, sleeve and leg lengths, clean edges);
   - **Doku** (the file's own picture or a repeating knit, colour, roughness, picture size, and **Dikiş ve kıvrım detayı**: see below);
   - **Fırça** (push / pull / smooth strokes on the cloth).
   The view has front/side/back/close cameras, texture/clay/gap-heatmap/wire looks, the hidden skin shown three ways, and the 13 clips
   (T-pose by default). Undo/redo covers every setting; settings and the last file are kept in the browser.
4. **Gönder** tab: Turkish and English names, the id (`<sex>_<slot>_<words>`), and a checklist that must be all green
   (fitted, ≤ 12,000 triangles, GLB ≤ 600 KB, pictures < 300 KB, nothing inside the skin, both names, id).
   **Claude'a gönder** uploads the package (assets) and writes a row in the page's database (collection `packages`).
   **İndir** saves the same package as `<id>.garment.json`.
5. Tells Claude in the chat ("giysiyi al"). The sent list on the page shows what was sent; **Sil** removes a row and its files.

**Layout:** the page itself never scrolls, so the 3D view stays put. On a desktop the settings column is on the right (410 px).
On an upright phone the view takes the top half and the settings the bottom half; turned sideways, the view is on the left and the
settings on the right. In both phone layouts the settings scroll inside their half, and the six figures sit on one line that scrolls
sideways (owner's request, 2026-12-17).

## How Claude imports a sent garment
1. `db_list(slug, "packages")`: the row has `id`, `names`, `sex`, `slot`, `asset` (the package) and `preview` (a PNG).
2. `read_asset(slug, asset)` (in parts with `byte_offset` when it is over 4 MB), saved to a file outside the repository.
3. `npm run studio:import -- <file> --dry-run`, then without `--dry-run`. The importer (`src/import/`):
   - checks the package: format, version, id pattern and its sex/slot prefix, names (no line breaks, `|` or backticks);
   - checks the files against the body: one mesh, one skin, the body's 52 joints and node names, its inverse bind matrices, the
     attributes, ≤ 12,000 triangles, GLB ≤ 600 KB, a body mask for that body, two square power-of-two JPEGs < 300 KB;
   - refuses an id that is already registered unless `--replace`;
   - refuses when `assets/avatars` would pass **6 MB** (RULES M.3; about 4.9 MB now, each garment adds 0.3–0.8 MB);
   - writes `assets/avatars/clothes/<id>.glb`, `<id>_base.jpg`, `<id>_normal.jpg`;
   - registers the garment in `CLOTH_IDS`, `CLOTHES`, `CLOTH_FILES`, `avatarCreator.cloth.<id>` (tr, en) and `assets/avatars/THIRD_PARTY.md`.
4. `npx tsc --noEmit`, `npm test` (the avatar tests check every garment file), renders on the body for the owner (RULES M.5), PR.

## Stitches and folds in the normal map (`bake.ts`, owner's request, 2026-12-17)
A garment file often has its seams, stitches, ribbing and small folds as real geometry (the owner's first t-shirt: 569,412 triangles).
The app takes at most 12,000, and the reduction removes exactly those millimetre grooves, so they used to vanish. The studio now writes
them into the normal map ("baking"): the file's full surface is sampled through its UVs (2 x 2 points per texel) and compared with the
file reduced to the garment's triangle budget (its normals smoothed twice, because the reduction keeps part of a deep groove and the fit
smooths the cloth again). The difference is stored as a tangent-space normal, so the map fits every placement and fit setting.
- **Convention:** red along the direction in which u grows, green along v (down the picture), the frame three.js builds without a
  tangent attribute (the viewer and the app both draw garments that way, pictures with `flipY = false`). A file's own glTF normal map
  has green the other way: it is turned (`flipGreen`) and laid on top of the baked detail (whiteout blend).
- **Which surface:** one picture area can be used by a shell's inner copy, by mirrored halves or by a part the fit turned the right
  way out. The samples are kept apart by the sign of each triangle's UV area and matched to the sign the finished garment uses there.
- **Setting:** *Dikiş ve kıvrım detayı* 0–200 % (0 = off, the file's own normal map or flat). A note under it says how much of the
  picture got detail. The clay look keeps the normal map, so the stitches show without colour.
- **When it cannot run:** a file without UVs, or the knit picture (it has its own pattern).
- **Cost:** the full surface is sampled once per file and picture size, the map made again only when the triangle budget or the
  placement changes. For 457,600 triangles at 1024 px (node, desktop): sampling 0.6 s, map 0.5 s; at 512 px 0.2 s + 0.3 s. Memory:
  about 28 MB at 1024 px. Not measured on a phone.
- **Checked:** `bake.test.ts` (slope directions, shells, mirrored halves, turned parts, overlapping UVs, a stitched top fitted to the
  real body); a three.js render in Chromium: low mesh + baked map against the full surface, mean brightness error 4.4 → 0.6 (front)
  and 4.9 → 0.3 (back), every flipped-channel variant worse.

## Engine (`tools/garment-studio/src/engine/`, pure TypeScript, runs in node and in the worker)
| File | Does |
| --- | --- |
| `glb.ts` | reads and writes GLB |
| `mesh.ts` | weld, rims, normals, PCA, components |
| `body.ts` | the body's landmarks, BVH (always `{ indirect: true }`), closest point, kNN |
| `place.ts` | automatic placement: tops and bottoms retargeted limb by limb (outline and cross-sections measured on the edges, so a coarse file is read right); shoes split into a pair (or one mirrored); hair on the head |
| `layers.ts` | turns inside-out parts the right way (`orientParts`), then keeps the outer layer (rays from the skin + growth) |
| `holes.ts` | openings picked by position (hem, neck, cuffs, waist, leg ends); other holes filled, slits zipped |
| `simplify.ts` | meshoptimizer reduction, subdivision |
| `fit.ts` | conform to the skin, clean curved edge cuts (rim held above the skin), drape, strokes, fold relaxing; `pushOutRigid` for shoes and hair |
| `skin.ts`, `hide.ts` | the body's weights; which body triangles the garment hides (tops/bottoms by distance from the openings, shoes/hair by enclosure) |
| `knit.ts`, `uv.ts` | the procedural knit pictures and their UVs |
| `bake.ts` | the file's fine geometry (stitches, ribbing, folds) written into the normal map |
| `export.ts` | the garment GLB (`extras.hidesBodyTriangles`, `garmentLook`, `studio`) and the package |
| `pipeline.ts` | `FitJob`: a topology stage (cached by `TOPOLOGY_KEYS`) and a shape stage; `FitError` codes (`no_chest`, `no_hips`, `no_cloth`) shown in Turkish by the page |

## Build and publish
- `npm run studio:build` writes `tools/garment-studio/dist/` (git-ignored): `index.html`, `app.js`, `worker.js`, the body pictures and,
  for a local run, the three GLBs (`clips.glb`, `female.glb`, `male.glb`) and an empty `files.json`.
- The artifact service does not serve `.glb` files beside the page. So the three GLBs are the artifact's **assets** (uploaded with
  `upload_asset`), and the page's `files.json` maps each name to its `/_blob/<id>` address (`src/app/files.ts`). Live map:
  `clips.glb` → `/_blob/24feadd2f1c0f309a1046fb41fd7de4e`, `female.glb` → `/_blob/caa7abf9f83bca986398268587928fdd`,
  `male.glb` → `/_blob/ea4f3314bce42b1e41e289c3e16b9e95`. When a body or the clips change, upload the new file and update `files.json`.
- Republish a change: build, then `publish_files` with `app.js`, `worker.js` (and `index.html` if it changed) on the slug above.
  Capabilities: `{db:{}, assets:{}, downloads:true, ui:{claims:"all"}}`.
- Checks: `npm run studio:check` (studio typecheck + tests); `npm test` runs the studio tests too; CI typechecks the studio.

## Tests (`tools/garment-studio/__tests__/`)
No garment file is committed: the tests make their garments in code (a tube top as a shell with thickness, trousers with inward
normals, box shoes, a hair cap) and fit them to the real bodies. `bake.test.ts` checks the detail map on surfaces made in code (and a
stitched tube top fitted to the real body). `import.test.ts` builds a package and checks the importer, its refusals
and its text changes on the real registry files (in memory).

## Known limits
- No cloth simulation: the garment follows the skin through the body's weights.
- Shoes and hair are rigid pieces (scaled and moved, pushed out of the skin), not re-shaped.
- A file without UVs gets knit UVs on a top and one flat colour elsewhere, and no stitch detail.
- Stitch detail where the file's UVs overlap with different surfaces is skipped (flat there); a cut edge (hem, sleeve, leg) is a new
  edge, so the file's own hem stitching is gone with the cut part.
- The send flow (assets + db) was checked with a stand-in runtime in Chromium, not on the live page.
- `assets/avatars` has a 6 MB limit: more garments need the owner's decision (smaller pictures, a higher limit, or fewer garments).
