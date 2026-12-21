# Handoff: garments made from the body ("bedenden üret"), skirt weights, arm clearance

Status on 2026-12-21 (later the same day, the owner's second account): **steps 1-4 DONE** on branch `claude/jolly-dijkstra-99ym4x`
(PR, not merged): skirt weights, `armSpread`, "Bedenden üret" (`fromBody.ts`, `legs.ts`) and the coat remade from the body; the
details and the checks are in `docs/GARMENT-STUDIO.md` ("Made from the body", "Skirt weights and arm clearance"),
`docs/AVATAR-CREATOR.md` and `PROJECT_PROGRESS.md` 10cc. Meshy retexture of our own mesh was not used (the quilt and colour are
procedural). The "Not in this plan" list below is still open. Original status: **PLANNED, not started.** Written so that another session (the owner will use another account) can start the
work without this conversation. Read `CLAUDE.md`, `RULES.md` (section M) and `PROJECT_PROGRESS.md` (section 10cb) first, then
`docs/GARMENT-STUDIO.md` and `docs/AVATAR-CREATOR.md`.

## Why (the owner's words and what was found)
The woman's navy puffer coat (`female_top_navy_puffer_coat`, PR #129, merged) reached the phone and the owner found it bad:
> "Eller içine giriyor … niye stabil yapamıyoruz ya biz bu kıyafet işini pubg vs nasıl yapiyor mobilde" ·
> "bizim kiyafetler çok kötü gözüküyor mont mesela berbat duruyor sebebi ne" · "bizim modele göre net üretemiyor muyuz" ·
> "Zaten bizim giysi studyosu bunu yapmıyor mu"

What the renders showed (desktop Chromium, `tools/garment-studio/headless/render.mjs`):
1. **Hands go into the coat.** The coat stands 3-5 cm off the hips (`gapMeanMm` 27.8, p95 50.9); the Mixamo clips (Idle_11, Idle_12,
   Walking) keep the hands right beside the hips, so they sink into the cloth.
2. **The front splits between the legs** and the dark inside shows as a pointed wedge. `skin.ts` gives every garment vertex the
   weights of its nearest body vertices, so the right half of a long coat follows the right thigh and the left half the left thigh.
3. **The shape is warped.** The studio is a *fitting* tool, not a *making* tool: it takes a foreign file and forces it onto the body
   (this coat: scale 0.612, sleeves turned 6° and shortened to 85%, length x1.08, then laid on the skin). The file's hip balloon,
   its open front slit and its ragged surface come along; the zipper came out wavy.
4. **Detail is cut twice.** 30,000 -> 7,000 triangles (the 600 KB GLB limit; 10,000 and 8,000 were over it), and the picture is
   re-baked into 581 atlas charts that use 61% of a 1024 px picture (about 800 px of real texture for the whole coat).
5. **Flat light.** `CreatorViewport.tsx` has a hemisphere light and three directional lights: no environment map, no shadow, no
   ambient occlusion. A dark nylon garment reads as a matte black lump.
6. **An unfinished outfit.** The body is bald and barefoot with bare legs; a mid-thigh coat on it reads as a mini dress.

What games do (PUBG and the like), for the record: clothes are modelled by hand on the one base body, weights painted by hand and
checked in every animation; long coats and skirts follow both thighs and the hips (or "skirt bones" with simple physics), never one
leg; bulky tops get a small per-outfit arm offset; mobile garments stay slim at the hips; high-poly detail is baked into normal and
AO maps on a low-poly mesh; one art style for body, hair, clothes.

## The plan the owner was offered (and asked to be done in the other account)
Do these in this order; each is a separate commit, the owner sees renders before the PR is merged (RULES M.5, F.1).

### 1. Skirt weights (studio engine, `tools/garment-studio/src/engine/skin.ts`)
For tops (and later dresses, skirts) below the crotch: blend each vertex's thigh weights towards a mix of **both** thighs and the
hips, more towards the centre line (x = 0) and the hem, so the two halves of the front move together. Suggested rule: below the
crotch height `c` (from `body.ts` landmarks), share `s = smoothstep(c, c - 0.12, y) * (1 - smoothstep(0, 0.08, |x|))` (0 above the crotch, 1 low on the front centre), then
`w' = (1 - s) * w_nearest + s * (0.25 LeftUpLeg + 0.25 RightUpLeg + 0.5 Hips)`, normalised, four strongest kept; smooth the result over
the mesh's neighbours a few rounds. Test (`__tests__/studio.test.ts` style): pose the skin with a stride (left thigh forward,
right back) and check that no front-centre triangle stretches more than e.g. 1.6x, and that a short top (hem above the crotch)
gets exactly the old weights.

### 2. Arm clearance (app runtime, `creator3d/runtime/avatarRig.ts`, and the garment's extras)
A per-garment `armSpread` in degrees, written by the studio into the garment's glTF extras next to `look` (`export.ts`, read like
`readGarmentLook` in `runtime/bodyMask.ts`), applied after the mixer each frame as an extra rotation of `LeftArm` / `RightArm`
away from the body (the largest value of the worn garments). 0 for the knit tops; 6-8° for the puffer coat. Pure helper with a test
(the rotation and its sign for each side), and the world's avatars must use it too (`createRigFor` is shared). The studio's
viewer should show the same offset so the owner sees what the app does.

### 3. "Bedenden üret": make the garment from the body (studio engine + page)
A second way into the studio next to "GLB seç": the shape is the body's own surface, so nothing is warped.
- Take the body's triangles of the garment's region (top: neck to the hem height, the arms to the sleeve length; bottom: waist to
  the leg length), offset them along the normals by the ease (`clearanceAt`), add the looseness as a smooth outward push (more at
  the hem for an A-line), close the openings with straight cuts (`clipPlane`, the existing hem/sleeve/neck cuts), roll the edges
  (`thickenEdges`).
- Weights: copied exactly from the body vertex each garment vertex came from (then step 1's skirt rule).
- Hidden body triangles: the region itself (`hide.ts`).
- UVs: the existing knit/atlas layouts (`uv.ts`, `atlas.ts`).
- **Quilting for a puffer:** horizontal channels as a procedural height (bands every 8-10 cm, a few mm high) written into the normal
  map and, lightly, into the geometry; straight and even by construction.
- Colour and texture: either the studio's knit/flat colour, or **Meshy retexture of our own mesh**: the Meshy connector has
  `create_upload` (purpose for a model) and `texture_model` with `model_upload_id`, `texture_prompt`, `texture_image_url`,
  `enable_pbr`, `texture_resolution` (about 10 credits at 2k; check `get_balance` prices first and tell the owner the cost). The
  returned file keeps our UVs only if Meshy keeps them: check; if it re-UVs, bake its picture back onto our UVs (`bake.ts` has the
  machinery: `bakeAtlas` samples a high mesh's picture into the low mesh's atlas).
- Page: sliders for neck height, sleeve length, hem length, ease, looseness/flare, channel spacing and height; the same send flow.
- Limits stay: <= 12,000 triangles, GLB <= 600 KB, pictures < 300 KB, the importer's checks unchanged.

### 4. Remake the navy coat with 1-3 and replace it
`npm run studio:import -- <package> --replace`, renders (front, side, back, close, Idle, Walking, Running, Sit_and_Drink, Cheer) with
`render.mjs`, side by side with the current coat. The owner decides before the merge.

### Not in this plan (offer, do not do unasked)
- An outer-wear or "full outfit" slot (a long coat or dress replacing top + bottom; the owner was asked, no answer yet).
- Better light in `CreatorViewport.tsx` (environment map, soft shadow, AO): improves every garment and the body; needs a frame-rate
  check on a phone, which only the owner can do.
- Hair, trousers and shoes for a complete outfit.

## How the coat was made (reuse these)
- **Meshy through the connector.** In a cloud session the Meshy MCP endpoint is reachable with proxy-injected credentials when the
  account has the Meshy connector: `POST https://mcp.meshy.ai/mcp` JSON-RPC (`tools/list`, `tools/call`), header
  `Authorization: Bearer proxy-injected`. Tools: `get_balance`, `text_to_3d_preview` / `text_to_3d_refine`, `image_to_3d`,
  `texture_model`, `create_upload`, `get_task` (`wait_seconds` <= 45), `download_model`. The coat: preview
  `01a299cb-5d4b-7555-b425-2afe95a69dee` (ai_model latest = meshy-7.5), refine `01a299cc-6ca8-765f-9692-a0ac35d149fc`
  (meshy-7, PBR 2k), 30 credits; prompt in `PROJECT_PROGRESS.md` 10cb. Thumbnail URLs need `curl -L`.
- **Fitting headless:** `npm run studio:build`, then `node tools/garment-studio/headless/fit.mjs <glb> female top <id> "<tr>" "<en>"
  '<params>' <out>`: the studio's own worker in headless Chromium, the same package the page sends. The coat's params:
  `{"triangles":7000,"looseness":0.35,"ease":0.012,"hemEase":0.02,"smooth":14,"lengthScale":1.08}` (0 points inside the skin).
- **Renders:** `node tools/garment-studio/headless/render.mjs female <ids> <prefix>`: the repository's files put together like
  `avatarRig.ts` (body skeleton binding, body mask) under the lights of `CreatorViewport.tsx`; writes the shots and a sheet.
  It is not the app's screen: say so in the report.
- After the fit the coat's colour picture had its light zipper and lining patches (1.6% of the pixels) darkened to gunmetal
  (`assets/avatars/THIRD_PARTY.md`). Garments made from the body should not need that.

## Things to know
- `assets/avatars` limit is 8.5 MB (7.6 MB used). The app test and the importer (`AVATAR_FOLDER_LIMIT`) must stay equal.
- The top slot's lowest point is y 0.75 in the avatar test (`SLOT_RANGE`) since the coat.
- The garment studio page is a claude.ai artifact **private to the owner's first account** (`docs/GARMENT-STUDIO.md`). Another
  account cannot republish it. Either the owner keeps using that page, or the new session publishes a new private page from
  `tools/garment-studio/dist` (same steps as "Build and publish" in `docs/GARMENT-STUDIO.md`, new slug) and records the new link there.
- Never commit Meshy source files (RULES M.3); record every new garment's source in `assets/avatars/THIRD_PARTY.md`.
