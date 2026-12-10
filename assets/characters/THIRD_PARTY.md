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
- The 13 clips in `anims.glb` come from the same **CMU Graphics Lab Motion Capture Database** retargeting (same acknowledgement and resale
  restriction as above).
- Derived in this repository from those CC0 files (so also CC0): `textures/eyes_hazel.png` and `textures/eyes_amber.png` (recoloured
  MakeHuman iris pictures, `tools/avatar-creator/derive_eyes.py`), and `male/items/beard_full.glb` / `beard_goatee.glb` thinned to 50 % /
  60 % of their hair cards (`tools/avatar-creator/thin_cards.py`). Freckles, moles and the scalp/beard shade are drawn by shader code, no
  picture.
- **Realistic face (2026-12-10):** the `faceRealistic` morph target in `shapes.bin` and `textures/skin_realistic_male.jpg` /
  `skin_realistic_female.jpg` are fitted and baked (`tools/avatar-creator/fit_face.py`) from two heads the owner generated with
  **Meshy AI** (meshy.ai, image-to-3D) from AI-generated portraits. Meshy terms (version "Last Updated: December 4, 2026", section 3.2):
  on the free plan Meshy owns the output and licenses it under **CC BY 4.0** (credit to Meshy required: "3D face shapes generated with
  Meshy AI, meshy.ai"); on a paid plan the customer owns it. **Doğrulanması gerekiyor:** which plan was used, and the terms of the tool
  that made the portraits. The portraits are taken to show no real person (owner to confirm). The skin pictures keep the MakeHuman
  body (CC0) outside the head.
- Provenance read from the upstream repository and package, not independently verified. Docs: `docs/AVATAR-CREATOR.md`.
