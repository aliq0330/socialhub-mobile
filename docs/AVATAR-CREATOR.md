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
their animation clips (CMU, Quaternius, the older SeedeXR set, the 20 dances) and tools (`tools/avatar-creator`, `tools/avatar-stylized`,
`tools/characters`). They stay in the git history (the last commit that has them is `901af18`).

## The renewal of 2026-12-28 ("bu kısım bu uygulamanın kalbi")
What it replaced is described further down; where the two differ, this holds.
- **Body and stance:** the man's neck runs into his shoulders, he stands upright with his shoulders back (`runtime/posture.ts`, only clips in which the arms hang).
- **Heads:** eyes, brows and lips drawn by numbers, the skin without marks (`tools/avatars/heads/README.md`); ten **skin tones** (`engine/skin.ts`, a factor on the paint).
- **Expressions** (`engine/expression.ts`): every movement has a face (smile, laugh, tears, yawn), the mouth opens, a talking avatar moves its lips; a face glides from one to the next.
- **Hands** (2026-12-29, the owner: "ellerinin oranı vücuda göre çok büyük ve kaba"): new hands with palm, joints and nails, a hand is about three quarters of the forearm long, on both bodies
  with the same finger joints (`tools/avatars/body/hands.py`). Every clip was led back to what a finger can do (`fingers.py`), and the arms hang outside the hip (`arms.py`; the woman's own
  turn of the upper arms is the clip `<name>.a`).
- **Chin** (2026-12-29, the owner: "erkek karakterde neden bu kadar gıdık var"): the join of neck and shoulders had pulled the chin points onto the throat; every head has its own chin back
  (`tools/avatars/body/shoulders.py --chin`), and the join now touches the neck only (tested on all ten heads).
- **Belly** (2026-12-29): in running a loose top no longer caves in at the hip; the cloth there follows the trunk, not the thigh (`tools/avatars/polish/belly.py`).
- **Hair:** 31 new styles of strand cards, 15 **hair colours** with their own brows, long hair swings (`tools/avatars/hair/README.md`). The ids of the old hair stayed.
- **Clothes:** 76 modern garments in 27 forms (`tools/avatars/modern/README.md`), the t-shirts are our own pattern. Stains and hard folds are gone. The wedding and evening dresses (tiered,
  satin, halter) and the suits (shirt, tie, waistcoat, jacket) are among them; ids and prices of the boutique stayed.
- **What lies under a top** (`runtime/tuck.ts`) is drawn in below its hem, moves with it, and is not drawn where nobody sees it: no trousers through a jacket, in no movement looked at.
- **The dock has five parts:** Karakter (woman/man, skin, name), Yüz (face, eyes, brows, mouth, shape), **Saç** (Tümü, Kısa, Orta, Uzun, Toplu + colours), Kıyafet (Üst, Alt, Ayakkabı,
  Kostüm, Nikâh, Kanat, each with its own chips), Hareket. The shelves are data (`engine/wardrobe.ts`): a garment lies on exactly one, **helmets and hats lie under Kostüm → Başlıklar, never
  under hair** (tested). Colours of one garment are one card that opens into colour circles (`components/wearCards.tsx`).
- **The first avatar** also gets one of the friendly faces (`STARTER_FACES`). Existing avatars were not changed.
- **Files:** only a plain outfit per body is in the app, the rest comes from the internet once: `docs/ONLINE-FILES.md`.
- **Checked:** headless Chromium with the app's own renderer: every garment and hair near from several sides, in standing, walking, running, waving, sitting and dancing; the creator at 393x852 and
  375x667, Turkish and English, online and offline. **Not checked: a phone** (look, frame rate, download time, memory).
- **Known:** the skirts of a jacket bunch when sitting; loose jackets puff under raised arms; fingertips a little inside very loose trousers when sitting. The characters of single games
  (`assets/games/*`) and their clips were not changed.

## The screen (2026-12-22, the owner's canvas design 1:1)
`/avatar/creator` is one full-screen studio: the live 3D character stands in front of its own name in huge letters (Anton), over a soft studio light.
Drag to turn, pinch to zoom, or drag the turning ruler (`TurnDial`); the arrows button shows the whole avatar without panels. A floating bar holds four parts:
**Karakter** (woman/man cards with their pictures, the name), **Yüz** (the face models, then one setting at a time: rings + ruler, colours), **Kıyafet** (Üst / Alt / Ayakkabı /
Saç / Kanat, a rail of picture cards, "Yok" too) and **Hareket** (all clips as pose pictures). There is an undo button (30 steps; a drag is one step) and,
after saving, a "hazır" moment with "Profilimde gör". It closes only with its X; in the required first run it has no X until saved (or "Şimdilik geç" if 3D fails).
- A new person starts dressed (`FIRST_OUTFIT` in `engine/creatorPanels.ts`); changing the body gives back what that body wore in this visit.
- **Colours (2026-12-27, the owner's request):** the app's violet and lime instead of the canvas' warm brown and orange; `colors.creator` and the shared `GlassBackdrop`.
- Every measure is the canvas' (390x844); `layoutFor`/`mapY` (`engine/studioShot.ts`) stretch only the stage on other phones, the panels keep their size.
- Colours are the theme role `creator` (`src/core/theme/colors.ts`), the text is the phone's own typeface: this screen deliberately differs from "Canlı" (RULES.md C.10).
- **The first avatar** (2026-12-27): plain t-shirt, matching trousers, shoes, hair and eye colour drawn from the account's id (`engine/starterLook.ts`), so every account starts differently.
  The draft on the device belongs to one account (`lookFor`, `store/creatorLocal.ts`).
- **Pictures of the cards** (`assets/avatars/pictures/`, 375 webp, 4.4 MB, those of the garments in one pack, `components/ClothPicture.tsx`; the others listed in the generated `creator3d/pictures.ts`): tops and bottoms alone, hair and headwear on a face, shoes on feet, the wings, both
  busts, every face, every clip of both bodies. Made from the app's own models and lights by `node tools/avatars/pictures/make.mjs [name filter]` (about 40 s for all). **Run it after
  adding or changing a garment, wing, face or clip**; the test fails when one is missing or left over.
- **Checked:** the web build in desktop Chromium (software WebGL, demo mode) beside the canvas, board by board, dark and light; 375x667, 440x956; English; the required
  and the load-error states. **Not checked:** a phone (see-through GL view over the name, frame rate, keyboard, gestures).

## What a person chooses
The avatar document is `{ schemaVersion: 7, sex, animation?, top?, bottom?, shoes?, hair?, wings?, faceId?, face?, eyeColor?, browColor?, lipColor?, <what is worn on the face>, updatedAt }` in
`avatars.creator_config` (+ the character name); documents of the old creators read as their sex, so no database migration is needed
(`creator3d/engine/config.ts`, RULES.md M.4). The profile page plays the chosen animation (default `Idle`; two who stand together have their own poses, `docs/PROFILE-PAIRS.md`); the 3D rooms play
walk/run/sit/emote clips (`world/rendering/three/roomAvatars.ts`, `clipFor`).

## Heads, clothes and capes as drawn (2026-12-22)
The owner: faces "simple, pale", dirt at the ears, visible joins; clothes without hard lines; capes that move with the body.
- **Heads:** one of ten whole heads (`assets/avatars/heads/`, about 14,700 triangles) on a body that ends at the collar (`assets/avatars/bodies/`). Skull,
  ears, face and neck are one surface, so the old seams and the dark specks at the ears are gone. Built by `tools/avatars/heads/` (README there).
- **Skin and eyes:** `runtime/studioShade.ts` and `faceLook.ts`: warm light through the skin, a soft sheen, wet eyes; the avatar blinks (`engine/blink.ts`).
- **Lids (corrected the same day):** a blink is drawn by the head's shader, not by moving the mesh: the eyeball stays, a lid of plain skin comes down along
  the painted curves (`EyeLid` in `engine/faceLandmarks.ts`, `lidHeight`) and carries the lashes. Pulling the skin down smeared the painted crease and
  lashes over the eye in ragged stripes. The curves are marked by hand per eye (`tools/avatars/heads/lids.json`), because the lashes are as dark as the
  top of the iris and the guess from the colours ran through skin or iris. Ball and lid are lit as one smooth form fitted to the head, not by the triangles.
- **Sliders:** eyes, mouth and face shape move the geometry (`faceTargets`, `faceDeform`); brows and colours are paint. The ends of the shape sliders
  are milder than before (chin 9.5 mm instead of 15, face width 10 % instead of 14, jaw 17 % instead of 24): at the old ends the chin folded.
- **Clothes:** all garments went through `tools/avatars/polish/`: smooth hems, round bends, soft folds; metal, leather and cloth shine differently (`_SURFACE`).
- **Capes:** `engine/cape.ts` (pure, 63 points, 60 steps a second) hangs, swings, lags and flies with the body and its speed, never through the back or
  a kicking heel; `runtime/capeMotion.ts` gives it the body. Ten costumes have one. Hair and hoods over a cape are drawn in front of it.
- **Shoulders:** in the standing clip the man's shoulders were 1.5 cm in front of his neck (the right one 3.2 cm; woman 0.3 cm). `settle_shoulders.py` turned them back.
- **Sliders together:** three full sliders act at full strength; more of them share it (`faceRestraint`), so a face with all sixteen at an end stays a face.
- **Robes (monk, king, wizard):** one sheet of cloth from the belt to the hem with its own painted picture, instead of pleats that came through each other
  in a run. **Hooded jackets:** a new lining that follows the neck, no folds under the arms. **Brown boots:** closed under the rim.
- **Known:** a robe worn with low shoes instead of its boots shows an uneven end of the ankle for a moment in a full run (not in the costumes).
- **Not verified:** everything here on a phone (the attribute `_SURFACE`, the lids' shader, cape cost with several players, memory).

## Face models (added 2026-12-22)
Each body has five faces: the one it was made with ("Orijinal", no id) and four models: man `male_soft`, `male_sharp`, `male_stubble`, `male_slim`;
woman `female_mature`, `female_sweet`, `female_fierce`, `female_round`. They are the first tab of the Face part ("Yüz seçimi", a rail of picture cards)
and stored as `faceId`; changing the body gives back the face that body had in this visit. "Undo" takes a choice back; the reset button keeps the face.

- **What a model is:** a whole head, see above (until the same day: a patch over the front of the body's head).
- **If a model cannot load** the avatar keeps its original face. The model is part of the rig's key: choosing another one rebuilds the avatar.
- **Not done:** the small round pictures of people in lists still show the generic face of the body (as they do for hair and colours).
- **How to make one:** `tools/avatars/faces/README.md`. Task ids and licence: `assets/avatars/THIRD_PARTY.md`.

## Boutique (2026-12-27)
Fourteen garments cost coins (`engine/boutique.ts`), among them what one marries in (own rail "Nikâh", `?part=wedding`); trying on is free, saving asks. `docs/PLACES.md` §7.

## Animations (`assets/avatars/clips.glb`, 38 movements since 2026-12-27)
Idle, Relaxed, Hands_on_hips, Walk, Run, Sit, Sit_clap, Sit_laugh, Wave, Clap, Salute, Bow, Kiss, Laugh, Cry, Celebrate, Victory, Excited, Think, Yawn, Macarena, Twist, Ymca, Salsa, Rumba, Samba, Belly_dance, Hip_hop, Robot, Shuffle, K_pop, Chicken.
They come from the owner's motion repository and replaced the 13 Meshy clips (`docs/ANIMATIONS.md`: how they are made, how to add one, licence). Each
body has its own version of every clip where the two differ; `runtime/avatarRig.ts` scales the hips' height to the body.

In the rooms (`world/rendering/three/roomAvatars.ts`, `clipFor`): walking, running and sitting come from the movement; clapping and laughing also have a seated version;
every emote and dance of the wheel has its own clip. **Open:** the seated clips were not tuned against every seat of every venue (`HIP_ABOVE_SEAT` in `ThreeWorldView.tsx`).

## Clothes (`assets/avatars/clothes/`, added 2026-12-16; slots 2026-12-17)
**Slots (schema 5):** a garment is worn on one slot (top, bottom, shoes, hair) of one body; the avatar wears at most one per slot. The rig
binds every worn garment to the body's skeleton, leaves out the union of their body masks and reads each garment's look (repeating knit or
one painted picture). **New garments come from the garment studio** (`docs/GARMENT-STUDIO.md`): the owner fits a file on a private page and
sends it; `npm run studio:import` checks and registers it. The section below describes the first two garments, made with the older
`tools/avatars/fit_garment.py`.

One garment per body so far: `female_top_beige_knit` (the woman's long-sleeve crew-neck top, 10,000 triangles, 438 KB, plus a rib-knit texture:
`female_top_beige_knit_base.jpg` 58 KB and `_normal.jpg` 153 KB, both 512 px and repeating; one stitch tile is 4.8 cm) and
`male_sweater_taupe_knit` (the man's long-sleeve crew-neck sweater, added 2026-12-17: 11,202 triangles, 483 KB, the same knit in the
sweater's own colour, base 44 KB and normal 153 KB). A garment is a
skinned mesh with the **same 52 joints, in the same order, as the body it was made for**; `runtime/avatarRig.ts` takes its geometry, builds
a `SkinnedMesh` and binds it to the body's skeleton, so the same animation moves both. A garment that cannot be loaded leaves the avatar
without it. The rig's key includes the garment (`rigKeyOf`: `female:female_top_beige_knit`), so changing clothes rebuilds the rig in the
creator and in the rooms.

How a garment is made (`tools/avatars/fit_garment.py`, needs scipy and fast-simplification):
1. The owner makes a garment picture on the body's render (T-pose, front, plain background, hollow "ghost mannequin") and turns it into a
   3D model in Meshy. The Meshy file is not used as it is: it was 823,770 triangles / 29 MB, two layers thick (outer and inner surface), without a skeleton,
   about 1.5 times the body's size and with proportions of its own.
2. The tool warps the garment onto the body with landmarks (hem, waist, bust, arm line, neck, sleeve end), keeps the outer layer (each UV island is
   one layer, voted by its normals), welds the seams, reduces to `--tris`, pushes every vertex to 9 mm (up to 23 mm at the hem) above the body surface
   (nothing inside the body), smooths the surface and the outline, relaxes triangles that folded over (`untangle`; these drew a black
   sliver on the back), cuts the armholes and the cuffs exactly along planes (`clip_plane`: triangles crossing a plane are split, so the
   armhole seam at |x| = 0.24 m is a straight line and each sleeve ends square to the arm, about 2.5 cm inside the uneven end that the
   decimation left; the last 3 cm of each sleeve are then evened out) and copies skin weights from the nearest body vertices.
   It then gives the garment its own UVs, as a top is sewn from pieces: the body (a tube, with a seam on top of each shoulder between the
   front and back panels) and the two sleeves (tubes, seam under the arm). In each piece the rows follow a direction field (body: down the
   front and back and over the shoulder towards the front or back; sleeves: along the arm to the cuff) and the columns run across it; the
   UVs are the least-squares fit to that field (`_fit_field`), with a whole number of stitch columns round each tube (19 round the body, 6
   round a sleeve). The stitches stay straight and even over the shoulders and sleeve tops; a picture with a grid (scratch renders) showed
   no swirl left.
   It paints the rib-knit base colour (the picture's mean colour, ribs, purl rows, fibre noise) and its normal map procedurally, and
   records which body triangles the garment covers (`hidesBodyTriangles`: a count and a base64 bit mask in the mesh's extras; 3 cm away
   from the neck, hem and cuffs, never the arms, so looking into a sleeve does not show the sky). `runtime/bodyMask.ts` rebuilds the body's
   index without them, which stops skin poking through in poses; a mask that does not match the body is ignored.
   A top never hides anything of the head: hair can be taken off (`faceModels.test.ts` tries all ten heads with every top; only the ninja's hood may).
3. Checks before merging (RULES.md M.5): front/side/back renders on the body, close-ups of neck and hem, and a few clip poses (running, sitting,
   cheering); the test checks joints, weights, height range and size.
The landmarks are per garment and body (`PROFILES` in the tool, chosen with `--profile`): `female_top` (default) and `male_sweater`; another
garment type needs its own profile (and every garment is fitted to one body: the woman's does not fit the man).
The man's sweater (`--profile male_sweater`) came from a different kind of Meshy file: 10,000 triangles, 26 MB of pictures, a **closed
shell with thickness** (the outer and inner layers are one surface joined round every opening, so no UV island and no normal vote tells
them apart) and the woman's shape (a bust, a narrow waist). The profile therefore: keeps the outer layer with rays from the body (points
on the skin, 4 cm inside it on the torso and 2 cm on the arms, as the warped garment can lie inside the body; each ray keeps the first
triangle it leaves through), zips the slits a crack between two patches leaves running into the hem, cuts each triangle in four (the
outer layer alone is ~3,000 triangles), cuts the hem and the neckline straight on their best planes as well as the cuffs, and lets the
torso fall straight from the chest (`drape`: round the torso's centre line, angle by angle, the distance down the body is replaced by
its upper hull, at most 25 mm out, never in), so the waist of the woman's shape is gone. Hem at y = 0.97 m (just over the briefs),
cuffs at |x| = 0.72 m (the wrist; the hand starts at 0.74), gap to the skin 18.6 mm on average (95%: 37 mm, loose knit), nothing inside.
Known limits: the knit is procedural (the Meshy picture's own texture is not used); the seams (top of the shoulders, the armholes) show as
a change of stitch direction, as on a sewn top; the cuffs are plain cut edges (no rib band); the hem and neckline are thin edges (no collar thickness); the top ends at
the hips (hem parameter `--hem`); the man's sweater has 19 folded triangles left at the bottom of the buttocks and the hip sides (not seen in
the renders); the garment does not move on its own (no cloth simulation): it follows the skin.

## Wings (`assets/avatars/wings/`, added 2026-12-19)

One pair so far: `celestial` ("Göksel kanatlar" / "Celestial wings"), the owner's Meshy "Celestial Wings" model: 10,000 triangles, a 20-bone wing rig, 873 KB
mesh plus three pictures (base 283 KB and normal 372 KB at 1024 px, metallic/roughness 47 KB at 512 px), built by `tools/avatars/build_wings.py`
(the 16.7 MB source is not in the repository, RULES.md M.3). Unlike a garment, the wings are **not skinned to the body and belong to no
body**: both avatars can wear them, a change of body keeps them, and the config stores `wings: 'celestial'` (schema 6; an older document without
the key reads as no wings; the database check is unchanged).

How they sit (`runtime/wings.ts`, placement numbers in `engine/wings.ts` `WING_PLACEMENT`): the wings' bounding-box middle is the pivot; the pivot is
placed at the middle of the body's two collar bones (`LeftShoulder`/`RightShoulder`), 12 cm behind them (z -0.12 of the 1.9 m model), scaled 0.78,
turned half a circle so they face the back, and the mount is attached to the **`Spine2` bone** with its place kept, so every clip of the body carries
them. The numbers are the ones the owner fitted in the wing lab page the owner used (defaults of its sliders) and found exact on the body; the models are scaled by the
rig (`AVATAR_HEIGHT_CM`) and the wings inherit that scale, so the same numbers fit the man and the woman. Flutter (`wingPose`): the two wing arm bones
(`Wing_Bone_002`, `Wing_Bone_004`) turn around their own Y axis in opposite directions, 30° x 0.08 at rest, x 0.12 walking, x 0.20 running, and the
whole wing leans back 0.16 rad walking / 0.48 rad running; the clip decides (`wingMotionFor`: `Running`, `Walking` and `Walk_Backward_with_Grenade_inplace`, everything else
is rest). Wings that cannot be loaded or a body without those bones leave the avatar without wings, never without its body. The rig key
includes the wings (`rigKeyOf`: `male:male_sweater_taupe_knit|celestial`; it is the key of what was asked for, so a failed load cannot make the world rebuild forever).
Choice: Character screen > Clothes tab > "Wings" (None / Göksel kanatlar). Cost: about 10,000 triangles and 1.6 MB per wearer (the whole assets folder is now
7.1 MB; the test limit went from 6 to 7.5 MB for the wings, and to 8.5 MB on 2026-12-21 for the woman's puffer coat: 7.6 MB with it).

### 80 free clothes and hairs (2026-12-22)
**More colours (2026-12-27):** a garment with `dyeOf` is another one in a new colour: it shares mesh and normal map and has only its own flat `_base.jpg` (`tools/free-clothes/dye.py`; the plain tees in green, yellow, grey, burgundy).

Ten hairs, tops, bottoms and pairs of shoes for each body, adapted from the MakeHuman community's CC0 / CC BY packs by `tools/free-clothes/` (its
README says how; sources and licences: `assets/avatars/THIRD_PARTY.md`). 20.2 MB together (at most 436 KB each); `assets/avatars` is now 28.2 MB and
its limit went from 8.5 to **30 MB**: the first app update after this downloads about 20 MB more. A dressed avatar draws typically 29,000-34,000 triangles (worst
combination 44,600), a bare one 20,000. New in the runtime: a cut-out picture for hair cards (`ClothFiles.alpha`, `garmentLook.alphaTest`, no blending; **no garment uses it any more since 2027-01-02:** the Spartan helmet was not drawn on the owner's phone, and only the three garments with such a picture had never been seen on one. Holes are cut into the mesh by `tools/avatars/cut_holes.py`, tested in `avatars.test.ts`); shoes
under long trousers are drawn only below the hem (`garmentLook.hem`, `indexBelow`); pictures nobody wears are freed from the GPU (`runtime/textureUse.ts`; since 2027-01-02 the skin and the wings too: forgotten there, they kept every closed 3D view in memory).
The CC BY credit line stands under the clothes list. **Checked:** renders of every piece and of ten outfits per body (Idle, Running, Walking, Sit_and_Drink,
Cheer), and the app's own creator screen (web export, desktop Chromium, software WebGL) with new pieces together with the older sweaters and the coat. **Not checked:** a phone
(expo-gl: the quantized meshes and the cut-out pictures above all), frame rate of a room full of dressed players. Known limits: no cloth simulation (a skirt follows the
legs, so deep sitting stretches it), long hair does not swing, thin specks of skin can show at a short sleeve's armpit in a wide arm swing.

### Themed costumes (2026-12-22)
19 costumes, one tap each, in the first tab of the Clothes part ("Kostüm"), each on a card with its picture (`COSTUME_PICTURES`, `tools/avatars/pictures/make.mjs`). Man: knight, black knight, king, royal guard, viking, Spartan, wizard, monk,
shadow ninja. Woman: knight, black knight, queen, princess, viking, Spartan, witch, goddess, elven princess, shadow ninja. `engine/costumes.ts` holds
them as `{ id, sex, wear }`: garments of the registry, so nothing new is stored, sent or drawn; a player can change single pieces afterwards. `wearCostume` replaces the
four slots and keeps the face, the wings and the clip; `isWearing` marks the card.
- **43 new garments**, built by `tools/free-clothes/costumes.py`. Armour, robes, long dresses and the ninja suit are one piece: a `top` with `covers`
  (`bottom`, also `shoes` for armour, also `hair` for the ninja suit). `putOn` takes the covered garments off and takes the one-piece garment off when a covered slot is chosen;
  `normalizeCreatorConfig` and `wornClothes` drop covered slots of any stored look, so an odd stored look can never draw trousers through a robe.
- **Headwear is hair-slot** (one garment per slot): a helmet or hood carries its own mail or cloth.
- **Hair under crowns, circlets and hats** (2027-01-02, `tools/avatars/hair/headgear.py`): nine pieces (king, both Vikings, wizard, witch, queen, princess, goddess, elf) lie over one of the strand
  hairstyles, a second mesh (`under` in `CLOTH_FILES`, `Under:<id>` in the rig) that takes the hair colour and swings; `underHair` in `clothes.ts` is the colour its card shows. Before, they carried old painted
  hair, and the men's a beard made for another head, which hung beside the chin. The king, the Viking and the wizard get their beard from the costume now (`COSTUME_BEARDS` in `engine/costumes.ts`):
  put on with the costume by whoever has none, taken off with it, and free to change under Yüz.
- **Our own models** (no licence of others): capes, king's crown, knight's, horned and Spartan helmets, wizard's and witch's hats. The rest is CC0 / CC BY.
- **Size:** 13.5 MiB and 0.8 MiB of card pictures; `assets/avatars` is 44.3 MiB, limit 30 -> **46 MB** (52 MB since the new heads and smooth clothes, 49.6 MB used) (the first update after this downloads about 15 MB more). A costumed avatar has about
  28,000-48,000 triangles before the covered body is left out (princess the most).
- **Checked:** renders of every costume (idle, running; earlier versions also walking and sitting) and the app's own creator screen (web export, desktop Chromium), both bodies. **Not checked:** a phone,
  frame rate of a room full of costumes. Known limits: no cloth simulation, so a heel can come through a cape or a hem in a full run, and deep sitting stretches a robe.

### The woman's navy puffer coat (2026-12-21)
`female_top_navy_puffer_coat` ("Lacivert puf mont" / "Navy puffer coat"), the woman's second top: generated by Claude with Meshy at the owner's request (text to 3D,
garment only, sleeves out), fitted with the garment studio's engine run headless (7,000-triangle budget, looseness 0.35, ease 12 mm, hem ease 20 mm,
smoothing 14, length x1.08: 9,148 triangles after the thick edges, 0 points inside the skin, 4,298 body triangles hidden), imported with
`npm run studio:import`. The light zipper and lining patches of the baked colour picture were darkened to gunmetal (the fit smears them).
A coat is a top: it is worn instead of a sweater, not over one (there is no outer-wear slot). Its hem reaches the upper thigh, so the
test's lowest point for a top went from y 0.85 to 0.75. **Checked:** renders in the studio viewer (desktop Chromium, software WebGL) from the front,
side, back and close, and in the Walking, Running, Sit_and_Drink and Cheer clips; while walking and running the inside of the hem (dark) shows
for a moment. **Not checked:** the app's own creator screen, a phone.

**Checked (2026-12-19, desktop Chromium with software WebGL, the real `createRigFor` with the repository's own files):** both bodies, with and without a
garment, rest / walk / run / cheer clips from front, side and back; `node --test` loads the same Three.js code and checks the wings' middle against
the collar bones (x/y/z within 3 cm), the size, the fixed link to the back bone and the flutter. **Not checked:** a phone (expo-gl), the frame rate of a
room with several winged players (the 3D budget is `docs/MOBILE-3D-PERFORMANCE.md`), the wing arms' axis against other clips than the three above.

## Face (added 2026-12-16)
Body and height stay fixed; the face is adjustable on both avatars. The "Face" view chip (and opening the face section) turns the camera to
a close-up that follows the head bone. Sixteen sliders in four groups (`engine/face.ts`, `FACE_SLIDERS`), each -1..1, centre = as made:
- eyes: size (±22 %), spacing (±6 mm), height (±6 mm), tilt; eye colour: brown, hazel, amber, green, blue, grey, violet, black, or as made;
- brows: height (±7 mm), tilt, thickness (±45 %); brow colour: black, dark brown, brown, auburn, blonde, grey, or as made;
- mouth: width (±25 %), lip fullness (±50 %), height (±5 mm); lip colour: natural, rose, coral, red, berry, plum, nude, brown, or as
  made (the woman's lips are painted: they take the colour; the man's mouth is a line: the usual lip shape round it takes the colour);
- face shape: face width, jaw width, chin length, nose width, nose size, cheeks.
How it is drawn: see "Heads, clothes and capes as drawn" above.

## Worn on the face: beard, make-up, marks, glasses (2027-01-02)
The owner asked for all four, with variety and colours. Three new words under **Yüz**: **Sakal** (man) or **Makyaj** (woman), **Gözlük**, **İzler**; every style is a card with its own picture, its colours lie below (`components/ExtrasPanel.tsx`).

| What | Styles | Colours |
| --- | --- | --- |
| `beard` (man) | stubble, short, full, long, goatee, circle, chinstrap, sideburns | `beardColor`: the 15 hair colours; none = as the hair |
| `mustache` (man) | natural, pencil, thick, handlebar, horseshoe, walrus | the same |
| `liner` (woman) | thin, classic, wing, cat, smudged | `linerColor`: 6 |
| `eyeshadow` (woman) | soft, smoky, crease, halo, glitter | `eyeshadowColor`: 10 |
| `blush` (woman) | apples, lifted, sun, contour | `blushColor`: 5 |
| `freckles`, `mole`, `scar` (both) | 3, 5, 5 | the skin's own |
| `glasses` (both) | round, square, rectangle, browline, rimless, catEye, aviator, oversized | `frameColor`: 10, `lensColor`: 8 (clear to mirror) |

- **No model and no picture was taken from anywhere:** all of it is made by the code for the head it sits on, so it fits all ten faces and follows the sliders, a smile, speech and the jaw.
- **Beard** (`engine/beard.ts`, `runtime/beard.ts`): strips of hair grow out of the head's own triangles, at most 13,000 triangles; the skin under them is darkened by the head's shader, stubble is only that. A beard that has a moustache brings it along unless another one is chosen. In games a small figure draws every third strip (`fewerStrips` in `creator3d/figure/thin.ts`; `thinGeometry` would tear it).
- **Make-up and marks** (`engine/facePaint.ts`, the head's shader in `runtime/faceLook.ts`): drawn from the landmarks of the face, no texture.
- **Glasses** (`engine/glasses.ts`, `runtime/glasses.ts`): built for the face (distance of the eyes, bridge, temples, ears), hung on the head bone.
- **Under a helmet or a mask** (`COVERED` in `engine/extras.ts`): the ninja's hood hides both, the knight's, the Spartan's and the dark helmet hide the glasses. The choice stays stored and the panel says why it is not seen. A new garment that covers the face gets a row there.
- **A change of body** keeps glasses and marks; the beard or the make-up comes back with its own body. The reset button of the face takes all of it off.
- **Round portraits** show beard, moustache and glasses in their colours, not make-up and marks.
- **A new style:** its id in `engine/extras.ts`, its shape in the engine file, its name in all eleven languages, its view in `EXTRA_VIEW` of `tools/avatars/pictures/make.mjs`, then `make.mjs`, `portraits.mjs` and `node tools/packs.mjs`. Tests: `extras.test.ts`, `portrait.test.ts`.
- **Seen** in desktop Chromium (software WebGL). **Not seen on a phone:** the soft edge of the beard uses smoothing by samples (`alphaToCoverage`); without it the hairs have a hard edge.

## Files and how they are built
`python3 tools/avatars/build_avatars.py --male <source.glb> --female <source.glb> --out assets/avatars` (numpy + pillow). The source GLBs
are not in the repository. Output: `male.glb`/`female.glb` (one skinned mesh + skeleton, no pictures), `<sex>_base.jpg` (1024 px),
`<sex>_normal.jpg` (1024 px), `<sex>_mr.jpg` (512 px, metallic in blue, roughness in green), `clips.glb`, `info.json`; the folder is 3.4 MB
(was about 100 MB). React Native has no decoder for pictures inside a GLB, so the pictures are separate files loaded through `expo-asset`
(`runtime/files.ts`); `runtime/avatarRig.ts` builds a `MeshStandardMaterial` from them.
Heads, bodies as drawn, face pictures and landmarks: `tools/avatars/heads/README.md`. Garment: `tools/avatars/fit_garment.py` (above).

## Code map (`src/features/avatar/creator3d`)
`engine/` pure: `types.ts` (Sex, `AVATAR_CLIPS`, `CLOTH_IDS`, config), `clothes.ts` (garment registry), `face.ts` (face sliders, colours,
shader parameters, shape targets), `faceLandmarks.ts` (generated), `config.ts` (default/normalize/serialize, `AVATAR_HEIGHT_CM`), `animations.ts`,
`camera.ts`, `launchGuard.ts` (crash breadcrumb, unchanged); `runtime/` three.js: `avatarAssets.ts` (bundled files), `faceLook.ts` (face shader + morphs), `bodyMask.ts` (hidden body triangles), `avatarRig.ts` (the rig,
also `createRigFor`/`rigKeyOf`), `files.ts`, `stage.ts`; `components/` `CreatorViewport.tsx`, `CreatorStage.tsx` (the creator's own view), `creatorUi.tsx`, `TurnDial.tsx`, `CharacterPanel.tsx`, `FacePanel.tsx`, `ClothesPanel.tsx`, `MovePanel.tsx`, `Avatar3DView.tsx`;
`screens/AvatarCreatorScreen.tsx`; `services/` (account storage, unchanged apart from the document); `store/` device draft; `demo.ts` demo
players. Tests: `__tests__/avatars.test.ts` (config, texts, the files themselves: skins, joints, clips, size budget, no old models left),
`face.test.ts` (face document, texts, shader parameters, landmarks, shape targets), `creatorStorage.test.ts`, `launchGuard.test.ts`, `onboarding.test.ts`.

## Not verified
Phone (Expo Go iOS and Android: load time, memory with 2 textures + 52 joints x several players, fps), the live Supabase save of a
schema-4 document (with `top` and `face`), the face shader and run-time morph targets on expo-gl (only desktop WebGL was used; a failing
shader would show as a missing avatar), the knit texture on a phone (mipmaps of a repeating JPEG under expo-gl; it may shimmer), the garment on a phone (skinned meshes double the skinning cost of one avatar; not measured), licence of the Meshy output and clips (see `assets/avatars/THIRD_PARTY.md`), sitting height on every seat of every venue.

## Round portraits (2026-12-30)
Everybody without a photo is shown by their own avatar in lists, rooms and games. The phone does not draw 3D for it: `engine/portrait.ts` names the flat layers (face model in its skin tone, top, hair
tinted in the hair's two colours) and `src/shared/components/Portrait.tsx` lays them over each other. The layers (`assets/avatars/portraits/`, about 1.3 MB together, one online pack) are drawn from the same
models by `tools/avatars/pictures/portraits.mjs`. Since 2027-01-02 beards, moustaches and glasses are layers too, one per face, tinted. Not in them: the fine face settings (eye colour, brows, lips), make-up, marks and wings. `core/faces` asks for the avatars of the people on a page together.
After a new face, top, hairstyle or helmet: `node tools/avatars/pictures/portraits.mjs <id>`, then `node tools/packs.mjs`; `portrait.test.ts` fails when a layer is missing.

## Only head and hair: `createBust`
`createBust(config)` (module entry `avatar`) gives the head, hair and everything worn on the face of an avatar as one small figure, without body and skeleton work: `root`, the skin colour, `mood`
(happy, sad, angry ...), `glow`, `update`, `dispose`. Kafa Topu puts it on its football bodies (`docs/HEADBALL.md`).
