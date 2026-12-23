"""Builds assets/games/estate/estate.glb.
   PYTHONPATH=<folder with bpy, numpy> python3 tools/games/estate/build.py <countries-50m.json of npm world-atlas>"""
import pathlib
import sys

import bpy  # noqa: F401  (makes bmesh and mathutils available)

import landmarks
import pieces
import turkey
from kit import Glb

OUT = pathlib.Path(__file__).resolve().parents[3] / 'assets/games/estate'
g = Glb()
n = 0
for m in landmarks.build() + pieces.build():
    rays = 20 if len(m.tris) > 3000 else 32
    n += sum(g.model(m, rays=rays, ground=m.name != 'plane').values())
n += g.add('turkey', *turkey.build(sys.argv[1]))
OUT.mkdir(parents=True, exist_ok=True)
g.save(OUT / 'estate.glb')
print(n, 'triangles', (OUT / 'estate.glb').stat().st_size, 'bytes')
