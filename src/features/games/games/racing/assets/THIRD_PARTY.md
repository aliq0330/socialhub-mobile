# Third-party material of SocialHub Racing

Recorded under RULES.md A.7. Everything below is **CC0 1.0** (public domain dedication,
<https://creativecommons.org/publicdomain/zero/1.0/>): no attribution is required; we credit Kenney anyway (in the practice menu and here).

## Cars: Kenney "Car Kit" 3.1

- Used for: the five race cars, `src/features/games/games/racing/rendering/carMeshes.data.ts` (generated, base64 GLBs).
- Models: `sedan-sports` (Aurora GT), `race` (Vortex R), `hatchback-sports` (Nomad X), `sedan` (Falcon S), `race-future` (Pulse E), with the
  pack's `Textures/colormap.png` baked into vertex colours by `tools/racing/bake_cars.py` (the body colour becomes the player's paint,
  head / tail lamps become their own materials; identical vertices welded; front and back wheels share one mesh). The geometry is otherwise
  Kenney's.
- Author: Kenney, <https://www.kenney.nl/assets/car-kit>. The pack's own `License.txt` (version 3.1, created 02-04-2026) says:

```
Car Kit (3.1)

Created/distributed by Kenney (www.kenney.nl)
Creation date: 02-04-2026 14:03

------------------------------

License: (Creative Commons Zero, CC0)
http://creativecommons.org/publicdomain/zero/1.0/

You can use this content for personal, educational, and commercial purposes.

Support by crediting 'Kenney' or 'www.kenney.nl' (this is not a requirement)
```

- Where the files came from: kenney.nl refuses automated downloads from the build machine (HTTP 403), so the pack was taken from an
  unmodified copy of the released pack on GitHub, <https://github.com/Arslan12216775/kenney_car-kit> (commit
  `153591d606970058a4d0e44aeadf435c2d3f89ed`), which contains Kenney's `License.txt` above. CC0 allows that redistribution.
  To rebake: download the pack from kenney.nl and run the command in `tools/racing/bake_cars.py`.

## Sounds: Kenney "Starter Kit Racing"

- Used for: `sounds/engine.m4a`, `sounds/skid.m4a`, `sounds/impact.m4a` (from the kit's `audio/engine.ogg`, `audio/skid.ogg`,
  `audio/impact.ogg`, converted to mono AAC with ffmpeg because iOS does not play Ogg Vorbis; otherwise unchanged).
- Source: <https://github.com/KenneyNL/starter-kit-racing> (commit `2f2e5f2646dda89cb21d4e8539bab60c6e955dc8`). Its README:
  "Assets included in this package (2D sprites, 3D models and sound effects) are CC0 licensed" and "The skid sound effect was made by
  Landeplage (<https://github.com/Landeplage>) and is also CC0 licensed". (The kit's code is MIT licensed; no code of the kit is used.)

## Our own

- `sounds/nitro.m4a`: made for this app by `tools/racing/make_nitro_sound.py` (filtered noise, fixed seed). No third-party material.
- The circuits, the track dressing (grandstand, flags, chevron boards) and the fallback cars in `rendering/carModel.ts` are built in code.
