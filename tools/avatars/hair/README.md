# Hair (2026-12-28)

31 women's and men's hairstyles made of strand cards, fitted to our two heads, all sharing **one grey picture of strands**; the colour is the avatar's own choice
(`creator3d/engine/hairColor.ts`, root and tip), drawn by `runtime/hairShade.ts`; long hair swings (`runtime/hairMotion.ts`).

The packs are by VincentFreelance on Sketchfab, CC BY 4.0 (addresses and what became what: the hair table in `assets/avatars/THIRD_PARTY.md`). They are **not in the repository**;
download them with a Sketchfab account into a folder of their own and treat them as untrusted (`python3 -I`).

```bash
pip install numpy scipy trimesh pillow bpy
python3 -I tools/avatars/hair/extract.py w1 <mhair.glb>    '^(hair|Hair|ff7)' 1    <hairs>
python3 -I tools/avatars/hair/extract.py m1 <mhair1.blend> '*'                1    <hairs>
python3 -I tools/avatars/hair/extract.py m2 <mhair2.blend> '^hair'            1    <hairs>
python3 -I tools/avatars/hair/extract.py m8 <mhair8.blend> '*'                0.01 <hairs>
python3 tools/avatars/hair/build.py <hairs> assets/avatars/clothes [ids]     # styles.py says which hair becomes which id
python3 tools/avatars/hair/strands.py assets/avatars/clothes                 # the shared picture, only when it changes
node tools/packs.mjs && node tools/avatars/pictures/make.mjs _hair_
```

What `build.py` does: lays the pack's head on ours, bends the hair with it, keeps it off skull, ears and shoulders, thins it to a phone's size, and writes into the file what the
shader needs per corner: `_hair` = across the strand, root to tip, depth in the hair, how freely it swings (`w`). The skull is painted under the hair (`scalp` in `styles.py`), so no skin shines
through a parting. Ids of the earlier hair are kept: stored looks got the better hair without a change.

`headgear.py` lays the costumes' crowns, circlets and hats over these hairstyles: run it again after `tools/free-clothes/cmake.py` rebuilt one of them, or after the hairstyle under it changed.

**Look at each** from the front, both sides, behind and above, in Idle, Run and a dance, with the smallest and widest face (`faceWidth` -1 and 1), in black and in blonde.
