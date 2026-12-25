# Third-party material of SocialHub Racing: models, textures, skies

Recorded under RULES.md A.7 (checked 2026-12-24). The sounds have their own record: `src/features/games/games/racing/assets/THIRD_PARTY.md`.
Every file here is **CC0 1.0** (<https://creativecommons.org/publicdomain/zero/1.0/>) unless a row says otherwise. CC0 asks for no credit; the
practice menu names the sources anyway, no attribution is required for any file here. The unmodified source files are not committed.

## Cars (`cars/`)

Built by `tools/racing/build_cars.py` → `paint_cars.py` → `finish_cars.py`: wheels and brakes modelled anew, body reduced (a full and a far
version), textures baked (colour with a mask for the player's paint, normals, surface), badges, lettering and plates painted over.

| File | Car in the game | Source |
| --- | --- | --- |
| `cars/aurora_gt.glb` | Aurora GT | The owner's own Meshy model (generated in the owner's Meshy account; not CC0, used with the owner's permission) |
| `cars/vortex_r.glb` | Vortex R | The owner's own Meshy model "Crimson Velocity" (same) |
| `cars/nomad_x.glb` | Nomad X | mint.gg "orange-drift-car", CC0 |
| `cars/falcon_s.glb` | Falcon S | mint.gg "modern-muscle-car", CC0 |
| `cars/pulse_e.glb` | Pulse E | mint.gg "electric-hypercar", CC0 |

`cars/<id>.webp` are pictures of these models rendered here. The shape of Aurora GT resembles a well-known production coupé; the game uses a
made-up name and shows no maker's badge.

## Scenery, street furniture, vehicles and people (`world/`)

124 models and 37 people from mint.gg free 3D models, all **CC0** (author: mint.gg; page of each: `https://mint.gg/free-3d-models/<source name>`; checked
2026-12-24), reduced to a near and a far version and laid on one picture per world by `tools/racing/build_models.py` (Blender 4, run locally as a Python
module; no account, no paid service). The list with sizes: `tools/racing/models.json`. The people are only extras of this game (RULES.md M.6): they stand or
walk by a shader, they are no avatar.

| File | World | Models (name in the game = source name) | People (source names) |
| --- | --- | --- | --- |
| `world/city.glb` | Gece Şehri / City Night | nyc = new-york-city-building, midrise = mid-rise-office-building, office2 = modern-office-building, shops = modern-commercial-building, brick = brick-apartment-building, paris = parisian-apartment-building, apart = modern-apartment-building, corner = city-block-corner-building, hongkong = hong-kong-apartment-tower, glass = glass-skyscraper-tower, tower = modern-office-skyscraper, cafe = corner-cafe-building, theater = movie-theater-building, store = downtown-storefront-row, tv = television-tower, busstop = bus-stop-shelter, foodtruck = food-truck, taxi = yellow-taxi-cab, bus = blue-city-bus, van = white-delivery-van, suv = silver-crossover-suv, lux = black-luxury-car, hatch = blue-hatchback-car, ev = white-electric-car, red = red-car, lamp = modern-led-street-light, billboard = blank-roadside-billboard, bench = park-bench, trash = metal-street-trash-can, hydrant = red-fire-hydrant, signal = pedestrian-crossing-signal, lights = hanging-traffic-light, kiosk = street-newsstand-kiosk, vending = outdoor-vending-machine | businesswoman-character, man-in-business-suit, man-in-casual-clothes, man-in-denim-jacket, man-talking-on-phone, man-texting-on-phone, man-with-arms-crossed, man-with-dreadlocks, realistic-young-black-man, woman-holding-phone, woman-in-blazer-and-jeans, woman-in-hijab, woman-in-jeans, woman-with-afro, woman-with-hands-on-hips, woman-with-shopping-bags |
| `world/neo.glb` | Neon Metropol / Neon Metropolis | spiral = futuristic-skyscraper, shard = futuristic-building, farm = vertical-farm-building, cyber = cyberpunk-city-building, glass = glass-skyscraper-tower, tower = modern-office-skyscraper, hongkong = hong-kong-apartment-tower, office2 = modern-office-building, portal = sci-fi-portal-gate, reactor = sci-fi-reactor-core, pad = sci-fi-landing-pad, pillar = sci-fi-tech-pillar, generator = sci-fi-power-generator, projector = sci-fi-hologram-projector, flying = futuristic-flying-car, evtol = electric-air-taxi-evtol, hover = sci-fi-hover-car, concept = futuristic-concept-car, police = futuristic-police-car, dropship = sci-fi-dropship, tv = television-tower, vending = outdoor-vending-machine, bench = park-bench, billboard = blank-roadside-billboard, lamp = modern-led-street-light | cyberpunk-man-character, cyberpunk-woman-character, man-in-streetwear, man-texting-on-phone, man-with-arms-crossed, realistic-young-black-man, woman-holding-phone, woman-in-jumpsuit, woman-in-streetwear, woman-in-tracksuit, woman-with-afro, woman-with-hands-on-hips |
| `world/coast.glb` | Sahil Otoyolu / Coastal Highway | greek = greek-island-house, villa = modern-minimalist-villa, medvilla = mediterranean-villa, hotel = hotel-building, apartment = apartment-tower-block, glassoffice = glass-office-building, stilts = beach-house-on-stilts, bungalow = overwater-bungalow, coffee = modern-coffee-shop, icecream = ice-cream-shop, seafood = seafood-shack-restaurant, cliffhouse = cliffside-modern-house, lighthouse = abandoned-lighthouse, yacht = luxury-motor-yacht, sailboat = white-sailboat, tugboat = harbor-tugboat, tourboat = sightseeing-tour-boat, lifeguard = lifeguard-tower, truck = ice-cream-truck, cliff = granite-cliff-rock, boulder = weathered-boulder, red = red-car, ev = white-electric-car, hatch = blue-hatchback-car, umbrella = patio-umbrella, lounger = wooden-sun-lounger, bistro = cafe-bistro-table, bench = park-bench, trash = metal-street-trash-can, lamp = modern-led-street-light, billboard = blank-roadside-billboard, seagull = seagull | man-in-hawaiian-shirt, man-in-polo-shirt, man-in-shorts, man-talking-on-phone, man-texting-on-phone, photographer-character, tourist-with-camera, woman-in-casual-clothes, woman-in-jumpsuit, woman-in-summer-dress, woman-in-sun-hat, woman-in-tracksuit, woman-taking-selfie, woman-with-afro, woman-with-hands-on-hips |
| `world/forest.glb` | Dağ Geçidi / Mountain Pass | logcabin = wooden-log-cabin, timber = historic-timber-log-cabin, chalet = mountain-chalet, boathouse = lakeside-boathouse, aframe = a-frame-cabin, covered = covered-wooden-bridge, cliff = granite-cliff-rock, mossy = mossy-boulder, watchtower = low-poly-wooden-watchtower, arch = cast-iron-arch-bridge, logtruck = logging-truck, camper = camper-van-with-awning, ranger = park-ranger-suv, suv = lifted-suv, tent = dome-camping-tent, log = fallen-tree-log, stump = tree-stump, limestone = limestone-boulder, stag = red-deer-stag, deer = deer, picnic = wooden-picnic-table, campfire = unlit-campfire-log-pile, fence = wooden-fence, bench = park-bench, billboard = blank-roadside-billboard, lamp = modern-led-street-light | female-hiker, hiker-with-backpack, man-in-flannel-shirt, man-in-jeans, man-in-streetwear, man-with-arms-crossed, man-with-dreadlocks, photographer-character, road-worker-with-jackhammer, tourist-with-camera, woman-in-streetwear, woman-in-tracksuit, woman-taking-selfie |
| `world/canyon.glb` | Kızıl Kanyon / Red Canyon | arch = natural-stone-arch, spire = desert-rock-spire, sandstone = desert-sandstone-rock, cliff = granite-cliff-rock, karoo = brown-karoo-boulder, pueblo = adobe-pueblo-village, bridge = red-suspension-bridge, observatory = observatory-dome-building, cabin = wooden-log-cabin, basalt = basalt-column-rock, turbine = wind-turbine, gondola = red-cable-car-gondola, eagle = flying-bald-eagle, watertower = metal-water-tower, gas = roadside-gas-station, suv = lifted-suv, expedition = overland-expedition-truck, camper = camper-van-with-awning, agave = agave-plant, joshua = joshua-tree, saguaro = desert-saguaro-cactus, fence = wooden-fence, picnic = wooden-picnic-table, bench = park-bench, billboard = blank-roadside-billboard, lamp = modern-led-street-light | female-hiker, hiker-with-backpack, man-in-flannel-shirt, man-in-jeans, man-in-streetwear, man-with-arms-crossed, man-with-dreadlocks, photographer-character, road-worker-with-jackhammer, tourist-with-camera, woman-in-streetwear, woman-in-tracksuit, woman-taking-selfie |
| `world/desert.glb` | Çöl Serabı / Desert Mirage | adobe = desert-adobe-house, windcatcher = persian-windcatcher-house, shard = futuristic-building, spiral = futuristic-skyscraper, dome = geodesic-dome, launch = rocket-launch-pad, spire = desert-rock-spire, arch = natural-stone-arch, sandstone = desert-sandstone-rock, reactor = sci-fi-reactor-core, observatory = observatory-dome-building, turbine = wind-turbine, dish = sci-fi-antenna-dish, generator = sci-fi-power-generator, bedouin = bedouin-tent, camel = dromedary-camel, expedition = overland-expedition-truck, buggy = orange-dune-buggy, suv = lifted-suv, hover = sci-fi-hover-car, dropship = sci-fi-dropship, factory = industrial-factory-building, bridge = red-suspension-bridge, saguaro = desert-saguaro-cactus, joshua = joshua-tree, agave = agave-plant, pad = helicopter-landing-pad, billboard = blank-roadside-billboard, lamp = modern-led-street-light, eagle = flying-bald-eagle | arab-man-in-thobe, hiker-with-backpack, man-in-flannel-shirt, man-in-polo-shirt, man-in-shorts, man-with-arms-crossed, photographer-character, road-worker-with-jackhammer, tourist-with-camera, woman-in-casual-clothes, woman-in-hijab, woman-in-sun-hat, woman-taking-selfie |

`<world>_c.jpg` (colours), `<world>_p.jpg` (people) and `<world>_e.jpg` (lit windows and lamps, made by the same tool) belong to these models.

## Plants (`world/*_plants.png`)

Pictures of real tree, bush, fern, flower and grass models, rendered here by `tools/racing/build_cards.py` and laid out by `build_plants.py`.
Poly Haven (<https://polyhaven.com/models>, CC0): dandelion_01, didelta_spinosa, fern_02, flower_gazania, flower_ursinia, grass_medium_01,
grass_medium_02, island_tree_01, island_tree_02, jacaranda_tree, nettle_plant, pachira_aquatica_01, periwinkle_plant, pine_sapling_small,
quiver_tree_01, quiver_tree_02, searsia_burchellii, searsia_lucida, shrub_01, shrub_02, shrub_03, shrub_04, tree_small_02, wild_rooibos_bush,
"Fir Tree 01", "Fir Sapling Medium". mint.gg (CC0): coconut-palm-tree, queen-palm-tree.

## Surfaces and skies (`world/`)

- ambientCG (<https://ambientcg.com>, CC0): `facade0..5.jpg` = Facade009, 017, 019B, 020B, 007, 012; `asphalt.jpg` = Asphalt031; `grass.jpg` =
  Grass004; `concrete.jpg` = Concrete042A; `rock.jpg` = Rock030.
- Poly Haven textures (<https://polyhaven.com/textures>, CC0): `moss.jpg` = forrest_ground_01, `mossrock.jpg` = mossy_rock, `leaves.jpg` =
  brown_mud_leaves_01, `redrock.jpg` = cliff_side, `redsand.jpg` = red_sand, `dune.jpg` = aerial_sand, `rockface.jpg` = rock_face_03, `beach.jpg` =
  coast_sand_01, `drygrass.jpg` = withered_grass.
- Poly Haven HDRIs, "Pure Sky" versions (CC0), by `tools/racing/build_sky.py` and `build_env.mjs` into `<world>_sky.jpg` and `<world>_env.jpg`: city =
  kloppenheim_07, neo = qwantani_dusk_2, coast = wasteland_clouds, forest = kloofendal_48d_partly_cloudy, canyon = belfast_sunset, desert = qwantani_sunset.
  The mountains, mesas, islands and distant skylines painted into them are our own (`build_panorama.py`, `build_skyline.py`).
- `signs.jpg` (neon signs, made-up advertisers) is drawn by `tools/racing/build_signs.py` with the font Inter (SIL Open Font License 1.1; the
  font itself is not shipped here).

## Sounds (`sounds/`)

All made for this app by our own scripts, pure synthesis with a fixed seed, no third-party material: `tools/racing/make_ambience.py` (`amb_*.m4a`,
`waterfall.m4a`, `rain.m4a`, `tunnel.m4a`, `thunder.m4a`) and `tools/racing/make_sounds.py` (`skid`, `wind`, `nitro`, `nitro_start`, `shift`, `impact`). The engine's
layers and the electric motor: `src/features/games/games/racing/assets/THIRD_PARTY.md`.

## Our own

Roads, barriers, bridges, tunnels, glass towers, holograms, sea, rivers, waterfalls, terrain, weather and all effects are built in code (`rendering/`).
