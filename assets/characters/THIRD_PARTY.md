# Third-party material in this folder

These files are derived from material supplied by the project owner in an earlier prototype ("Avatar Studio"). The licence
statements below are copied from that prototype's own notices. **Provenance was not independently verified**: before a public
release, check the upstream repositories and keep the notices.

- **Characters (`sophia.glb`, `daniel.glb`, `<id>/*.jpg|png`)**: Microsoft Rocketbox Avatar Library, (c) 2020 Microsoft, MIT License
  (https://github.com/microsoft/Microsoft-Rocketbox). Modified: meshes simplified (about 50% of triangles), textures downscaled and
  split out of the GLB, bones renamed to `mixamorig*` in the prototype, outfit parts separated into meshes.
- **Animation clips (`anims.glb`)**: Quaternius Universal Animation Library (CC0), retargeted to the Rocketbox skeleton in the prototype.
- **Prototype code**: Avatar Studio (MIT). Only its asset pipeline ideas are used; no code is copied into the app.

The MIT licence requires the copyright notice and licence text to be included with copies of the software. The full MIT text is in the
upstream repository above and must be added to the in-app licences screen before release.

## `ara/` (the "Realistic man / woman" characters)
- Generated with **Ara 3D Gen** (https://github.com/olatunde85/3d-gen, code MIT, (c) 2026 Joshua Olatunde and Ara 3D Gen contributors) from the presets
  "Athletic man" and "Athletic woman", detail level low. Command: `npx ara3d export --preset "Athletic man" --preset "Athletic woman" --detail low
  --animations idle,walk,run,wave,cheer,dance_groove,sit_idle,talk`; then `python3 tools/characters/prepare_ara_glb.py <output folder>`
  (textures split out of the GLB and downscaled; hair texture turned into a grey-scale mask for colouring).
- Body, morph targets, skins, eyes, brows, hair and clothes: **MakeHuman** data, CC0 1.0 (Data Collection AB, Joel Palmius, Jonas Hauquier; some
  clothes and hair from CC0 community packs, see the upstream `ASSETS_LICENSE.txt`). Ara states that characters it exports may be used in
  commercial and non-commercial projects without attribution.
- Walk, run, sit and some other clips are retargeted from the **CMU Graphics Lab Motion Capture Database** (http://mocap.cs.cmu.edu): free to use,
  including in commercial products, but may not be resold directly, even in converted form. Acknowledgement requested by CMU: "The data used in this
  project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." This acknowledgement and the MIT
  licence text belong on the in-app licences screen before release (not built yet). Provenance was read from the upstream repository, not independently verified.

## `assets/avatar-creator/` (the 3D avatar creator: base models, morph targets, wardrobe, clips)
- Exported with **Ara 3D Gen** (`npx ara3d export`, code MIT, same project as above) from parameter files written by
  `tools/avatar-creator/prepare.py` (one export per morph target side and per wardrobe item, medium detail, game rig), then baked by
  `tools/avatar-creator/bake.py` into `base.glb`, `shapes.bin` (vertex differences), `items/*.glb`, `anims.glb` and textures.
- Meshes, morph targets (MakeHuman modifiers), skins, eyes, brows, hair, beards and clothes: **MakeHuman** data, CC0 1.0, and CC0 community packs
  as listed in the upstream `ASSETS_LICENSE.txt` (same terms as the `ara/` entry above).
- **"Left hand on hip" clip in `anims.glb` (added 2026-12-14):** the single pose `poses/postures/left-hand-on-hip.fbx` (sha256 `e338a160…`) of
  https://github.com/SeedeXR/fbx-animations-curated at commit `71da8bb34f6ec2d07d8231f18019a7d28f1751ca`, repository licence **MIT**, (c) 2026 Seede XR
  Studios. Retargeted to the creator skeleton with `tools/avatar-creator/fbx_to_clip.mjs`; only the rotations of the pose are kept (no mesh, no
  file copy). **Provenance not confirmed:** the repository names no source for its clips, but its rig (`mixamorig:` bones) and clip names look like
  Adobe Mixamo content, whose own terms may then apply on top of or instead of the MIT notice. Treated as a **trial clip**: the owner decides
  (ask the repository owner, or read Mixamo's terms) before a public release; if the answer is no, remove the clip (`CREATOR_CLIPS`, the emote
  in `interactions.ts`, the entry in both `anims.glb` files and `manifest.json`) and keep the tool.
- **20 dances in `dances.glb` (added 2026-12-14, own file per body, loaded only when a dance is played):** from
  https://github.com/SeedeXR/fbx-animations-curated at commit `71da8bb34f6ec2d07d8231f18019a7d28f1751ca` (repository licence **MIT**, (c) 2026 Seede XR
  Studios), `animations/dance/…`: dancing-the-macarena, doing-the-ymca-dance, doing-the-chicken-dance, the-popular-k-pop-dance, doing-the-twist-dance,
  silly-dancing-the-cabbage-patch, female-hip-hop-arm-wave / raise-the-roof / rib-pops / running-man / body-wave / kick-step / slide-step,
  female-salsa-dancing, salsa-dancing-twirl-and-clap, female-rumba-dancing-loop, swing-dance-charleston-crazy-legs, swing-dance-shim-sham-variation-2,
  female-jazz-dancing-rockette-kick, female-african-noodle-dance. Retargeted with `tools/avatar-creator/fbx_to_clip.mjs --target dances.glb --fps 20
  --no-manifest` (eight of them `--in-place`: kpop, kickStep, slideStep, salsaTwirl, charleston, shimSham). Only rotations and the hips translation are kept
  (no mesh, no file copy). **Same open question as the "Left hand on hip" clip: provenance unconfirmed (the rig and names look like Adobe Mixamo content).**
  Treated as **trial clips**; the owner decides before a public release. If the answer is no: delete both `dances.glb`, `src/.../engine/dances.ts`, the tab
  and the `dance` look field (a stored `dance` is ignored by older and newer readers alike).
- The other 13 clips in `anims.glb` come from the same **CMU Graphics Lab Motion Capture Database** retargeting (same acknowledgement and resale
  restriction as above).
- Derived in this repository from those CC0 files (so also CC0): `textures/eyes_hazel.png` and `textures/eyes_amber.png` (recoloured
  MakeHuman iris pictures, `tools/avatar-creator/derive_eyes.py`), and `male/items/beard_full.glb` / `beard_goatee.glb` thinned to 50 % /
  60 % of their hair cards (`tools/avatar-creator/thin_cards.py`). Freckles, moles and the scalp/beard shade are drawn by shader code, no
  picture.
- **Realistic face (2026-12-10):** the `faceRealistic` morph target in `shapes.bin` and `textures/skin_realistic_male.jpg` /
  `skin_realistic_female.jpg` are fitted and baked (`tools/avatar-creator/fit_face.py`) from two heads the owner generated with
  **Meshy AI** (meshy.ai, image-to-3D) from AI-generated portraits. Meshy terms (version "Last Updated: December 4, 2026", section 3.2):
  on the free plan Meshy owns the output and licenses it under **CC BY 4.0** (credit to Meshy required: "3D face shapes generated with
  Meshy AI, meshy.ai"); on a paid plan the customer owns it. **Owner's statement (2026-12-10): a Meshy paid plan was used** (so the customer owns the
  output and no credit is required; the plan tier and the date of the subscription are not recorded here). **The portraits were
  generated by AI and do not show a real person** (owner's statement; the tool that made them is not named, and its terms are
  **Doğrulanması gerekiyor**). The skin pictures keep the MakeHuman
  body (CC0) outside the head.
- Provenance read from the upstream repository and package, not independently verified. Docs: `docs/AVATAR-CREATOR.md`.

## `assets/avatar-stylized/` (the app's stylized man and woman, 2026-12-14)
- **Bodies (since 2026-12-14, second pair):** the owner's two **Meshy AI** models, image-to-3D, file names
  "Bald_Avatar_T-Pose_Meshy_AI_2026-12-14_257864.glb" (male) and "Open_Arms_Avatar_Meshy_AI_2026-12-14_6cfe05.glb" (female), given
  by the owner in the session of 2026-12-14 with "Oluşturma ekrandakilerin yerini bu ikisi alsın". Plan for these two files:
  **Doğrulanması gerekiyor** (the owner's paid-plan statement below was made for the first pair). On a paid plan the customer owns the
  output (Meshy terms, section 3.2); on the free plan Meshy licenses it under CC BY 4.0, and the credit "3D models generated with Meshy
  AI, meshy.ai" must then be shown. The full-resolution source GLBs are **not** in this public repository; only the result of
  `tools/avatar-stylized/build_body.py` is committed (simplified to ~24k triangles, new UV atlas and re-baked colour, painted brows
  replaced, face morphs and tint masks added). Whether the source images given to Meshy show a real person: **Doğrulanması
  gerekiyor** (not stated by the owner; the faces are cartoon-styled).
- **Bodies (first pair, superseded on 2026-12-14, no longer in the app):** male "Ember_Guardian", female "Bald_Fitness", Meshy AI.
  **Owner's statement: a Meshy paid plan was used**, so the customer owns the output (Meshy terms, section 3.2; plan tier and date not
  recorded here). Their built files were replaced in `assets/avatar-stylized/`; they remain only in the git history.
- **Skeleton and clips:** the MakeHuman game rig and the clips of `assets/avatar-creator/<sex>/anims.glb` (13 CMU + the trial pose "Left hand on hip", entry above) (see the
  `assets/avatar-creator/` section above), fitted to the Meshy bodies by `tools/avatar-stylized/rig.py`.
- **Clothes, hair, shoes, jewellery, accessories** (`<sex>/items/*`): generated by the project's own code (`tools/avatar-stylized/items/`);
  no third-party meshes or pictures.
- Pipeline and run order: `tools/avatar-stylized/README.md`.
