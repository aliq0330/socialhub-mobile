# Garment studio ("Giysi Atölyesi")

A private page that only the owner opens. In it the owner fits a garment file to one of the two fixed bodies and sends it to Claude,
who brings it into the app. Owner's request (2026-12-17): "Araç sadece benim açtığım bir sayfa olsun … AAA kalitesinde olsun".

- **Page:** a claude.ai artifact, private to the owner. **Current page (2026-12-21, the owner's second account, with "Bedenden üret"):**
  <https://claude.ai/artifact/CQ9YCVYajzyTbuwaeDqPgM> (slug `5c4fe4c5-6626-45fc-95a9-810f211eb3a2`, title "Giysi Atölyesi").
  The first page <https://claude.ai/artifact/LzZYxEECFDpqagpNnSvCHV> (slug `a1e716f2-4d7f-4e8c-984b-e5c52ae53c00`) belongs to the owner's
  first account, which alone can republish it; it does not have the 2026-12-21 changes. Packages sent from one page are read from that
  page's own database. Nobody else can open either page unless the owner shares it.
- **Code:** `tools/garment-studio/` (not part of the app bundle; the root `tsconfig.json` leaves it out, it has its own).
- **Status:** `UI_ONLY` tool. "Bedenden üret" was checked on the built page in headless Chromium (make a top, the cut/look tabs,
  quilting on), not on the live page or a phone. Checked in headless Chromium (desktop and 390×844) with made-up garments. **Not yet used with a real file
  by the owner, not tried on the iPhone.**

## How the owner uses it
1. Opens the page and picks **Kadın / Erkek** and a slot: **Üst / Alt / Ayakkabı / Saç**.
2. Drops a GLB (Meshy: Download → GLB). The studio scales it, places it and fits it to the body on its own (a worker; a few seconds).
   **Each slot holds its own file** (owner's request, 2026-12-17: "hem kazak hem saç hem pantolon hem ayakkabı ekleyebilelim aynı
   anda"): a top, trousers, shoes and hair are worn on the body at once. The slot buttons choose which one the tabs edit and send;
   a dot marks the slots that hold a garment, the status line names the others. Each slot keeps its own settings, undo history,
   names and file (in the browser). **Yerleşim → "… giysisini çıkar"** takes a slot's garment off. A body triangle is hidden when
   any worn garment hides it. Changing the body fits every worn garment again.
   **Or "Bedenden üret"** (2026-12-21, tops and bottoms): no file at all; the garment is made from the body's own surface (see
   "Made from the body" below). The button is on the empty view's card and in **Yerleşim** for the Üst and Alt slots.
3. Refines it in the tabs:
   - **Yerleşim** (scale, width, depth, length, position, turn, limb angle);
   - **Oturma** (ease off the skin, looseness, smoothing, drape, **Kol açıklığı** = `armSpread` for tops, and for a made top
     **Etek açılımı** = the skirt's flare);
   - **Kesim** (hem, sleeve and leg lengths, clean edges, thick edges; a made garment also has **Yaka / bel yüksekliği**);
   - **Doku** (the file's own picture or a repeating knit, colour, roughness, picture size, and **Dikiş ve kıvrım detayı**: see below);
   - **Fırça** (push / pull / smooth strokes on the cloth).
   The view has front/side/back/close cameras, texture/clay/gap-heatmap/wire looks, the hidden skin shown three ways, and the 13 clips
   (T-pose by default). Undo/redo covers every setting of the chosen slot; settings and each slot's file are kept in the browser.
4. **Gönder** tab (for the chosen slot; to send all four, send each slot in turn): Turkish and English names, the id (`<sex>_<slot>_<words>`), and a checklist that must be all green
   (fitted, ≤ 12,000 triangles, GLB ≤ 600 KB, pictures < 300 KB, nothing inside the skin, both names, id).
   **Claude'a gönder** uploads the package (assets) and writes a row in the page's database (collection `packages`).
   **İndir** saves the same package as `<id>.garment.json`.
5. Tells Claude in the chat ("giysiyi al"). The sent list on the page shows what was sent; **Sil** removes a row and its files.

**Layout:** the page itself never scrolls, so the 3D view stays put. On a desktop the settings column is on the right (410 px).
On an upright phone the view takes the top half and the settings the bottom half; turned sideways, the view is on the left and the
settings on the right. In both phone layouts the settings scroll inside their half, and the six figures sit on one line that scrolls
sideways (owner's request, 2026-12-17).

## Headless (without the page)
`tools/garment-studio/headless/fit.mjs` runs the studio's own worker in headless Chromium and writes the same package the page sends
(after `npm run studio:build`); with `--body` in place of the file it makes the garment from the body. `headless/render.mjs` renders
registered garments on a body like the app's rig (with the garments' `armSpread`). Usage in the files' headers and in
`docs/HANDOFF-GARMENT-FROM-BODY.md`. The navy puffer coat was made with:
`node tools/garment-studio/headless/fit.mjs --body female top female_top_navy_puffer_coat "Lacivert puf mont" "Navy puffer coat"
'{"triangles":8000,"ease":0.012,"hemEase":0.01,"hemCut":0.76,"flare":0.06,"drape":0.035,"quiltSpacing":0.09,"quiltDepth":0.004,"knitColour":[30,38,70],"armSpread":7,"roughness":0.55}' <out>`.

## Made from the body ("Bedenden üret", `fromBody.ts`, 2026-12-21)
Owner's question after the first puffer coat: "bizim modele göre net üretemiyor muyuz". A fitted file keeps its own shape (the coat's
hip balloon, open slit, wavy zipper); a garment made from the body has none of that by construction.
- **Shape:** the body's welded surface in the garment's region (top: collar `upperEdge` to the hem `hemCut`, the arms to `sleeveCut`
  from the shoulder joint; bottom: waist `upperEdge` to the leg ends `legCut`), cut by exact planes, the largest piece kept,
  subdivided then reduced to the budget (even triangles: a straight zipper in every pose), moved off the skin along the body's
  normals by the clearance (ease + hem ease), smoothed over the body's hollows (`conform`, looseness 1), `drape`, the brush strokes,
  fold relaxing. The cut heights start at the body's measures (`bodyDefaults`) and 0 means that default.
- **Skirt:** a top whose hem is below the legs' join (`skirtJoinHeight` in `legs.ts`: the lowest height where the body's slice is one
  loop; woman 1.05 m, man 1.01 m, measured) continues as one ring of rows round both legs, at least the legs' outline plus the
  clearance away and widened by `flare` (metres per metre down). The thighs under it are hidden down to 3.5 cm above the hem.
- **Weights:** each body-part vertex keeps the weights of the skin point it came from; the skirt and the edge strips take the
  nearest; then the skirt rule (`skirtWeights`, below) for a top.
- **Pictures:** the garment's own atlas (`atlas.ts`), drawn procedurally (`quiltPictures`): one colour (**Kumaş rengi**, navy by
  default, times the tint) and, with **Kapitone aralığı** > 0, quilted channels (horizontal on the body and the skirt, counted from
  the hem; rings round the sleeves from the cuff; a seam at the armhole), the seams a little darker, and for a top a zipper down the
  front (tape and teeth). The channels are a height field written into the normal map (strength = the detail slider, 6 mm at 100 %)
  and, by **Kapitone kabarıklığı**, into the geometry. Thick edges are 8 mm on a quilted garment, 4 mm on plain cloth.
- **Limits:** the skirt comes out of the triangle budget; the result never passes 12,000 (the thick edges get what is left).
- The package's `source` is `{ fileName: "made from the body", triangles: 0 }`; the page remembers a made slot in the browser
  (`#made`) and makes it again on reload.

## Skirt weights and arm clearance (2026-12-21, `docs/HANDOFF-GARMENT-FROM-BODY.md` steps 1-2)
- **Skirt weights (`skin.ts` `skirtWeights`, every top):** below the legs' join `c`, each vertex's share
  `s = smoothstep((c - y) / 0.04) · (1 - smoothstep(|x| / 0.24))` of its nearest weights goes to 0.25 LeftUpLeg + 0.25 RightUpLeg +
  0.5 Hips, smoothed over the neighbours for 6 rounds (below `c` only), four strongest kept. The handoff's first guess (0.12 / 0.08 /
  4 rounds) still stretched the front centre 3.7x in a 30° stride; these constants give about 1.5x at 20° (nearest weights: 24x).
  A top that ends above `c` keeps exactly the nearest weights (tested).
- **Arm clearance (`armSpread`, tops):** degrees written into the garment GLB's extras (only when > 0). The app
  (`creator3d/engine/armSpread.ts`, `runtime/armSpread.ts`, used by `avatarRig.ts`, so the world too) turns both upper arms that much
  further from the body after every clip frame, about the chest's forward axis (the largest value of the worn garments). The studio's
  viewer and `render.mjs` do the same. The puffer coat uses 7°.

## How Claude imports a sent garment
1. `db_list(slug, "packages")`: the row has `id`, `names`, `sex`, `slot`, `asset` (the package) and `preview` (a PNG).
2. `read_asset(slug, asset)` (in parts with `byte_offset` when it is over 4 MB), saved to a file outside the repository.
3. `npm run studio:import -- <file> --dry-run`, then without `--dry-run`. The importer (`src/import/`):
   - checks the package: format, version, id pattern and its sex/slot prefix, names (no line breaks, `|` or backticks);
   - checks the files against the body: one mesh, one skin, the body's 52 joints and node names, its inverse bind matrices, the
     attributes, ≤ 12,000 triangles, GLB ≤ 600 KB, a body mask for that body, two square power-of-two JPEGs < 300 KB;
   - refuses an id that is already registered unless `--replace`;
   - refuses when `assets/avatars` would pass **8.5 MB** (RULES M.3; 7.35 MB now, each garment adds 0.3–0.8 MB);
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

## The garment's own picture layout (`atlas.ts`, owner's second report, 2026-12-17)
The owner's t-shirt still showed no stitches and its cloth a noisy pattern: its UVs are a projection of a tileable jersey swatch,
the front and back, the inside and outside all on the same spots of the picture (+ and − UV-area signs cover exactly the same
texels). Nothing that belongs to one place of the garment can be written into such UVs. So tops and bottoms now get **their own
layout** and the pictures are made for it:
- **Atlas** (`makeAtlas`): charts grown over the reduced garment while its triangles face within 50° of the chart's direction
  (a crease over 60° stops them), laid flat by projection (no triangle can turn over), split where a chart would fold onto itself,
  turned along their long axis and packed in rows at one scale (the owner's tee: 278 charts, 68 % of a 1024 picture, 1.6 mm a
  texel, 57 ms).
- **Back to the file** (`restPositions`, `turnedFaces`): the reduced garment's vertices are vertices of the file, found again by
  position (a vertex made later, in a filled hole, lies between its neighbours); the parts the fit turned the right way out are
  carried along.
- **Bake** (`bakeAtlas`): every vertex of the full file is put on the garment in the file's space (closest point, at most 2 cm,
  facing the same way, so the inside of a shell and the far side of a sleeve stay out), its triangles drawn into the atlas: the
  normal (in the frame three.js builds, see the convention above), the file's own normal map on top, and the colour from the file's
  picture at the file's UVs. A file triangle across two charts is cut in four, again and again (at most 6 times, down to one drawn
  sample), until each piece lies in one chart, and each piece is drawn in its own chart: skipping it left a band 1–2 cm wide
  without the file's surface where the file has large flat triangles (the strip down the owner's chest). The file's inner side
  is drawn too, in a second pass and only into texels the outer side left empty. A garment triangle that the file's space turns
  over or twists is skipped (its picture frame would be mirrored: those were bright shards). Gaps inside a chart are grown from their neighbours,
  only inside the garment's area and a margin round it. The pictures follow the topology settings, not the fit: the fit moves the
  vertices and the cuts split triangles inside their charts.
- **Smoothing next to a cut** now moves the cloth only across itself, not along it: a vertex sliding along the cloth slides its
  picture too, which drew the hem's straight stitch as a zigzag.
- **"Düz kenarlar"** cuts at most `CUT_DEPTH` (6 mm) under an opening's local middle line (`cutLine`): the teeth go, the band next
  to the edge stays. Before, the cut went up to the deepest notch (17 mm at the owner's hem, 9 mm at the neck) and took the
  stitched band with it. Levelling the rim instead of cutting it was tried and dropped: the neck kept its teeth.
- Shoes and hair keep the file's UVs; when those overlap (over 5 % of the texels), the detail step turns itself off and says so.
- **Owner's tee in Chromium (1024 px):** noisy pattern gone, the hem stitch and the neck rib with its stitch line show in the clay
  and textured looks; 569,412 file triangles, 93 % of the garment's picture area covered, 26 % with marked detail, mean tilt 6.4°;
  bake 1.7–2.3 s (node); colour JPEG 155 KB, normal 117 KB. The cuff stitch and a strip down the chest were open (next item).
- **Chart edges, owner's follow-up (2026-12-17):** with the cutting of file triangles across charts, the strip down the chest is
  gone; 98 % of the garment's picture area covered (was 93–95 %), 108,580 triangles and pieces cut, bake 2.8 s (node), page load
  7.7 s, colour 159 KB, normal 117 KB. The **cuff stitch** is in the map: measured along the arm, the baked tilt peaks 14–22 mm
  from the sleeve's end (the file's stitch, the end is slanted), and the side view shows it as a thin ring round the sleeve. It is
  fainter than the hem's.
- **Tried and dropped: more triangles along the openings.** The same budget, with a 3 cm band along the neck, hem and sleeve ends
  kept finer (meshoptimizer with locked vertices, two passes: 1,207 → 2,226 triangles near the openings, 10,640 in all). The neck
  rib got a little rounder, but the hem got worse: the finer band keeps the file's turn-up where the hem folds inward, it shows as
  a zigzag line above the edge, the hem stitch is lost behind it and small facets appear. A milder share (1,637) did the same. Not
  merged; a thicker, rounder edge needs the turn-up handled first.

## The turn at the openings and thick edges (owner's request, 2026-12-17)
"İçe kıvrılan kısmı düzelt, kenarları kalınlaştır": the outer layer kept the cloth turning under at a hem, neck rib or cuff as far
as it faced away from the body, and where it stopped jumped from one triangle to the next, so the edge curled inward in a zigzag
(a light band inside the neck, a thin line under the hem). And the fit keeps one sheet, so every edge was a line with no thickness.
- **`trimTurn` (`layers.ts`)**, after the outer layer: a triangle goes when it lies within 12 mm (along the surface) of an opening,
  faces more than 60° away from the cloth around it, and is joined to the opening through such triangles. The cloth's direction
  is the vertex normals averaged, then carried into the 12 mm band from outside it (averaged inside the band, the turn pulled the
  reference with it and nothing was cut). The edge then runs along the fold's crest. Owner's tee: 235 triangles off.
- **`clothThickness` (`edges.ts`)**: rays from the outer layer 3–20 mm from an opening, straight inwards to the file's next
  surface; the median, kept in 1.5–8 mm (3 mm for a file with one sheet). Owner's tee: 6.8–10.8 mm measured (10–90 %), 8 mm used.
- **`thickenEdges` (`edges.ts`)**, the last step of the fit (Kesim tab, **"Kalın kenarlar"**, on for tops and bottoms): the edge's
  line is smoothed along its length first (Taubin's in-and-out steps, so a round neck does not shrink; at most 4 mm), then every
  opening's edge gets a strip that rolls round by the thickness: a half circle from the edge to the thickness inside it, in up to
  three rows (60°, 120°, 180°). Next to the skin the roll gets thinner (its inner side 1.5 mm off) and the inner rows are pushed
  out. The strip's picture is the cloth's picture next to the edge, one point per vertex, so the file shares the strip's
  vertices (a picture point per strip corner made the owner's tee 615 KB, over the limit; shared, 583 KB).
- **The strip comes on top of the triangle budget**, as many rows as fit under the 12,000 limit (3, 2, 1 or none, with a note).
  Taking it out of the budget was tried and dropped: the owner's tee at 8,633 triangles instead of 10,495 lost the hem stitch
  in the clay look and its neck got lumpy, with or without the trim.
- **Owner's tee in Chromium**: 10,521 + 1,308 strip triangles (2 rows, 327 edges) = 11,829, GLB 583 KB, nothing inside the skin.
  The hem stitch stays as it was and the hem gets a round, thick bottom edge; the neck's light inner band and the dark gap behind
  the neck are gone. Left: a few shallow dips along the front of the neck. The trousers (no inner side): 192 edges, 3 rows, 3 mm.

## Engine (`tools/garment-studio/src/engine/`, pure TypeScript, runs in node and in the worker)
| File | Does |
| --- | --- |
| `glb.ts` | reads and writes GLB |
| `mesh.ts` | weld, rims, normals, PCA, components |
| `body.ts` | the body's landmarks, BVH (always `{ indirect: true }`), closest point, kNN |
| `place.ts` | automatic placement: tops and bottoms retargeted limb by limb (outline and cross-sections measured on the edges, so a coarse file is read right); shoes split into a pair (or one mirrored); hair on the head |
| `layers.ts` | turns inside-out parts the right way (`orientParts`), then keeps the outer layer (rays from the skin + growth); `trimTurn` takes the cloth turning under at the openings off |
| `edges.ts` | the cloth's thickness at the openings (`clothThickness`) and the rolled, thick edges (`thickenEdges`) |
| `holes.ts` | openings picked by position (hem, neck, cuffs, waist, leg ends); other holes filled, slits zipped |
| `simplify.ts` | meshoptimizer reduction, subdivision |
| `fit.ts` | conform to the skin, clean curved edge cuts at most 6 mm deep (`cutLine`; rim held above the skin), drape, strokes, fold relaxing; `pushOutRigid` for shoes and hair |
| `skin.ts`, `hide.ts` | the body's weights and the skirt rule (`skirtWeights`); which body triangles the garment hides (tops/bottoms by distance from the openings, shoes/hair by enclosure) |
| `legs.ts` | the body's welded surface, which skin is on the arms, and the legs' join height (`skirtJoinHeight`) |
| `fromBody.ts` | "Bedenden üret": a top or bottom made from the body (`makeFromBody`), its skirt, the quilt shape and its pictures (`quiltPictures`) |
| `knit.ts`, `uv.ts` | the procedural knit pictures and their UVs |
| `atlas.ts` | the garment's own picture layout (charts by direction, projection, overlap split, row packing) |
| `bake.ts` | the file's fine geometry (stitches, ribbing, folds) written into the normal map: into the file's UVs (shoes, hair) or, with the colour, into the garment's atlas (tops, bottoms) |
| `export.ts` | the garment GLB (`extras.hidesBodyTriangles`, `garmentLook`, `studio`) and the package |
| `pipeline.ts` | `FitJob`: a topology stage (cached by `TOPOLOGY_KEYS`) and a shape stage; `FitError` codes (`no_chest`, `no_hips`, `no_cloth`) shown in Turkish by the page |

## Build and publish
- `npm run studio:build` writes `tools/garment-studio/dist/` (git-ignored): `index.html`, `app.js`, `worker.js`, the body pictures and,
  for a local run, the three GLBs (`clips.glb`, `female.glb`, `male.glb`) and an empty `files.json`.
- The artifact service does not serve `.glb` files beside the page. So the three GLBs are the artifact's **assets** (uploaded with
  `upload_asset`), and the page's `files.json` maps each name to its `/_blob/<id>` address (`src/app/files.ts`). Live map of the current
  page: `clips.glb` → `/_blob/9596a42c032a0135a063518bfcf0676c`, `female.glb` → `/_blob/87d94d609881f3e6058f0a3a143a90ea`,
  `male.glb` → `/_blob/0ac4afbcfb1f1a723f4549e07776d4ab` (the first page: `24feadd2…`, `caa7abf9…`, `ea4f3314…`). When a body or the clips change, upload the new file and update `files.json`.
- Republish a change: build, then `publish_files` with `app.js`, `worker.js` (and `index.html` if it changed) on the current slug.
  Capabilities: `{db:{}, assets:{}, downloads:true, ui:{claims:"all"}}`.
- Checks: `npm run studio:check` (studio typecheck + tests); `npm test` runs the studio tests too; CI typechecks the studio.

## Tests (`tools/garment-studio/__tests__/`)
No garment file is committed: the tests make their garments in code (a tube top as a shell with thickness, trousers with inward
normals, box shoes, a hair cap) and fit them to the real bodies. `bake.test.ts` checks the detail map on surfaces made in code, the
atlas bake on a thick shell (outer colour and ridges, nothing of the inner side) and a stitched tube top fitted to the real body
(grooves and colours in its atlas; a file facing inwards gives the same), and a sheet folded 70° whose file triangles straddle the
fold between two charts (cut and drawn on both: 99 % covered, 97 % when they are skipped). `atlas.test.ts` checks the layout (every triangle inside,
none turned over, no texel shared between charts, one scale), the way back to the file and the capped cut line. `import.test.ts` builds a package and checks the importer, its refusals
and its text changes on the real registry files (in memory). `edges.test.ts` checks the turn under a hem taken off (the edge at the
crest, an opening with no turn untouched), the thickness of a two-sheet tube (5 mm; one sheet: none), the roll (rows × 2 triangles
per edge, the inner side the thickness in, one picture point per strip vertex, fewer rows or none with less room) and a fitted tube
top with thick edges (under 12,000 triangles at any budget, nothing inside the body). `skin.test.ts` checks the skirt rule on a
tube round the real woman's hips and legs (front stretch in a 20° stride under 1.6x; a short top unchanged) and the join height on
both bodies. `fromBody.test.ts` makes the puffer coat and trousers from the real woman (limits, nothing inside the skin, the right
openings: one hem round both legs, weights, GLB size, quilt relief), the page's defaults in time and the largest budget under 12,000.

## Known limits
- No cloth simulation: the garment follows the skin through the body's weights.
- Shoes and hair are rigid pieces (scaled and moved, pushed out of the skin), not re-shaped.
- A file without UVs gets knit UVs on a top and one flat colour elsewhere, and no stitch detail.
- Shoes and hair: stitch detail where the file's UVs overlap with different surfaces is skipped (off entirely past 5 %). Tops and
  bottoms: a length cut (hem, sleeve, leg) is a new edge, so the file's own hem stitching is gone with the cut part. The thick edge
  is a simple roll of one measured thickness for the whole garment (a neck rib and a hem get the same), and at a budget near
  12,000 it has fewer rows or none.
- The send flow (assets + db) was checked with a stand-in runtime in Chromium, not on the live page.
- Made from the body: the cloth still follows the skin through the weights; sitting with the knees wide (`Sit_and_Drink`) the thighs
  come through the lower skirt, and in a long stride a small slit opens at the hem's front. Only straight horizontal cuts and
  channels; no collar, pockets, buttons or hood.
- `assets/avatars` has an 8.5 MB limit (6 MB until 2026-12-21; 7.6 MB used with the first puffer coat, 7.35 MB with the coat made from the body): more garments need the owner's decision (smaller pictures, a higher limit, or fewer garments).
