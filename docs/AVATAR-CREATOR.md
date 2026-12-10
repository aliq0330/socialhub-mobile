# 3D Avatar Creator

Status (2026-12-10): `UI_ONLY` for the 3D model, `BACKEND_CONNECTED` for saving once migration `20260701000000` is deployed.
**Never run on a phone.** Rendering was verified in headless desktop Chromium (software WebGL) with the same rig code; the iOS bundle
builds (`expo export --platform ios`). Everything about expo-gl on a device (texture upload, skinning, memory, fps, download time) is
**unverified**.

Route: `/avatar/creator` (entry: Avatar → Edit avatar → "3D avatar creator"). Code: `src/features/avatar/creator3d/`.

![bodies](avatar-creator/qa-bodies.jpg)
![faces](avatar-creator/qa-faces.jpg)

*Headless Chromium renders of the real baked files: default man 176 cm; muscular 200 cm; heavy 160 cm in a suit with full beard; default
woman 164 cm; curvy 172 cm in a dress; slim 152 cm; face default / face with 9 sliders, different left/right eye colours and a smile /
square face preset with lips, cheekbones, blonde hair, "surprised".*

## What is real (and how it is proven)

| Requirement | How it is done | Proof |
| --- | --- | --- |
| Separate male and female semi-realistic base models | Two MakeHuman bases (Ara 3D Gen exporter), medium detail: body ~15k vertices with hands, fingers, feet, ears, eyes, teeth, tongue, lashes, brows; 69-joint game rig + jaw/eye bones; A-pose | `creator3d.test.ts`: "the two bodies are separate anatomies, not a scaled copy" |
| Every slider changes geometry | 110+ sliders, each id IS a baked morph target (the exact vertex difference between two exports of the same character). No slider without a target. | tests "every slider and face shape has a real morph target that moves vertices", "applies real deltas: the nose changes and the feet do not" |
| Height 145–215 cm | The height macro is solved so the measured head-to-sole height equals the requested cm, after all other sliders | test "the height is solved …" (within 0.6 cm); renders measure 200/160/152 cm |
| Longer limbs bend at the right place | Bone rest positions move with every morph (joint deltas baked per target), inverse bind matrices recomputed; walking clip scaled at the hips | tests "bone offsets follow the weights", "the height macro really changes the measured height and moves the bones" |
| Face shapes oval/round/square/rectangle/triangle/heart/diamond + long/wide | 7 real MakeHuman head targets + 2 presets of width/length | test "presets set real morphs" |
| Body types slim/average/curvy/heavy/athletic/muscular | Presets of real sliders | same test |
| Expressions normal/happy/smile/laugh/sad/surprised/angry/wink/talk | 20 ARKit-named GPU morph targets on face, brows, lashes, mouth; blinking; talk animation | test "expressions only use real blend shapes"; face renders |
| Eye colour, separate per eye | 11 baked iris textures; the eyeball mesh is split into left/right material groups at load | face render (blue/green) |
| Skin | 5 skin textures (young light/dark/East Asian, middle-aged, older) × tint (9 swatches or any HEX) × shine | renders |
| Hair | 17 real 3D hair meshes, any colour (neutral textures × tint) | renders |
| Beard/moustache | 4 real meshes (male), any colour | render |
| Modular clothing | 44 separate GLB items (tops, jackets, bottoms, dress, shoes, hats, glasses, watches, necklaces, rings, earrings) skinned to the same skeleton; every item vertex bound to 4 body vertices so clothes follow every body morph | test "clothes follow the body (deformation transfer)"; renders at 152–200 cm |
| No clipping | (1) body vertices under a garment are hidden (MakeHuman rule); (2) a garment's triangles over body covered by a higher-layer garment are hidden (`coverMaskFor`); (3) depth priority per layer; (4) clash rules (oversized tee + blazer etc.) | tests "a jacket hides the parts of the shirt under it …", "outfit rules …"; every top × every jacket rendered for both sexes |
| Animations | 13 CMU mocap clips (idle, walk, run, wave, cheer, clap, laugh, talk, dance, bow, thumbs up, look around, sit) | render |
| Undo/redo, random, reset, compare, favourites (5), views, saved camera angle, auto face zoom | `engine/history.ts`, `engine/camera.ts`, screen | tests "undo and redo", "random looks are reproducible and valid", local store tests |
| Settings as JSON (not geometry) | `AvatarCreatorConfig` v1, sparse, < 16 KB, tolerant reader | tests "normalize is tolerant and clamps", "round-trips through its stored JSON and stays small" |
| Supabase | `avatars.creator_config jsonb` (additive) + column grants; RLS of `avatars` unchanged | `supabase/verification/local_avatar_creator.py` 26/26 on local Postgres 16 |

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
python3 tools/avatar-creator/gen_assets_ts.py           # → runtime/generatedAssets.ts
```

## Not done / known gaps (honest list)

- **No phone run.** expo-gl texture upload of the separate PNG/JPEG files, GPU skinning with 69 bones, memory and fps are unverified.
  Load in desktop Chromium: 0.3–2 s per sex. Triangles: 45k–112k depending on items (full beard alone ~48k): above the mobile budget in
  `docs/MOBILE-3D-PERFORMANCE.md`; no LOD, Draco or Meshopt yet (Draco needs a decoder that is not available in Expo Go).
- **Size:** ~62 MB of creator assets in the app bundle (exported iOS assets total ~75 MB). Should move to Supabase Storage + on-demand
  download with a cache; not possible from this session (no Storage credentials). Expo Go download time over EAS Update unmeasured.
- Missing from the base data (cannot be faked): hazel and amber iris textures, iris/pupil size, sclera colour, left/right asymmetric face
  and brow sliders, waist-only width target, brow thickness/length/spacing sliders (12 brow styles instead), hairline height.
- Not implemented: freckles, moles, scars, birthmarks, skin undertone, eye bags as texture, stubble texture; hair length/density/volume/
  parting/waviness sliders (each style is a fixed mesh); fade/undercut/pompadour/quiff/layered/bangs variants; short and long beard,
  box braids (removed: 5–12 MB each); sweatshirt, knitwear, suit jacket as separate top, bags.
- Known visual issues: blouse + jeans leaves small light patches under the waistband (geometry overlap the rules cannot fully remove);
  tank top + low shorts has a slightly ragged hem; buzz cut is sparse strands without a scalp shade; hair cards are cut-out (alpha test),
  edges are hard.
- Macro cross-effects (weight × muscle × age) are approximated linearly.
- The world/multiplayer still shows the old avatars; the creator look is not broadcast to other players yet.
- Favourites and the camera angle are device-only (no `avatar_favorites` table); `avatar_presets` / `avatar_assets` rows for the creator
  were not added: the catalogue is the bundled manifest.

## Licences

Ara 3D Gen (MIT) as exporter; MakeHuman base meshes, targets, skins, eyes, brows, hair, clothes from MakeHuman (CC0) and CC0 community
packs as listed upstream; motion clips derived from the CMU Graphics Lab Motion Capture Database (free use, attribution requested).
Recorded in `assets/characters/THIRD_PARTY.md`.
