# NIGHTFALL: third-party assets and licences

Every file under `assets/nightfall/` comes from a source listed here. All outside sources are **CC0 1.0 (public domain dedication)**: no attribution
is required, it is given anyway; the rest is this project's own work. Nothing was taken from another game. The source files are not committed; only the built output is.
Rebuild: `tools/nightfall/build_models.mjs`, `tools/nightfall/build_textures.py`, `tools/nightfall/build_audio.py`, then
`tools/nightfall/build_sound_design.py`; `build_soldiers.mjs`, `add_twist.mjs`, `build_soldier_textures.py`; `build_map_props.py`, `build_map_pictures.py`, `build_mountains.py`, `build_trees.py`; `bake_light.mts`, then `build_pictures.py` (each file's header says how).
Checked on 2026-12-18, the soldiers on 2026-12-22 (each licence was read on the source page or in the pack's `License.txt`).

## 3D models (`models/`)
| Output | Source | Author | Where | Licence |
| --- | --- | --- | --- | --- |
| `soldiers/sentinel.glb`, `sentinel_*.jpg` (defenders) | "Frontline Sentinel", task `01a29c56-5597-7537-b102-b5b148d3ef92`, remesh `01a29c61-782e-7461-897f-3672341b18a3`, rig `01a29c62-1e67-772b-98dd-c96053b032ee` | the owner, with Meshy | https://www.meshy.ai (the owner's workspace; Meshy reports the licence of each task as `cc0`) | CC0 1.0 |
| `soldiers/visor.glb`, `visor_*.jpg` (defenders) | "soldier_textured", task `01a29c5a-b352-74f8-950e-151785a3c734`, remesh `01a29c63-50da-77a5-9e58-cd1c001a2e12`, rigged on Meshy | the owner, with Meshy | https://www.meshy.ai (the owner's workspace; Meshy reports the licence of each task as `cc0`) | CC0 1.0 |
| `soldiers/balaclava.glb`, `balaclava_*.jpg` (attackers) | "tr_soldier_3d", task `01a29c5d-2b4f-752d-8c84-efd9a028a98b`, remesh `01a29c63-50bd-74c6-b988-53f03670cbf2`, rigged on Meshy | the owner, with Meshy | https://www.meshy.ai (the owner's workspace; Meshy reports the licence of each task as `cc0`) | CC0 1.0 |
| `soldiers/shemagh.glb`, `shemagh_*.jpg` (attackers) | "Tactical Survivor", task `01a29c5c-6a1f-724e-8381-17d4f0ff4fd2`, remesh `01a29c63-50c8-7594-9cc6-1fbd4f50eb19`, rigged on Meshy | the owner, with Meshy | https://www.meshy.ai (the owner's workspace; Meshy reports the licence of each task as `cc0`) | CC0 1.0 |
| `soldiers/arms_defenders.glb`, `soldiers/arms_attackers.glb` + `arms_*.jpg` (first person) | the arms of `visor` and `shemagh`, cut out | the owner, with Meshy | https://www.meshy.ai (the owner's workspace; Meshy reports the licence of each task as `cc0`) | CC0 1.0 |
| `soldiers/clips.glb`, `clips.json` | movements from Meshy's animation library (actions 98, 170, 183, 184, 233, 234, 258, 511, 524) on the sentinel's rig; the rest of the poses are made in code | the owner, with Meshy | https://www.meshy.ai (the owner's workspace; Meshy reports the licence of each task as `cc0`) | CC0 1.0 |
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
Own work of this project (no outside source): `light_lamp`, `light_sky`, `light.json` (the light of the map, `bake_light.mts`), `sky`, `windows`,
`decals`, `grime` (`build_pictures.py`), and `hero.jpg` (a picture of the game itself).
Pages: `https://ambientcg.com/view?id=<set>`. Colour (`_c`) and OpenGL normal (`_n`) maps, 512 px and 256 px (`_lo`).

## Maps Red Bazaar and Glacier Base (`maps/`), Poly Haven, CC0 1.0 (https://polyhaven.com/license)
Downloaded on 2026-12-22 from Poly Haven's own API; the page of each source is `https://polyhaven.com/a/<name>`. Nothing on these two maps comes from another site.
| Output | Poly Haven sources | Made with |
| --- | --- | --- |
| `maps/bazaar/props.glb`, `props_*.jpg`, `props.json` | `WoodenTable_03`, `antique_ceramic_vase_01`, `brass_pot_01`, `brass_vase_01`, `cannon_01`, `cement_bag`, `ceramic_pot`, `ceramic_vase_02`, `covered_car`, `exterior_aircon_unit`, `food_pomegranate_01`, `large_castle_door`, `lemon`, `metal_trash_can`, `namaqualand_boulder_02`, `namaqualand_boulder_04`, `old_military_crate`, `painted_wooden_bench`, `planter_box_01`, `planter_pot_clay`, `rollershutter_door`, `small_lpg_tank`, `street_lamp_01`, `street_lamp_02`, `wine_barrel_01`, `wooden_bucket_02`, `wooden_crate_01`, `wooden_crate_02`, `wooden_ladder`, `wooden_military_crate`, `wooden_table_02` | `build_map_props.py` |
| `maps/glacier/props.glb`, `props_*.jpg`, `props.json` | `Barrel_01`, `ammo_box`, `barrel_03`, `cardboard_box_01`, `concrete_road_barrier`, `concrete_road_barrier_02`, `covered_car`, `flood_lights`, `hand_truck`, `hanging_industrial_lamp`, `industrial_wall_lamp`, `metal_jerrycan`, `metal_jerrycan_green`, `metal_tool_chest`, `old_military_compressor`, `old_military_crate`, `plastic_crate_02`, `portable_generator`, `power_box_01`, `propane_tank`, `rock_07`, `rock_09`, `rock_face_02`, `security_light`, `small_lpg_tank`, `trashbag`, `utility_box_01`, `utility_box_02`, `vintage_radio_transceiver`, `wooden_military_crate`, `wooden_table_02`, `worn_metal_rack` | `build_map_props.py` |
| `maps/bazaar/trees.jpg` | `quiver_tree_01`, `potted_plant_01`, `searsia_lucida` | `build_trees.py` (pictures of the models) |
| `maps/glacier/trees.jpg` | `fir_sapling_medium` | `build_trees.py` |
| `maps/bazaar/sand_*`, `cobble_*`, `plaster_*`, `worn_*`, `sandstone_*`, `bricks_*` | `sandy_gravel_02`, `cobblestone_floor_04`, `plastered_wall_04`, `worn_plaster_wall`, `sandstone_blocks_05`, `white_sandstone_bricks_03` | `build_map_pictures.py` |
| `maps/glacier/snow_*`, `track_*`, `profile_*`, `rock_*` | `snow_02`, `asphalt_snow`, `box_profile_metal_sheet`, `rock_face` | `build_map_pictures.py` |
| `maps/bazaar/sky.jpg` | HDRIs `kloofendal_38d_partly_cloudy_puresky` (sky), `rogland_sunset` (horizon) | `build_map_pictures.py` |
| `maps/glacier/sky.jpg` | HDRI `horn-koppe_snow` (sky); the mountains are own work (`build_mountains.py`) | `build_map_pictures.py` |
**Own work of this project:** the layout, buildings, domes, arches, awnings, cables, radar dome, masts, icicles and slopes (made in code), the baked light
(`light_lamp`, `light_sky`, `light.json`) and the menu pictures `maps/card_*.jpg` (pictures of the game itself).

## Sounds (`audio/`), Freesound, every clip CC0 1.0
Downloaded as Freesound's high-quality previews, cut and levelled by `tools/nightfall/build_audio.py`; spatial sounds have `_l`/`_c`/`_r` stereo files.
`tools/nightfall/build_sound_design.py` then adds a low body, a sharper start and the echo of a street to the shots, the explosion, steps, landing and
impacts. **Own work of this project, synthesised without samples:** `music_menu`, `music_tension`, `round_start`, `kill_confirm`, `hit_tick`,
`hit_head`, `heartbeat`, `ear_ring`, `whiz_1`, `whiz_2`; `hurt_1`, `hurt_2` add synthesis to `hit_flesh` below.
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