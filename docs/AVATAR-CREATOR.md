# 3D Avatar Creator

Status (2026-12-10): `UI_ONLY` for the 3D model, `BACKEND_CONNECTED` for saving (migration `20260701000000` applied by `deploy.yml`).
**Never run on a phone.** Rendering was verified in headless desktop Chromium (software WebGL) with the same rig code; the iOS bundle
builds (`expo export --platform ios`). Everything about expo-gl on a device (texture upload, skinning, memory, fps, download time) is
**unverified**.

**Stylized avatars (2026-12-14): the app's avatars are now one stylized man and one stylized woman** (owner's decision: "bu
yüklediğim modellerimiz uygulamaya asıl avatarlarımız"). Bodies from the owner's Meshy models, built by `tools/avatar-stylized/`
(see its `README.md`). Height, weight and head are fixed. The creator follows the owner's mockup: **Body** tab (skin, hair, face, eyes,
brows) and **Outfit** tab (top, bottom, shoes, jewellery, accessories); men and women see only their own hair styles, clothes,
jewellery and accessories (male bottoms: cargo trousers / cargo shorts). The look is stored as `config.stylized` (`StylizedLook`,
`engine/stylized.ts`) inside the same `avatar_creator_config` document, so no migration was needed. A look saved before (classic
MakeHuman model, no `stylized` key) opens in the creator as the stylized default of its sex; until it is saved again, rooms still draw
it with the classic model (`runtime/rigFactory.ts` picks the rig by `config.stylized`). The classic models and their sliders are still in
the code and will be removed later (owner: "ilerde diğer modelleri tamamen kaldırcaz"). Checked in headless desktop Chromium on the web
export (creator both sexes, every tab, a 3D park room): **not run on a phone**.

Route: `/avatar/creator` (entry: Avatar → Edit avatar → "3D avatar creator"). Code: `src/features/avatar/creator3d/`.

**Web (2026-12-10, second round):** the same app now also builds for the web and is published to GitHub Pages by `.github/workflows/web.yml`
(`docs/WEB.md`). The creator runs live there: every slider, chip and colour changes the real 3D model in the browser. Checked in headless
desktop Chromium on the exported web build (390×844 and 375×667 viewports): load, live preset/slider changes, sex switch both ways,
eye colour change. Not checked: Safari / iPhone browser, the deployed site itself before the first workflow run.

![bodies](avatar-creator/qa-bodies.jpg)
![faces](avatar-creator/qa-faces.jpg)

*Headless Chromium renders of the real baked files: default man 176 cm; muscular 200 cm; heavy 160 cm in a suit with full beard; default
woman 164 cm; curvy 172 cm in a dress; slim 152 cm; face default / face with 9 sliders, different left/right eye colours and a smile /
square face preset with lips, cheekbones, blonde hair, "surprised".*

![fixes](avatar-creator/qa-fixes.jpg)

*Second round. Row 1, before: blouse patches under the jeans waistband, ragged tank/shorts waist, buzz cut without scalp. Row 2, after:
clean waistbands (tuck + lift), scalp shaded in the hair colour. Row 3, new: freckles + a mole + hazel eyes, amber eyes at +100 % iris
size, the full beard at half its triangles with the skin under it shaded.*

## What is real (and how it is proven)

| Requirement | How it is done | Proof |
| --- | --- | --- |
| Separate male and female semi-realistic base models | Two MakeHuman bases (Ara 3D Gen exporter), medium detail: body ~15k vertices with hands, fingers, feet, ears, eyes, teeth, tongue, lashes, brows; 69-joint game rig + jaw/eye bones; A-pose | `creator3d.test.ts`: "the two bodies are separate anatomies, not a scaled copy" |
| Every slider changes geometry | 110+ sliders, each id IS a baked morph target (the exact vertex difference between two exports of the same character). No slider without a target. | tests "every slider and face shape has a real morph target that moves vertices", "applies real deltas: the nose changes and the feet do not" |
| Height 145–215 cm | The height macro is solved so the measured head-to-sole height equals the requested cm, after all other sliders | test "the height is solved …" (within 0.6 cm); renders measure 200/160/152 cm |
| Longer limbs bend at the right place | Bone rest positions move with every morph (joint deltas baked per target), inverse bind matrices recomputed; walking clip scaled at the hips | tests "bone offsets follow the weights", "the height macro really changes the measured height and moves the bones" |
| Face shapes oval/round/square/rectangle/triangle/heart/diamond + long/wide | 7 real MakeHuman head targets + 2 presets of width/length | test "presets set real morphs" |
| Realistic face (`realistic` face preset, **the default of new avatars** since 2026-12-10) | A head the owner made with Meshy AI (image-to-3D, from an AI portrait) is fitted onto the base: similarity ICP, then 6 rounds of point-to-plane projection with diffusion fill and seam welding; the difference is one more unipolar morph target `faceRealistic` (eyes, teeth, brows, lashes and the eye/jaw bones follow). Its colours are baked into a 2048² skin picture (`skin_realistic_<sex>.jpg`, colour-matched to the body skin, neck blended). The preset also hides the brow cards (brows are painted). All other sliders, clothes, hair and expressions keep working on top. `tools/avatar-creator/fit_face.py` | fit residual on the male face: median 2.2 mm → 0.7 mm to the scan; tests "the fitted head is a unipolar morph …", "the realistic preset sets the shape, the skin and painted brows"; renders `docs/avatar-creator/realistic-face.jpg` (left: before, middle: realistic preset, right: the Meshy head) |
| Body types slim/average/curvy/heavy/athletic/muscular | Presets of real sliders | same test |
| Expressions normal/happy/smile/laugh/sad/surprised/angry/wink/talk | 20 ARKit-named GPU morph targets on face, brows, lashes, mouth; blinking; talk animation | test "expressions only use real blend shapes"; face renders |
| Eye colour, separate per eye | 13 iris textures (11 MakeHuman + hazel and amber derived from them by `tools/avatar-creator/derive_eyes.py`); the eyeball mesh is split into left/right material groups at load | face render (blue/green); test "every eye colour on offer has a picture" |
| Iris size | Eye shader scales the iris and pupil around their measured centres (0.8×–1.25×) | render at +100 %/−100 %; test "iris size maps to a bounded scale" |
| Freckles, moles | Skin shader: spots placed by a hash of the skin picture's UV cell (they stay on the skin when the body changes); freckles only on face, neck and shoulders (per-vertex weight) | render; tests "freckles are limited to …", "new look fields are optional …" |
| Scalp and beard shade | Under the buzz cut / cornrows (hair colour) and under every beard (beard colour) the skin is tinted, so sparse cut-out cards read as a full haircut / beard | render; test "the scalp shade covers …" |
| Skin | 5 skin textures (young light/dark/East Asian, middle-aged, older) + the realistic face picture × tint (9 swatches or any HEX) × shine | renders |
| Hair | 17 real 3D hair meshes, any colour (neutral textures × tint); cut-out edges smoothed with alpha-to-coverage where MSAA is on | renders |
| Beard/moustache | 4 real meshes (male), any colour; full beard thinned from 47 856 to 23 886 triangles and goatee from 20 754 to 12 222 by dropping whole cards (`tools/avatar-creator/thin_cards.py`, seed 7) | render; test "the thinned beards stay inside the mobile budget" |
| Modular clothing | 44 separate GLB items (tops, jackets, bottoms, dress, shoes, hats, glasses, watches, necklaces, rings, earrings) skinned to the same skeleton; every item vertex bound to 4 body vertices so clothes follow every body morph | test "clothes follow the body (deformation transfer)"; renders at 152–200 cm |
| No clipping | (1) body vertices under a garment are hidden (MakeHuman rule); (2) a garment's triangles over body covered by a higher-layer garment are hidden (`coverMaskFor`); (3) depth priority per layer; (4) clash rules (oversized tee + blazer etc.); (5) **tuck**: a tucked top (blouse, tank, shirt and tie) is pulled to the body inside the trousers' region (`tuckMaskFor` grown 2 rings, `tuckRestPositions`); (6) **lift**: a bottom whose waistband shows is moved 8 mm out along the body normal (`bottomWaistShows`, `inflateRestPositions`), because tight shorts/trousers were baked partly inside the skin | tests "a tucked garment is pulled …", "a lifted bottom moves …", "trousers are lifted … only while their waistband shows"; every top × every jacket rendered for both sexes; waist renders above |
| Animations | 13 CMU mocap clips (idle, walk, run, wave, cheer, clap, laugh, talk, dance, bow, thumbs up, look around, sit) + 1 retargeted Mixamo-rig pose, "Left hand on hip" (2026-12-14, an emote of the 3D rooms, see below) | render; `__tests__/poseClip.test.ts` |
| Undo/redo, random, reset, compare, favourites (5), views, saved camera angle, auto face zoom | `engine/history.ts`, `engine/camera.ts`, screen | tests "undo and redo", "random looks are reproducible and valid", local store tests |
| Settings as JSON (not geometry) | `AvatarCreatorConfig` v1, sparse, < 16 KB, tolerant reader | tests "normalize is tolerant and clamps", "round-trips through its stored JSON and stays small" |
| Supabase | `avatars.creator_config jsonb` (additive) + column grants; RLS of `avatars` unchanged | `supabase/verification/local_avatar_creator.py` 26/26 on local Postgres 16 |

## Everyone's avatar is the 3D avatar (2026-12-10)
- Profile tab and every profile page show the saved 3D avatar live (`creator3d/components/Avatar3DView.tsx`: idle animation, a
  sideways swipe turns it, a vertical drag still scrolls the page). The profile picture stays in the profile card; small places
  (lists, chat) keep showing the picture. The 3D scene only exists while its screen is in front (frees GPU memory on other tabs).
- Data: `useCreatorAvatarOf(userId)` reads `avatars.creator_config` (RLS `avatars_select` = profile privacy).
- First sign-in: an account whose saved 3D look was read and is empty is sent to `/avatar/creator?required=1` once per app start.
  Required mode has no X, blocks leaving (`usePreventRemove`) until the avatar is saved to the account; only if the 3D view fails
  to load does "skip for now" appear. A failed check never redirects. Demo mode is not onboarded.
- The creator and the 3D rooms close only with an X (no swipe back, RULES.md C.5).
- **Crash guard (2026-12-10):** the creator is opened automatically on first sign-in, so a creator that kills the app (Android Expo
- **Start-up diagnostics (2026-12-13):** every creator stage is also written to the app-wide start-up trail (`creator:<stage>`, `src/core/diagnostics`). When the previous launch died during start-up, the next launch shows the trail at the top of the screen and runs in safe mode: the creator is not opened automatically.
  Go reported: app closes before the home screen) would repeat on every launch. Each creator launch writes a breadcrumb with the stage
  it reached (`open`, `gl:context`, `rig:files`, `rig:parsed`, `rig:built`, `apply:shape|worn|look|done`) into AsyncStorage
  (`avatar-creator-launch`); it is deleted when the creator is ready or closed normally. A breadcrumb found at the next launch means
  the app was killed: the automatic opening is skipped (`mayAutoOpenCreator`, `engine/launchGuard.ts`) and the profile's avatar card
  shows "something went wrong last time" with the last stage. The user can still open the creator by hand. Writes are best effort
  (a stage written in the last milliseconds before a kill may be missing).
- 3D rooms: every player walks as their own 3D avatar (`list_room_creator_avatars`; nearest 8 as full rigs, the rest as light
  stand-ins; real clips). See `docs/MOBILE-3D-PERFORMANCE.md`. The 2D map was removed.
- The 2D avatar (Phase 3 editor, SVG renderer, catalogue, saved looks, favourites, thumbnails) was deleted from the app. `/avatar`
  redirects to the creator. A new `avatars` row written by the creator fills the two required legacy columns with
  `character_type = 'creator3d'`, `body_model_id = 'creator3d.<sex>'`; the 2D columns and tables stay in the database, unused.

## Architecture

```
tools/avatar-creator/         bake pipeline (Python): prepare.py → npx ara3d export → bake.py → gen_assets_ts.py
assets/avatar-creator/<sex>/  base.glb, shapes.bin, anims.glb, items/*.glb, textures/*, manifest.json   (~31 MB per sex)
src/features/avatar/creator3d/
  engine/      pure TS, unit-tested: types, sliders, morphEngine, wardrobe, palettes, config, history, expressions, camera
  runtime/     three.js: avatarRig.ts (loader + apply), files.ts (expo-asset bytes, glTF, textures), generatedAssets.ts
  components/  CreatorViewport (GLView, orbit, pinch), CreatorPanel (12 categories), CreatorSlider
  screens/     AvatarCreatorScreen
  services/    creatorService (Supabase + demo), store/ (zustand + AsyncStorage: draft, favourites, camera angle)
  labels.ts    every data id → avatarCreator.* translation key (TR/EN)
```

Why shape morphs run on the CPU: ~230 shape targets on a 15k-vertex body would need a ~70 MB GPU morph texture. A slider change sums
the sparse int16 deltas of `shapes.bin` once into the geometry; facial expressions stay real GPU morph targets (they change every frame).

Bake (re-run when the catalogue changes; needs network for `npx ara3d`):

```bash
python3 tools/avatar-creator/prepare.py <work>          # params JSON per export
cd <work>/<sex>/params && npx --yes ara3d export --params base.json ... --no-animations --out ../out
python3 tools/avatar-creator/bake.py <work> male female  # → assets/avatar-creator
python3 tools/avatar-creator/derive_eyes.py             # hazel + amber iris pictures (after bake)
python3 tools/avatar-creator/thin_cards.py male beard_full 0.5    # card thinning (after bake)
python3 tools/avatar-creator/thin_cards.py male beard_goatee 0.6
python3 tools/avatar-creator/gen_assets_ts.py           # → runtime/generatedAssets.ts
```

## Not done / known gaps (honest list)

- **No phone run.** expo-gl texture upload of the separate PNG/JPEG files, GPU skinning with 69 bones, the new shader terms (freckles,
  iris, scalp/beard shade, alpha-to-coverage), memory and fps are unverified. Load in desktop Chromium: 0.3–2 s per sex. Triangles now
  45k–80k with a full beard (was up to 112k); still above the mobile budget in `docs/MOBILE-3D-PERFORMANCE.md` for several avatars;
  no LOD, Draco or Meshopt yet (Draco needs a decoder that is not available in Expo Go).
- **Size:** ~61 MB of creator assets in the app bundle (the beard thinning saved ~1.9 MB, the two new eye pictures add ~0.1 MB). Should
  move to Supabase Storage (or the web site) + on-demand download with a cache; not done. Expo Go download time over EAS Update unmeasured.
- Still missing from the base data (cannot be faked): sclera colour, left/right asymmetric face and brow sliders, waist-only width target,
  brow thickness/length/spacing sliders (12 brow styles instead), hairline height.
- Not implemented: scars, birthmarks, skin undertone, eye bags as texture; hair length/density/volume/parting/waviness sliders (each
  style is a fixed mesh); fade/undercut/pompadour/quiff/layered/bangs variants; short and long beard, box braids (removed: 5–12 MB each);
  sweatshirt, knitwear, suit jacket as separate top, bags.
- Fixed in the second round (renders above): blouse + jeans patches, tank + shorts ragged waist, buzz cut without scalp, hard hair
  edges (alpha-to-coverage, needs MSAA), creator top bar running off a 390 pt screen, side buttons running under the view chips on
  short screens (now wrap into a second column), a sex switch that left the new body bare (race in the viewport), hair tab framing.
- Remaining visual notes: tank top straps have a slightly uneven cut-out edge (texture); hairlines of the short styles are hard
  cut-outs; the overcoat over the camp shirt is blocked by the outfit rules but can still be forced by old saved looks.
- Realistic face: the shape change is small (a few mm; the base was already close), most of the look comes from the baked skin
  picture, which is only right for this one face: with another face preset or many face sliders the painted features drift. No normal
  map (Meshy's fine detail such as pores and folds is not transferred). The female head wore a cap, so her scalp keeps the old skin
  (soft blend at the hairline, visible only without hair). Skin tone of the realistic pictures is fixed (tints still multiply it).
  Size: +0.7 MB pictures, +0.2 MB `shapes.bin` per sex. Licence plan not yet confirmed (see Licences).
- Default face (2026-12-10): new avatars and Reset start with the realistic face (`faceRealistic: 1`, its skin picture, painted
  brows). The classic shapes, five classic skins and brow cards stay as options; picking a classic shape while the realistic picture
  is on goes back to the first classic skin and the classic brow cards (a classic skin the user chose is kept). Switching sex keeps
  the kind of face (realistic stays realistic, a classic skin maps to the same skin of the other sex). Saved avatars are not changed.
  Random still picks classic faces only. If the realistic picture fails to load on a device the default avatar would have no brow
  cards either (Doğrulanması gerekiyor on a phone). The default short male hair shows a ragged edge at the forehead in the web
  render with both the classic and the realistic face (pre-existing, not caused by the default change).
- Macro cross-effects (weight × muscle × age) are approximated linearly.
- The world/multiplayer still shows the old avatars; the creator look is not broadcast to other players yet.
- Favourites and the camera angle are device-only (no `avatar_favorites` table); `avatar_presets` / `avatar_assets` rows for the creator
  were not added: the catalogue is the bundled manifest.

## Adding a clip from a Mixamo-rig FBX (`tools/avatar-creator/fbx_to_clip.mjs`, 2026-12-14)

`node tools/avatar-creator/fbx_to_clip.mjs --fbx <file.fbx> --name "Clip name" [--hold 2] [--sexes male,female] [--check]` (needs `npm ci`; no
Python, no Blender). It retargets one animation, or a single-frame pose (written as a hold of `--hold` seconds), onto the creator skeleton of
both sexes and appends it to `assets/avatar-creator/<sex>/anims.glb` and to `manifest.json`'s clip list; a clip of the same name is replaced and
the other clips stay bit for bit as they were (checked). The stylized avatars play the same `anims.glb`, so one clip serves both rigs.

Bone names match (`mixamorig:LeftArm` = `LeftArm`) but the rest pose does not (Mixamo T pose, ours A pose; different bone axes), so local
rotations are not copied. The source is posed with three.js' `FBXLoader`, then each of our bones is aimed in world space at the direction its
source bone points (bone to main child); hips, spine, forearms and hands get a second vector to fix the roll; the hips translation is scaled by
the rest hip heights. Bones the source lacks (jaw, eyes, WeaponR) keep their rest rotation. `--check` only prints the aim error per bone.

First clip added this way: **"Left hand on hip"** (`CREATOR_CLIPS`, label key `avatarCreator.clip.handOnHip`), from the pose
`poses/postures/left-hand-on-hip.fbx` of SeedeXR/fbx-animations-curated. It is the emote **Hand on hip / El belde** of the 3D rooms
(`world/engine/interactions.ts`, id `handOnHip`, 6 s, ends when the player moves, like every emote). It is one still pose, so the avatar holds it
without any movement (the 0.3 s cross-fade of `play()` makes the change in and out).
Checked: `poseClip.test.ts` poses the skeleton from the baked file and checks hand at the waist, elbow out, right arm down, feet on the floor,
both sexes; rendered in headless Chromium (software WebGL, not a phone) with the classic and the stylized bodies next to the source skeleton
(`docs/avatar-creator/left-hand-on-hip.jpg`: left the stylized man, right the stylized woman; the thin line figure beside each is the source pose).
Known small flaw: on the stylized man the hand lands a little towards the front of the belly instead of exactly on the side of the hip (his waist is
narrower than the source rig's); the left foot is raised on its toes because the source pose is.

## Dances: the Animasyon tab (2026-12-14)

The stylized creator has a third tab, **Animasyon** (after Fizik and Kıyafet), with one category, **Dans**: twenty looping dances plus "Dans yok".
Picking one previews it on the avatar in the creator; it is saved as `stylized.dance` (an id of `engine/dances.ts`, about 20 bytes) in the same
`creator_config` JSON, so **no migration is needed** (the column check only asks for an object under 20000 bytes with `schemaVersion` and `sex`; a reader that
does not know `dance` ignores it). On the **profile page** (`Avatar3DView`, used by the own and the public avatar section) the avatar plays its dance
(`avatarClip(config)`: the dance, else the idle clip); the creator's other tabs keep the idle animation so face and clothes stay easy to edit.

- Clips: `assets/avatar-creator/<sex>/dances.glb` (2.3 MB each, 20 clips `dance.<id>`, 20 keys per second, still bones stored as two keys). A separate
  file so that `anims.glb` and every room avatar stay as they were: `stylizedRig` reads the dance file the first time a dance is played (the idle
  animation goes on until then). Made with `fbx_to_clip.mjs --target dances.glb --fps 20 --no-manifest` (`--in-place` keeps roaming dances in frame).
- The list and order: `DANCES` in `engine/dances.ts`; texts `avatarCreator.stylized.dance.<id>` (tr/en).
- Tests: `__tests__/dances.test.ts` (20 clips in both files with 69 rotations + hips, unit quaternions, sane lengths, look read/write/round-trip, older saves).
- Status: **UI_ONLY / rendered in a desktop browser** (headless Chromium, software WebGL, contact sheets of all 20 dances on both bodies, frames at 0/25/50/75 % of each
  loop): the poses read as the dance they are named after, feet stay on the floor, no clipping at the hips. The tab, the lazy file load and the profile playback have
  **not** run on a phone (Expo Go / expo-gl); fps with a moving avatar on a phone is unmeasured. The sources' licence is not confirmed (see Licences).

## Licences

Ara 3D Gen (MIT) as exporter; MakeHuman base meshes, targets, skins, eyes, brows, hair, clothes from MakeHuman (CC0) and CC0 community
packs as listed upstream; motion clips derived from the CMU Graphics Lab Motion Capture Database (free use, attribution requested).
The "Left hand on hip" pose and the 20 dances come from `SeedeXR/fbx-animations-curated` (repository licence MIT, (c) 2026 Seede XR Studios); that repository does not
say where its clips originate, and its rig and clip names are those of Adobe Mixamo, so **the origin and the terms of use of these clips are not
confirmed** (`assets/characters/THIRD_PARTY.md`). Hazel and amber eyes and the thinned beards are derived from those CC0 files (same licence). The realistic face (morph and skin
pictures) comes from Meshy AI output: CC BY 4.0 with credit to Meshy on the free plan, owned by the customer on a paid plan
(owner's statement 2026-12-10: a paid plan was used; portraits are AI-generated and show no real person). Recorded in
`assets/characters/THIRD_PARTY.md`.
