# Handoff: Garment Studio ("Giysi Atölyesi")

> **Update 2026-12-17 (second session):** steps 1–4 and 6 below are done, step 5 is done with made-up garments (the owner's real files
> come through the page), step 7 is the final PR. The current state and how to use and import is in `docs/GARMENT-STUDIO.md`;
> `PROJECT_PROGRESS.md` section 10bi has the record. This file is kept as the history of the hand-off.

Status on 2026-12-17: **IN_PROGRESS**. Saved mid-task as a draft PR so another session (or account) can continue. Read `CLAUDE.md`,
`RULES.md` and `PROJECT_PROGRESS.md` (section 10bi) first.

## What the owner asked for (verbatim)
> "Araç sadece benim açtığım bir sayfa olsun, aktarım olarak önerin neyse o olsun, önerildiğin sıradan git hepsini yapınca merge et ve
> bana düzenleme yapacağım sayfayı ver özenerek yap baştan savma olmasın kolaya kaçma AAA kalitesinde olsun"

The plan the owner approved:
1. app slots;
2. the studio page;
3. per type, in this order: t-shirt, pants, shoes, hair;
4. merge;
5. give the owner the page link.

The studio is a private claude.ai artifact page that only the owner opens. In it the owner:
- uploads a Meshy GLB;
- picks Kadın/Erkek and a slot (Üst / Alt / Ayakkabı / Saç);
- gets an automatic scale, placement and fit to the fixed body;
- refines the fit with sliders, presets, a brush and pose playback;
- presses **Gönder**.

Transfer to Claude works like this:
- The page uploads one JSON package with `assets.upload`.
- It writes a db row in collection `packages`.
- Claude reads the row with `db_list` / `db_get` and the package with `read_asset`.
- It then imports the garment into the repo.

The owner has approved merging once everything is done.

## Done (in this branch)
- **App slots** (commit `39467f4`):
  - `CREATOR_SCHEMA_VERSION = 5`;
  - config fields top/bottom/shoes/hair;
  - multi-garment rig and garment look;
  - slot rows in the panel, i18n and tests.
- **Man's sweater** (commit `b5410cf`).
- **Engine** `tools/garment-studio/src/engine/` (pure TS, runs in node and in a worker):
  - `glb` — read/write;
  - `mesh` — weld, rims, normals, PCA;
  - `body` — landmarks, BVH (`indirect: true` is required), closest point, kNN;
  - `place` — top/bottom limb retarget, shoes pair split, hair, `lengthScale`;
  - `layers` — outer layer by body rays plus flood growth;
  - `holes`:
    - openings are picked by position (`openingPicker`): hem, neck, cuffs, waist, leg ends;
    - other holes are filled;
    - slits are zipped;
  - `simplify` — meshoptimizer;
  - `fit`:
    - PBD conform;
    - curved clean-edge cuts;
    - drape, strokes, relaxFolds;
    - `pushOutRigid` for shoes/hair: it drops the inner shell surface left inside the body;
  - `skin`;
  - `hide`:
    - tops/bottoms: distance from the openings;
    - shoes/hair: an **enclosure test** (every outward ray must hit the piece) plus an edge margin;
  - `knit`, `uv`, `export` — GLB with `extras.hidesBodyTriangles`, `garmentLook`, `studio`;
  - `pipeline` — `FitJob`, with a topology stage cached by `TOPOLOGY_KEYS`.
- **Page** `tools/garment-studio/src/app/` and `web/index.html`:
  - `protocol.ts` — worker messages;
  - `worker.ts`:
    - load / fit / pictures / package;
    - OffscreenCanvas JPEG ≤ 400 KB;
    - body GLBs fetched from its own files;
  - `viewer.ts` (three.js):
    - body with its pictures;
    - garment bound to the body skeleton;
    - hidden skin shown three ways: hide, show or mark;
    - looks: texture, clay, gap heatmap, wire;
    - the 13 clips, played in place;
    - brush picking;
  - `controls.ts` — slider table, presets, `History` (undo/redo), `slugify`, `garmentId`, `sanitiseParams`;
  - `main.ts`:
    - Turkish UI with tabs: Yerleşim, Oturma, Kesim, Doku, Fırça, Gönder;
    - report figures;
    - send / download;
    - sent list from db;
    - localStorage settings and IndexedDB last file;
    - `claude.hot` snapshot.
- **Build:** `node tools/garment-studio/build.mjs` writes `tools/garment-studio/dist/` (git-ignored; 4.4 MB):
  - `index.html`, `app.js`, `worker.js`;
  - from `assets/avatars`: the bodies, body pictures and `clips.glb`.
  - It uses `esbuild` from node_modules (transitive dependency; consider adding it as an exact devDependency).
- **Checked:**
  - `npx tsc -p tools/garment-studio/tsconfig.json --noEmit` is clean.
  - Playwright on the built page:
    - 390×844 and 1440×900;
    - t-shirt on the woman;
    - synthetic trousers on the man, using the length field, cut switch, look tab, send tab, undo and a clip;
    - brush strokes and walking on the man's sweater.
  - No console errors.
  - Node renders of the fits:
    - four real tops (woman's and man's t-shirt, woman's sweater, man's sweater): clean;
    - synthetic pants, shoes and hair: they sit right.
    - The synthetic shoe's lip is jagged because that test mesh is jagged.

## Not done yet (continue here, in order)
1. **Run the studio tests.** `tools/garment-studio/__tests__/studio.test.ts` is written but has NOT run yet; the run was interrupted. It builds a tube top, box shoes and a hair cap in code; no garment files are committed.
   - Run `node --test tools/garment-studio/__tests__/studio.test.ts`.
   - Fix any failing assertion honestly (adjust the engine, not the check).
2. **npm scripts.** The root `tsconfig.json` already excludes `tools/garment-studio`.
   - Add `"studio:build": "node tools/garment-studio/build.mjs"`.
   - Add `"studio:check": "tsc -p tools/garment-studio/tsconfig.json --noEmit && node --test \"tools/garment-studio/__tests__/*.test.ts\""`.
   - Add the studio test glob to `npm test`.
3. **Publish the page.**
   - Read `guide` topics `pages` and `design` (already followed: "Precision instrument" look: Geist, aluminium #e9eaec, orange #ff4f00).
   - Run `node tools/garment-studio/build.mjs`.
   - Call `publish_files` with every file in `dist/`: title "Giysi Atölyesi", icon "shirt".
   - Then `declare_capabilities` with `{db:{}, assets:{}, downloads:true, ui:{claims:"all"}}`.
   - Open it once, upload a test GLB, press Gönder.
   - Check with `db_list(slug, "packages")` and `read_asset`. Then delete the test row and asset from the page.
4. **Importer** `tools/avatars/import_garment.mjs` (or `.py`). It reads a package (JSON from `read_asset`, or a downloaded `.garment.json`).
   - It validates:
     - `format`/`version`;
     - id against `ID_PATTERN` and the sex/slot prefix;
     - 52 joints and IBM equal to the body's;
     - ≤ 12 000 triangles;
     - GLB ≤ 600 KB;
     - JPEGs ≤ 400 KB.
   - It writes `assets/avatars/clothes/<id>.glb`, `<id>_base.jpg` and `<id>_normal.jpg`.
   - It registers the garment in:
     - `CLOTH_IDS` (`engine/types.ts`);
     - `CLOTHES` (`engine/clothes.ts`);
     - `CLOTH_FILES` (`runtime/avatarAssets.ts`);
     - `avatarCreator.cloth.<id>` in `src/core/i18n/locales/{tr,en}`;
     - `assets/avatars/THIRD_PARTY.md`.
   - **Watch the 6 MB limit of `assets/avatars`** (now about 4.8 MB): each garment adds 0.3–0.8 MB. Report this to the owner; the limit may need a decision (RULES M.3).
5. **Per type end to end** (t-shirt, pants, shoes, hair). Use the owner's real files only when the owner sends them; test garments are never committed.
6. **Docs:**
   - RULES M.5 (new slots plus the studio flow; it still says hair/accessories do not exist);
   - `docs/AVATAR-CREATOR.md`;
   - a new `docs/GARMENT-STUDIO.md`;
   - the CLAUDE.md avatar line;
   - PROJECT_PROGRESS 10bi plus "Son güncelleme".
7. **Final checks and merge.**
   - Run `npx tsc --noEmit`, `npm test`, `npm run i18n:check` and `studio:check`.
   - Push, merge the PR (approved by the owner), then give the owner the artifact link and a Turkish report.

## Scratchpad tools used (not in the repo; recreate if needed)
- A node runner that fits a GLB and writes a garment GLB: `FitJob` plus `writeGarmentGlb`. This is what `worker.ts` does.
- A three.js harness page that loads a body plus a garment GLB and screenshots front/side/back with Playwright.
- Synthetic test meshes: marching cubes with scikit-image and trimesh. Pants are a hollow shell; shoes are a pair with foot hollows; hair is a cap with fringe.

## Gotchas
- **three-mesh-bvh:** always use `{ indirect: true }`. Without it the body index is reordered in place, which breaks the hide mask and the face ids.
- **Node strip-types:** it rejects TS parameter properties. Use explicit fields.
- **Cloned clips:** an `AnimationClip.clone()` shares its track value arrays. Copy them before editing (done in `viewer.ts`).
- **Owner rule:** do not use Meshy services ("Meshy ai ile olan bağlantıyı kes").
- **No unrequested garments:** do not create garments for the app on your own initiative.
