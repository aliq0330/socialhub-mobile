# Third-party material of SocialHub Racing: models, textures, skies

Recorded under RULES.md A.7 (checked 2026-12-22). The sounds have their own record: `src/features/games/games/racing/assets/THIRD_PARTY.md`.
Every file here is **CC0 1.0** (<https://creativecommons.org/publicdomain/zero/1.0/>) unless a row says otherwise. CC0 asks for no credit; the
practice menu names the sources anyway. The unmodified source files are not committed.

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

## Scenery models (`world/`)

mint.gg free 3D models, CC0 (`https://mint.gg/free-3d-models/<name>`), reduced and re-textured by `tools/racing/build_props.py`:

| File | Source name |
| --- | --- |
| `world/glass.glb` | glass-skyscraper-tower |
| `world/office.glb` | modern-office-skyscraper |
| `world/deco.glb` | art-deco-skyscraper |
| `world/glassoffice.glb` | glass-office-building |
| `world/hongkong.glb` | hong-kong-apartment-tower |
| `world/apartment.glb` | apartment-tower-block |
| `world/corner.glb` | city-block-corner-building |
| `world/cyber.glb` | cyberpunk-city-building |
| `world/hotel.glb` | hotel-building |
| `world/villa.glb` | mediterranean-villa |
| `world/cliffhouse.glb` | cliffside-modern-house |
| `world/lighthouse.glb` | abandoned-lighthouse |
| `world/yacht.glb` | luxury-motor-yacht |
| `world/chalet.glb` | mountain-chalet |
| `world/aframe.glb` | a-frame-cabin |
| `world/cliff.glb` | granite-cliff-rock |
| `world/lamp.glb` | modern-led-street-light |
| `world/billboard.glb` | blank-roadside-billboard |

The lit windows (`*_e.jpg`) are made by the same tool. Tree pictures: `palm1.png` coconut-palm-tree and `palm2.png` queen-palm-tree (mint.gg,
CC0), `fir1.png` "Fir Tree 01" and `fir2.png` "Fir Sapling Medium" (Poly Haven, CC0).

## Textures and skies (`world/`)

- ambientCG (<https://ambientcg.com>, CC0): `facade0..5.jpg` = Facade009, 017, 019B, 020B, 007, 012; `asphalt.jpg` = Asphalt031; `grass.jpg` =
  Grass004; `ground.jpg` = Ground037; `sand.jpg` = Ground054; `concrete.jpg` = Concrete042A; `rock.jpg` = Rock030.
- Poly Haven HDRIs (<https://polyhaven.com>, CC0): "Shanghai Bund" (city reflections), "The Sky Is On Fire" (coast), "Kloofendal 48d Partly
  Cloudy (Pure Sky)" (mountain): `*_env.jpg`, `*_sky.jpg` by `tools/racing/build_sky.py` and `build_env.mjs`.
- `signs.jpg` (neon signs, made-up advertisers) is drawn by `tools/racing/build_signs.py` with the font Inter (SIL Open Font License 1.1; the
  font itself is not shipped here).

## Our own

Road, barriers, tunnels, grandstand, crowd, sea, terrain and all effects are built in code (`rendering/`).
