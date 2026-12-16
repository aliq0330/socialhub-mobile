# Avatar creator (the man and the woman)

**Status (2026-12-16): `UI_ONLY` for the 3D part, `BACKEND_CONNECTED` for saving (not run end to end on the live project in this change).
Never run on a phone.** Rendered in headless desktop Chromium (software WebGL, 390x844) through the web build, in demo mode: the creator
screen and a demo room (Cafe) with the avatars standing and seated. Expo Go / expo-gl on a phone is unverified (texture upload, skinning,
memory, fps, download time).

## What it is
The app has exactly two avatars, the owner's Meshy models (`assets/avatars/`, provenance and licence status in `assets/avatars/THIRD_PARTY.md`):

| | Man | Woman |
| --- | --- | --- |
| Meshy name | "Erkek karakter" (Crimson Sentinel) | "Female Character 20k Poly" |
| Mesh | 6,819 vertices, 10,000 triangles | 13,375 vertices, 20,000 triangles |
| Height in the app | 178 cm (exported 1.9 m, scaled) | 166 cm |
| Look | bald, peach skin, black briefs | bald, peach skin, black underwear set |
| Skeleton | Meshy rig, 52 joints, Mixamo names (`mixamorig:Hips` ...), 3 bones per finger, `ToeBase`, no face/eye/jaw bones | the same |

Nothing else is on the site: the old MakeHuman/Ara creator models (sliders, wardrobe, morph targets, expressions), the stylized Meshy
bodies with their hair/clothes/jewellery, the Rocketbox characters and the character lab screen (`/world/lab`) were deleted, with all
their animation clips (CMU, Quaternius, SeedeXR, the 20 dances) and tools (`tools/avatar-creator`, `tools/avatar-stylized`,
`tools/characters`). They stay in the git history (the last commit that has them is `901af18`).

## What a person chooses
`/avatar/creator` (full screen, closes only with its X): the live 3D character on top (drag to turn, pinch or +/- to zoom, front/left/back/right),
below it the man/woman cards and the animation list. The avatar document is `{ schemaVersion: 2, sex, animation?, updatedAt }` in
`avatars.creator_config` (+ the character name); documents of the old creators read as their sex, so no database migration is needed
(`creator3d/engine/config.ts`, RULES.md M.4). The profile page plays the chosen animation (default `Idle_11`); the 3D rooms play
walk/run/sit/emote clips (`world/rendering/three/roomAvatars.ts`, `clipFor`).

## Animations (`assets/avatars/clips.glb`, 13 clips + the woman's own walk and run)
Idle_11, Idle_12, Walking, Running, Big_Heart_Gesture, Cheer_with_Both_Hands_1, Scheming_Hand_Rub, Stand_Clap_and_Sit_Down,
Step_Right_for_Exercise, mage_soell_cast_4, Walk_Backward_with_Grenade_inplace, Sit_and_Drink, Fall1.
The woman's file only contained Walking and Running; both bodies have the same skeleton, so she plays the man's clips (the hips' height is
scaled by the ratio of the two rest heights, `runtime/avatarRig.ts`; only rotations and the hips' translation are in the clips, because
the bone lengths differ). Clips whose hips travel sideways are made in place at build time.

Room mapping (owner can change it): idle `Idle_11`, walk `Walking`, run `Running`, sit `Sit_and_Drink`, wave `Big_Heart_Gesture`, dance
`Step_Right_for_Exercise`, clap `Stand_Clap_and_Sit_Down`, laugh `Scheming_Hand_Rub`, celebrate `Cheer_with_Both_Hands_1`, hand on hip `Idle_12`
(cry and stand play idle). **Open:** `Sit_and_Drink` has the hips at 0.55 of the body height and was not tuned against the seat height
(`HIP_ABOVE_SEAT` in `ThreeWorldView.tsx`, tuned for the old model); the seated demo player in the Cafe looked right in a screenshot, nothing
more was measured. `Stand_Clap_and_Sit_Down` and `Fall1` end in a different pose than they start, so their loop jumps.

## Files and how they are built
`python3 tools/avatars/build_avatars.py --male <source.glb> --female <source.glb> --out assets/avatars` (numpy + pillow). The source GLBs
are not in the repository. Output: `male.glb`/`female.glb` (one skinned mesh + skeleton, no pictures), `<sex>_base.jpg` (1024 px),
`<sex>_normal.jpg` (1024 px), `<sex>_mr.jpg` (512 px, metallic in blue, roughness in green), `clips.glb`, `info.json`; the folder is 3.4 MB
(was about 100 MB). React Native has no decoder for pictures inside a GLB, so the pictures are separate files loaded through `expo-asset`
(`runtime/files.ts`); `runtime/avatarRig.ts` builds a `MeshStandardMaterial` from them.

## Code map (`src/features/avatar/creator3d`)
`engine/` pure: `types.ts` (Sex, `AVATAR_CLIPS`, config), `config.ts` (default/normalize/serialize, `AVATAR_HEIGHT_CM`), `animations.ts`,
`camera.ts`, `launchGuard.ts` (crash breadcrumb, unchanged); `runtime/` three.js: `avatarAssets.ts` (bundled files), `avatarRig.ts` (the rig,
also `createRigFor`/`rigKeyOf`), `files.ts`, `stage.ts`; `components/` `CreatorViewport.tsx`, `AvatarChoicePanel.tsx`, `Avatar3DView.tsx`;
`screens/AvatarCreatorScreen.tsx`; `services/` (account storage, unchanged apart from the document); `store/` device draft; `demo.ts` demo
players. Tests: `__tests__/avatars.test.ts` (config, texts, the files themselves: skins, joints, clips, size budget, no old models left),
`creatorStorage.test.ts`, `launchGuard.test.ts`, `onboarding.test.ts`.

## Not verified
Phone (Expo Go iOS and Android: load time, memory with 2 textures + 52 joints x several players, fps), the live Supabase save of a
schema-2 document, licence of the Meshy output and clips (see `assets/avatars/THIRD_PARTY.md`), sitting height on every seat of every venue.
