# Avatar asset pipeline

> **2026-12-16: superseded.** The app now has only two avatars (the Meshy man and woman in `assets/avatars/`), built by `tools/avatars/build_avatars.py`; see `docs/AVATAR-CREATOR.md` and `RULES.md` section M. Everything below, and the 2026-12-10 note after it, describes pipelines that no longer exist and is kept as history.

> **2026-12-10:** the 3D avatar creator has its own pipeline (MakeHuman/Ara bake, morph targets, modular wardrobe):
> see `docs/AVATAR-CREATOR.md` and `tools/avatar-creator/`. The table below describes the older 2D/recipe path and is kept as history; that code (bundled `asset-manifest.json`, recipe, SVG renderer) was deleted on 2026-12-10.

## Honest status

| Piece | Status |
| --- | --- |
| 2D SVG renderer (`rendering/Svg2DRenderer.tsx`, `svgArt.tsx`) | Works. Drawn from the config, no image files |
| Renderer adapter (`AvatarRendererAdapter`, `registry.ts`) | Works; the app only talks to this interface |
| Asset manifest + validation (`assets/asset-manifest.json`, `domain/assetManifest.ts`) | Works, unit-tested |
| Scene recipe (`domain/sceneRecipe.ts`): config → list of GLB parts + material tints | Works, unit-tested; `ready` only when every needed file exists |
| Animation ids + controller (`domain/animation.ts`) | Works; a renderer declares which ids it can really play |
| **Three.js renderer** | **Not implemented.** Placeholder reports `available: false` with a reason |
| **GLB models** | **None bundled.** No Quaternius files were downloaded |
| `three`, `@react-three/fiber`, `expo-gl` | **Not installed** |

## Three.js feasibility in Expo / React Native (checked, not assumed)

- `expo-gl` (~58.0.4) **is** part of Expo Go for SDK 58, so a GL surface is available without a development build.
- `@react-three/fiber` 9.x lists peers `react >= 19 < 19.4`, `three >= 0.156`, `expo-gl`, `expo-asset`, `expo-file-system`; this project is on React 19.3, so it fits on paper.
- `expo-three` 8 pins `three ^0.166`, which conflicts with current `three`; it would not be used.
- What is **unverified**: loading a skinned GLB with PBR materials and animations through `expo-gl` on a real iPhone in Expo Go, at acceptable frame rate and memory.
  That requires a device test, and installing the stack "on assumption" would risk breaking the working app. So the 3D adapter stays unavailable until someone runs that spike.

To make it real: (1) install the three stack with `npx expo install`, (2) put a verified GLB in the manifest, (3) implement `threeRenderer.Component`
and flip `probe()`. Screens and stored data do not change.

## Manifest

`assets/asset-manifest.json` lists **packs**. A pack has an id, version, `status` (`planned | active | retired`), a `renderer` (`svg2d | three`), a licence record and files:

```json
{ "id": "pack/quaternius-universal-base", "status": "planned", "renderer": "three",
  "license": { "id": "CC0-1.0", "url": "https://quaternius.com", "verified": false, "note": "..." }, "files": [] }
```

A file entry has: `id` (a body model id, an outfit item id or an animation id), `kind` (`body | outfit | hair | animation | texture`),
`format` (`glb | png | jpg | webp | ktx2 | json`), `path` inside the pack's bucket or folder, and optional `bytes` and `sha256`.
Rules enforced by `validateAssetManifest` (unit-tested, and checked at startup in development):

1. Supported `schemaVersion`, valid and unique pack ids.
2. Every pack records a licence.
3. **A pack may not be `active`, or ship files, unless its licence is `verified: true`.** No unlicensed model can be switched on.
4. File paths must be relative and must not contain `..`.
5. GLB files require the `three` renderer.

By convention (not machine-enforced): no binary or `data:` content in TypeScript or JSON. Models live as files or in the `avatar-assets` bucket.

The same registry is mirrored in the `avatar_assets` table (readable by users, **not writable by any client**), so a release can check licences server-side.

## Hybrid body and clothes

Body and clothing are separate parts that share one skeleton: `bodyModelId` picks the base mesh, each worn item resolves to a part GLB (or a tint of a shared mesh) via
the scene recipe; hair and accessories are meant to attach to named bones (design intent; nothing 3D exists yet). Skin and cloth colours are material tints, so one GLB serves every colour.

## Adding Quaternius Universal Base (future steps)

1. Download the pack yourself from the author. **Read the licence of the exact pack and edition you downloaded** (free and paid editions differ) and record it in the manifest. Set `verified: true` only after that.
2. Put GLBs under the `avatar-assets` bucket (upload with the Supabase dashboard; clients cannot write there) or bundle them as asset files. Record `sha256` and `bytes`.
3. Add the pack's `files` and flip `status` to `active`. Validation will refuse it until the licence is verified.
4. Map catalogue item ids to parts in the manifest. The scene recipe reports `missing` parts, so partial coverage is visible instead of silently wrong.
5. Run the device spike above, then implement `threeRenderer`.

## Animations

Ids: `idle walk run wave dance sit stand clap laugh cry celebrate` (stored in configs, stable). `AnimationController` plays a one-shot then returns to the base animation.
The 2D renderer supports **only `idle`**, and the preview screen says so. Clip names in the Universal Base set are recorded as hints (`clipHint`) and are unverified.
