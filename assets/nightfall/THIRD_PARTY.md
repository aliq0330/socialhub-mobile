# NIGHTFALL: third-party assets and licences

Every file under `assets/nightfall/` comes from a source listed here. All sources are **CC0 1.0 (public domain dedication)**: no attribution
is required, it is given anyway. Nothing was taken from another game. The source files are not committed; only the built output is.
Rebuild: `tools/nightfall/build_models.mjs`, `tools/nightfall/build_textures.py`, `tools/nightfall/build_audio.py` (each file's header says how).
Checked on 2026-12-18 (each licence was read on the source page or in the pack's `License.txt`).

## 3D models (`models/`)
| Output | Source | Author | Where | Licence |
| --- | --- | --- | --- | --- |
| `soldier.glb` (both teams, recoloured at run time) | "Ultimate Modular Characters", character `Swat` (glTF, 62-joint skeleton, 15 of its 24 clips kept) | Quaternius | https://quaternius.com/packs/ultimatemodularcharacters.html (Google Drive folder linked there) | CC0 1.0 (pack `License.txt`) |
| `weapons/volk.glb` (AK-style) | "Ultimate Gun Pack", `AssaultRifle_2` | Quaternius | https://quaternius.com/packs/ultimategun.html | CC0 1.0 (pack `License.txt`) |
| `weapons/talon.glb` (M4-style) | same pack, `AssaultRifle2_2` | Quaternius | same | CC0 1.0 |
| `weapons/hornet.glb` (SMG) | same pack, `SubmachineGun_5` | Quaternius | same | CC0 1.0 |
| `weapons/longbow.glb` (bolt-action sniper) | same pack, `SniperRifle_3` | Quaternius | same | CC0 1.0 |
| `weapons/breacher.glb` (pump shotgun) | same pack, `Shotgun_1` | Quaternius | same | CC0 1.0 |
| `weapons/viper.glb` (Glock-style pistol) | same pack, `Pistol_5` | Quaternius | same | CC0 1.0 |
| `weapons/judge.glb` (heavy pistol) | same pack, `Pistol_4` | Quaternius | same | CC0 1.0 |
| `weapons/knife.glb` | same pack, `Accessories/Bayonet` | Quaternius | same | CC0 1.0 |
| `props/*.glb` (car and APC wrecks, barriers, sandbags, street light, water tower, pipes, dumpster, tyres, debris, barrel, cone, fence, boxes, crate, gas tank, pallets) | "Toon Shooter Game Kit", Environment glTF files (names in `props/props.json`, field `source`), recoloured to a night palette | Quaternius | https://quaternius.com/packs/toonshootergamekit.html | CC0 1.0 (pack page licence) |

Weapon names in the game (Volk, Talon, Hornet, Longbow, Breacher, Viper, Judge) are invented; no real manufacturer or game name is used.

## Textures (`textures/`), ambientCG, CC0 1.0 (https://docs.ambientcg.com/license/)
| Output id | ambientCG set |
| --- | --- |
| `asphalt` | Asphalt031 |
| `concrete` | Concrete031 |
| `panel` | CorrugatedSteel005 |
| `brick` | Bricks097 |
| `sheet` | CorrugatedSteel009 |
| `painted` | CorrugatedSteel007B |
| `plate` | MetalPlates006 |
| `rust` | Rust004 |
| `wood` | Planks021 |
| `tiles` | Facade001 |
Pages: `https://ambientcg.com/view?id=<set>`. Colour (`_c`) and OpenGL normal (`_n`) maps, 512 px and 256 px (`_lo`).

## Sounds (`audio/`), Freesound, every clip CC0 1.0
Downloaded as Freesound's high-quality previews, cut and levelled by `tools/nightfall/build_audio.py`; spatial sounds have `_l`/`_c`/`_r` stereo files.
| Output | Original | Page | Licence |
| --- | --- | --- | --- |
| `beep` | "Digital watch beep" by cb9382 | [freesound.org/s/875010](https://freesound.org/s/875010/) | CC0 1.0 |
| `body_fall` | "Body fall.wav" by DylanTheFish | [freesound.org/s/417994](https://freesound.org/s/417994/) | CC0 1.0 |
| `bolt` | "Mosin Nagant Bolt (fast).wav" by rammbostein | [freesound.org/s/267895](https://freesound.org/s/267895/) | CC0 1.0 |
| `bomb_armed` | "c4armed.ogg" by insanity54 | [freesound.org/s/349662](https://freesound.org/s/349662/) | CC0 1.0 |
| `city` | "Ambience city night DPA semibinaural" by Nimlos | [freesound.org/s/454822](https://freesound.org/s/454822/) | CC0 1.0 |
| `electric_hum` | "electric hum.wav" by soundofsong | [freesound.org/s/641335](https://freesound.org/s/641335/) | CC0 1.0 |
| `explosion` | "Explosion 1.wav" by Deganoth | [freesound.org/s/165911](https://freesound.org/s/165911/) | CC0 1.0 |
| `fire_ak` | "An automatic rifle being shot once // metallic and punchy sounding" by serøutōnin--deprivəd | [freesound.org/s/855655](https://freesound.org/s/855655/) | CC0 1.0 |
| `fire_deagle` | "Magnum Research Desert Eagle" by areniporgen | [freesound.org/s/712310](https://freesound.org/s/712310/) | CC0 1.0 |
| `fire_glock` | "9mm pistol shot" by michorvath | [freesound.org/s/427592](https://freesound.org/s/427592/) | CC0 1.0 |
| `fire_m4` | "Colt M4A1 SOCOM" by areniporgen | [freesound.org/s/737569](https://freesound.org/s/737569/) | CC0 1.0 |
| `fire_shotgun` | "Shotgun Shot 01.wav" by LilMati | [freesound.org/s/405504](https://freesound.org/s/405504/) | CC0 1.0 |
| `fire_smg` | "Submachine Gun.wav" by morganpurkis | [freesound.org/s/390663](https://freesound.org/s/390663/) | CC0 1.0 |
| `fire_sniper` | "Sniper Shot in Field 2 (M2010 Enhanced Sniper Rifle ESR)" by qubodup | [freesound.org/s/855607](https://freesound.org/s/855607/) | CC0 1.0 |
| `glass` | "Breaking Glass #1.wav" by abstraktgeneriert | [freesound.org/s/233607](https://freesound.org/s/233607/) | CC0 1.0 |
| `hit_flesh` | "Headshot.wav" by Pablobd | [freesound.org/s/511194](https://freesound.org/s/511194/) | CC0 1.0 |
| `impact` | "Small_Bullet_Very_Soft_Hit_07" by BlondPanda | [freesound.org/s/778028](https://freesound.org/s/778028/) | CC0 1.0 |
| `jump` | "jump_grunt_03" by arther1974 | [freesound.org/s/808216](https://freesound.org/s/808216/) | CC0 1.0 |
| `keypad` | "Keypad" by Ultra-Edward | [freesound.org/s/840450](https://freesound.org/s/840450/) | CC0 1.0 |
| `knife_draw` | "Drawing Dagger" by AardsReal | [freesound.org/s/842179](https://freesound.org/s/842179/) | CC0 1.0 |
| `knife_hit` | "Knife Stab Melon.wav" by jawbutch | [freesound.org/s/344404](https://freesound.org/s/344404/) | CC0 1.0 |
| `knife_swing` | "Small Knife Whoosh.wav" by Shamewap | [freesound.org/s/389690](https://freesound.org/s/389690/) | CC0 1.0 |
| `land` | "Landing On The Ground [5]" by SoundDesignForYou | [freesound.org/s/646664](https://freesound.org/s/646664/) | CC0 1.0 |
| `metal_hit` | "hit - metallic 01.wav" by Anthousai | [freesound.org/s/406562](https://freesound.org/s/406562/) | CC0 1.0 |
| `radio` | "Radio Sign Off / Squelch" by JovianSounds | [freesound.org/s/524205](https://freesound.org/s/524205/) | CC0 1.0 |
| `rain` | "Heavy_Rain_Loop.wav" by Rubaoliva | [freesound.org/s/624645](https://freesound.org/s/624645/) | CC0 1.0 |
| `reload_pistol` | "pistol reload sound.mp3" by GFL7 | [freesound.org/s/276959](https://freesound.org/s/276959/) | CC0 1.0 |
| `reload_rifle` | "Assault Rifle Reload" by Kodack | [freesound.org/s/256912](https://freesound.org/s/256912/) | CC0 1.0 |
| `reload_smg` | "Uzi submachine gun being reloaded while empty. Full sequence" by serøutōnin--deprivəd | [freesound.org/s/677160](https://freesound.org/s/677160/) | CC0 1.0 |
| `ricochet` | "Ricochet 2.wav" by morganpurkis | [freesound.org/s/392975](https://freesound.org/s/392975/) | CC0 1.0 |
| `round_lose` | "JM_FX_Hit 01a - Dark.wav" by Julien_Matthey | [freesound.org/s/201570](https://freesound.org/s/201570/) | CC0 1.0 |
| `round_win` | "Cinematic Hit With Horns.wav" by DeVern | [freesound.org/s/427803](https://freesound.org/s/427803/) | CC0 1.0 |
| `shell` | "Shell Casing 7.wav" by NicJonesAudio | [freesound.org/s/347603](https://freesound.org/s/347603/) | CC0 1.0 |
| `shotgun_pump` | "Shotgun Pump.wav" by Dentrabert | [freesound.org/s/673320](https://freesound.org/s/673320/) | CC0 1.0 |
| `splash` | "Small Puddle Splash" by Robo9418 | [freesound.org/s/841834](https://freesound.org/s/841834/) | CC0 1.0 |
| `step_1`, `step_2`, `step_3` | "Footsteps - Stone, Rock, Concrete, Cement" by SecureSubset | [freesound.org/s/813622](https://freesound.org/s/813622/) | CC0 1.0 |
| `step_4` | "concrete footstep 3" by Yoyodaman234 | [freesound.org/s/166507](https://freesound.org/s/166507/) | CC0 1.0 |
| `step_wet_1`, `step_wet_2` | "WetFootsteps.wav" by sqeeeek | [freesound.org/s/326543](https://freesound.org/s/326543/) | CC0 1.0 |
| `switch` | "gunfiddle.wav" by j1987 | [freesound.org/s/107795](https://freesound.org/s/107795/) | CC0 1.0 |
| `thunder_1` | "Thunder 07" by Emulius | [freesound.org/s/744722](https://freesound.org/s/744722/) | CC0 1.0 |
| `thunder_2` | "Short_Thunder_Deep.wav" by SholeColtis | [freesound.org/s/683420](https://freesound.org/s/683420/) | CC0 1.0 |
| `ui_click` | "Videogame Menu BUTTON CLICK" by Christopherderp | [freesound.org/s/342200](https://freesound.org/s/342200/) | CC0 1.0 |
| `wind` | "Wind howling" by paf60 | [freesound.org/s/767148](https://freesound.org/s/767148/) | CC0 1.0 |
| `defuse_cut` | "Cutting Clipping Wire Copper" by deleted_user_7146007 | [freesound.org/s/383449](https://freesound.org/s/383449/) | CC0 1.0 |