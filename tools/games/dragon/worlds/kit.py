"""
What the scenes of Efsane Geçitler share (docs/DRAGON.md): shapes out of numbers, surfaces out of CC0 photographs of Poly Haven, and the way both become one
picture with its light in it. A scene (`kraken.py`, `clock.py`, `temple.py`) gives its parts, its lights and its surfaces and calls `run`.

    python3 tools/games/dragon/worlds/<scene>.py <work folder> <group> [samples]            -> assets/games/dragon<scene>/<group>.{glb,jpg}
    python3 tools/games/dragon/worlds/<scene>.py <work folder> look [x y z tx ty tz [lens]] -> <work folder>/<scene>.png

Game coordinates: x, y up, z towards the players; Blender: x, -z, y. Metres.
"""
import json
import math
import random
import struct
import sys
import time
import urllib.request
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

F = np.float32
ROOT = Path(__file__).resolve().parents[4]
R = random.Random(7)
RANGE = 1.8
T0 = time.time()
# the same numbers as in `engine/course.ts`
START = dict(half=4.6, back=7.0, wall=0.36)
NEST = dict(half=4.5, deep=8.6, corner=2.6, mid=4.6)
TILE = dict(w=2.2, d=1.9, step=2.8, gap=0.9)
GEAR = 1.2


def nest_edge(rows): return -(TILE['gap'] + TILE['d'] / 2 + (rows - 1) * TILE['step']) - TILE['d'] / 2 - TILE['gap']


class Mesh:
    """Triangles with a surface each, a share of the picture, and smooth or not."""
    def __init__(self): self.v, self.f, self.m, self.s, self.g, self.n = [], [], [], [], [], 0

    def add(self, v, f, mat, share=1.0, smooth=False):
        v = np.asarray(v, float); f = np.asarray(f, int).reshape(-1, 3)
        self.v.append(v); self.f.append(f + self.n); self.m += [mat] * len(f); self.s.append(np.full(len(f), float(share))); self.g.append(np.full(len(f), smooth)); self.n += len(v); return self

    def join(self, other, move=(0, 0, 0), turn=0.0, scale=1.0, share=1.0):
        v, f, m, s, g = other.arrays(); c, d = math.cos(turn), math.sin(turn); q = v * scale
        q = np.stack([q[:, 0] * c + q[:, 2] * d, q[:, 1], -q[:, 0] * d + q[:, 2] * c], 1) + np.array(move); self.v.append(q); self.f.append(f + self.n); self.m += list(m); self.s.append(s * share); self.g.append(g); self.n += len(v); return self

    def arrays(self): return np.concatenate(self.v), np.concatenate(self.f), list(self.m), np.concatenate(self.s), np.concatenate(self.g)

    def map(self, fn): self.v = [fn(v) for v in self.v]; return self


def rot(rx=0.0, ry=0.0, rz=0.0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def outward(v, f):
    v = np.asarray(v, float); f = np.asarray(f, int).reshape(-1, 3); c = v - v.mean(0)
    return f if np.einsum('ij,ij->i', c[f[:, 0]], np.cross(c[f[:, 1]], c[f[:, 2]])).sum() > 0 else f[:, ::-1]


def box(m, at, size, mat, turn=None, share=1.0, bevel=0.03, skip=()):
    """A beam or block with soft edges; `skip`: sides nobody sees ('x-', 'y-' …)."""
    h = np.array(size, float) / 2; b = min(bevel, h.min() * 0.45); t = np.eye(3) if turn is None else turn; at = np.array(at, float)
    V = []; idx = {}
    for axis in range(3):
        for s in (-1, 1):
            for i, (p, q) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
                c = np.zeros(3); c[axis] = s * h[axis]; u, w = (axis + 1) % 3, (axis + 2) % 3; c[u] = p * (h[u] - b); c[w] = q * (h[w] - b); idx[(axis, s, p, q)] = len(V); V.append(c)
    f = []; names = 'xyz'
    for axis in range(3):
        for s in (-1, 1):
            if names[axis] + ('-' if s < 0 else '+') in skip: continue
            a, b_, c, d = (idx[(axis, s, p, q)] for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))); f += [(a, b_, c), (a, c, d)] if s > 0 else [(a, c, b_), (a, d, c)]
    e = []
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        for su in (-1, 1):
            for sw in (-1, 1):
                # edge along `axis` between side (u, su) and side (w, sw)
                def pt(side, sgn, along):
                    o = {axis: along, u: su, w: sw}; uu, ww = (side + 1) % 3, (side + 2) % 3; return idx[(side, sgn, o[uu], o[ww])]
                a, b_, c, d = pt(u, su, -1), pt(u, su, 1), pt(w, sw, 1), pt(w, sw, -1); e.append((a, b_, c, d, (axis, u, su, w, sw)))
    VV = np.array(V)
    for a, b_, c, d, (axis, u, su, w, sw) in e:
        n = np.zeros(3); n[u] = su; n[w] = sw; k = np.cross(VV[b_] - VV[a], VV[c] - VV[a]); f += [(a, b_, c), (a, c, d)] if k @ n > 0 else [(a, c, b_), (a, d, c)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                a, b_, c = idx[(0, sx, sy, sz)], idx[(1, sy, sz, sx)], idx[(2, sz, sx, sy)]; k = np.cross(VV[b_] - VV[a], VV[c] - VV[a]); f.append((a, b_, c) if k @ np.array((sx, sy, sz)) > 0 else (a, c, b_))
    m.add(VV @ t.T + at, f, mat, share); return m


def tube(m, pts, radii, mat, sides=6, share=1.0, ends=True, smooth=True):
    P = np.asarray(pts, float); T = np.gradient(P, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); up = np.array([0.13, 1, 0.07]); v = []
    if np.abs(T @ up).max() > 1.005: up = np.array([1, 0.11, 0.07])
    radii = np.broadcast_to(radii, len(P))
    for p, t, r in zip(P, T, radii):
        s = np.cross(t, up); s /= np.linalg.norm(s); w = np.cross(s, t); a = np.arange(sides) / sides * math.tau; v += [p + s * np.cos(q) * r + w * np.sin(q) * r for q in a]
    f = []
    for i in range(len(P) - 1):
        for k in range(sides): a, b, c, d = i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides; f += [(a, c, b), (b, c, d)]
    if ends:
        for e in (0, len(P) - 1):
            v.append(P[e]); q = len(v) - 1
            for k in range(sides): a, b = e * sides + k, e * sides + (k + 1) % sides; f.append((q, a, b) if e == 0 else (q, b, a))
    m.add(v, f, mat, share, smooth); return m


def lathe(m, prof, at, mat, n=18, share=1.0, tilt=None, smooth=True, arc=math.tau):
    """Turned round the upright axis: (radius, height) from top to bottom or the other way."""
    whole = arc > 6.28; k_ = n if whole else n + 1; a = np.arange(k_) / n * arc; v = np.array([[math.sin(q) * r, y, math.cos(q) * r] for r, y in prof for q in a]); f = []
    for i in range(len(prof) - 1):
        for k in range(n): p, q, s, t = i * k_ + k, i * k_ + (k + 1) % k_, (i + 1) * k_ + k, (i + 1) * k_ + (k + 1) % k_; f += [(p, s, q), (q, s, t)]
    f = outward(v, f) if whole else np.array(f)
    if tilt is not None: v = v @ tilt.T
    m.add(v + np.array(at, float), f, mat, share, smooth); return m


def gear(m, at, r, teeth, thick, mat, tooth=None, hole=0.0, tilt=None, share=1.0, spokes=0, deep=.12):
    """A toothed wheel lying flat, its top at `at`; with `spokes` it is open between rim and hub."""
    tooth = tooth or r * .13; prof = []; n = teeth * 4; V = []; f = []
    for i in range(n): a = (i + (.28 if i % 4 in (0, 3) else -.0) * (1 if i % 4 == 0 else -1)) / n * math.tau; prof.append((a, r + (tooth if i % 4 in (1, 2) else 0)))
    rim = np.array([(math.cos(a) * q, math.sin(a) * q) for a, q in prof]); core = np.array([(math.cos(a), math.sin(a)) for a, _ in prof]); inner = r * (.80 if spokes else 0)
    lay = lambda P, y: np.stack([P[:, 0], np.full(len(P), y), P[:, 1]], 1); b = min(.02, thick * .2); V = [lay(rim, -thick), lay(rim, -b), lay(rim * (1 - b / r), 0)]
    if spokes: V += [lay(core * inner, 0), lay(core * inner, -thick)]
    for i in range(len(V) - 1): f += [t for k in range(n) for t in ((i * n + k, (i + 1) * n + k, i * n + (k + 1) % n), (i * n + (k + 1) % n, (i + 1) * n + k, (i + 1) * n + (k + 1) % n))]
    V = np.concatenate(V)
    if not spokes: V = np.concatenate([V, [[0, 0, 0]]]); f += [(2 * n + k, len(V) - 1, 2 * n + (k + 1) % n) for k in range(n)]
    put_ = lambda v: (v if tilt is None else v @ tilt.T) + np.array(at, float)
    m.add(put_(V), f, mat, share)
    if spokes:
        for k in range(spokes):
            a = k / spokes * math.tau; q = Mesh(); box(q, (inner * .55, -thick / 2, 0), (inner * .95, thick * .7, r * .11), mat, share=share, bevel=.02); v, ff, mm, s, g = q.arrays(); c, d = math.cos(a), math.sin(a); v = np.stack([v[:, 0] * c - v[:, 2] * d, v[:, 1], v[:, 0] * d + v[:, 2] * c], 1); m.add(put_(v), ff, mat, share)
        q = Mesh(); lathe(q, [(0, thick * .4), (r * .13, thick * .35), (r * .17, 0), (r * .17, -thick), (0, -thick)], (0, 0, 0), mat, 14, share, None, False); v, ff, *_ = q.arrays(); m.add(put_(v), ff, mat, share)
    return m


_PERM = np.random.RandomState(3).rand(64, 64, 64)


def noise3(p):
    """Smooth noise, 0..1."""
    p = np.asarray(p, float); i = np.floor(p).astype(int); w = p - i; w = w * w * (3 - 2 * w); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): out = out + _PERM[(i[:, 0] + dx) % 64, (i[:, 1] + dy) % 64, (i[:, 2] + dz) % 64] * (w[:, 0] if dx else 1 - w[:, 0]) * (w[:, 1] if dy else 1 - w[:, 1]) * (w[:, 2] if dz else 1 - w[:, 2])
    return out


def fbm(p, n=4): return sum(noise3(np.asarray(p) * 2 ** i + 7.3 * i) / 2 ** (i + 1) for i in range(n))


_ICO = {}


def ico(level):
    if level not in _ICO:
        import bmesh
        b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=level, radius=1); b.verts.ensure_lookup_table(); _ICO[level] = (np.array([q.co[:] for q in b.verts]), np.array([[q.index for q in f.verts] for f in b.faces])); b.free()
    return _ICO[level]


def rock(m, at, size, mat, level=3, rough=0.35, seed=0, share=1.0, flat=None, smooth=False, sharp=2.2):
    """A boulder: a ball pushed in and out by noise, cut by a few planes."""
    v, f = ico(level); v = v.copy(); r = random.Random(seed + 1); q = np.random.RandomState(seed)
    for _ in range(9): n = q.normal(size=3); n /= np.linalg.norm(n); d = v @ n; lim = r.uniform(0.62, 0.9); v -= np.maximum(0, d - lim)[:, None] * n
    v *= (1 + (fbm(v * sharp + seed * 3.7) - 0.47)[:, None] * rough * 2); v = v * np.array(size); v = v @ rot(0, r.random() * 6, 0).T + np.array(at, float)
    if flat is not None: v[:, 1] = np.minimum(v[:, 1], flat + (v[:, 1] - flat) * 0.03)
    m.add(v, outward(v, f), mat, share, smooth); return m


def planks(m, x0, x1, z0, z1, y, mat, wide=0.34, thick=0.09, along='z', gap=0.018, share=1.0, inside=None, wob=0.012, lengths=(2.2, 3.6)):
    """A floor of boards; `inside(x, z)` cuts what lies over a border."""
    a0, a1, b0, b1 = (x0, x1, z0, z1) if along == 'z' else (z0, z1, x0, x1); a = a0
    while a < a1 - 0.02:
        w = min(wide * R.uniform(0.86, 1.12), a1 - a); b = b0 - R.random() * 1.5
        while b < b1:
            l = R.uniform(*lengths); s, e = max(b, b0), min(b + l, b1); b += l
            if e - s < 0.12: continue
            if inside is not None:
                n = 24; ok = [i for i in range(n + 1) if inside(*((a + w / 2, s + (e - s) * i / n) if along == 'z' else (s + (e - s) * i / n, a + w / 2)))]
                if not ok: continue
                s, e = s + (e - s) * ok[0] / n, s + (e - s) * ok[-1] / n
                if e - s < 0.1: continue
            c = ((a + w / 2), y - thick / 2 + R.uniform(-wob, 0), (s + e) / 2); sz = (w - gap, thick, e - s - gap)
            box(m, c if along == 'z' else (c[2], c[1], c[0]), sz if along == 'z' else (sz[2], sz[1], sz[0]), mat, share=share, bevel=0.014, skip=('y-',))
        a += w
    return m


def in_round(x, z, half, deep, corner):
    """Inside the far island, its front edge at z = 0."""
    ax, dz = abs(x), -z
    if ax > half or dz < 0 or dz > deep: return False
    cx = ax - (half - corner); cz = corner - dz if dz < corner else dz - (deep - corner) if dz > deep - corner else 0
    return cx <= 0 or cz <= 0 or math.hypot(cx, cz) <= corner


def nest_ring(n=44, grow=0.0):
    """Outline of the far island: points and their directions outwards."""
    h, d, c = NEST['half'] + grow, NEST['deep'] + 2 * grow, NEST['corner'] + grow; out = []; z0 = grow
    for cx, cz, a0 in ((h - c, z0 - c, 90), (h - c, z0 - d + c, 0), (-(h - c), z0 - d + c, -90), (-(h - c), z0 - c, -180)):
        for k in range(n // 4): a = math.radians(a0 - 90 * k / (n // 4 - 1)); out.append(((cx + math.cos(a) * c, cz + math.sin(a) * c), (math.cos(a), math.sin(a))))
    return out


def chain(m, a, b, sag, mat='iron', r=0.035, link=0.16, share=0.6):
    a, b = np.array(a, float), np.array(b, float); n = max(2, int(np.linalg.norm(b - a) / link)); pts = [a + (b - a) * i / n - np.array((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)]
    for i in range(n):
        p, q = pts[i], pts[i + 1]; c = (p + q) / 2; d = (q - p) / np.linalg.norm(q - p); s = np.cross(d, (0, 1, 0.01)); s /= np.linalg.norm(s); u = np.cross(d, s) if i % 2 else s; l = np.linalg.norm(q - p) * 0.72; ring = [c + d * math.cos(k / 8 * math.tau) * l + u * math.sin(k / 8 * math.tau) * l * 0.55 for k in range(9)]
        tube(m, ring, r, mat, 4, share, False)
    return m


# ------------------------------------------------------------------ surfaces
def b3(v): v = np.asarray(v, float); return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def photo(work, name):
    """A CC0 surface of Poly Haven: colour and height, fetched once."""
    d = work / 'tex'; d.mkdir(parents=True, exist_ok=True); out = []
    for kind, s in (('Diffuse', 'd'), ('Displacement', 'h')):
        p = d / f'{name}_{s}.jpg'
        if not p.exists():
            head = {'User-Agent': 'asset-fetch'}; files = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{name}', headers=head), timeout=60)); p.write_bytes(urllib.request.urlopen(urllib.request.Request(files[kind]['1k']['jpg']['url'], headers=head), timeout=90).read())
        out.append(str(p))
    return out


def surface(work, name, spec):
    """spec: dict(tex, size = metres of one picture, tint, turn = degrees, bump, mix = (colour, where), glow = (colour, strength)) or a plain colour."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; N.clear(); out = N.new('ShaderNodeOutputMaterial')
    if 'glow' in spec: e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (*spec['glow'][0], 1); e.inputs[1].default_value = spec['glow'][1]; L.new(e.outputs[0], out.inputs[0]); return m
    d = N.new('ShaderNodeBsdfDiffuse'); L.new(d.outputs[0], out.inputs[0]); geo = N.new('ShaderNodeNewGeometry')
    if 'tex' not in spec: d.inputs[0].default_value = (*spec['tint'], 1); return m
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / spec.get('size', 2.0),) * 3; mp.inputs['Rotation'].default_value = [math.radians(q) for q in spec.get('turn', (0, 0, 0))]; L.new(geo.outputs['Position'], mp.inputs['Vector'])
    pics = []
    for p, c in zip(photo(work, spec['tex']), ('sRGB', 'Non-Color')):
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p, check_existing=True); t.image.colorspace_settings.name = c; t.projection = 'BOX'; t.projection_blend = 0.25; L.new(mp.outputs[0], t.inputs[0]); pics.append(t)
    c = pics[0].outputs[0]

    def mixed(a, b, f, kind): n = N.new('ShaderNodeMixRGB'); n.blend_type = kind; (L.new(f, n.inputs[0]) if not isinstance(f, float) else setattr(n.inputs[0], 'default_value', f)); (L.new(a, n.inputs[1])); (L.new(b, n.inputs[2]) if not isinstance(b, tuple) else setattr(n.inputs[2], 'default_value', (*b, 1))); return n.outputs[0]
    if 'flat' in spec: c = mixed(c, spec['flat'][0], float(spec['flat'][1]), 'MIX')
    c = mixed(c, spec.get('tint', (1, 1, 1)), 1.0, 'MULTIPLY')
    # large light and dark places, so that no picture repeats visibly
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = spec.get('patch', 0.35); big.inputs['Detail'].default_value = 5; L.new(geo.outputs['Position'], big.inputs['Vector']); ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = .3; ramp.color_ramp.elements[1].position = .7
    ramp.color_ramp.elements[0].color = (*spec.get('dark', (.62, .62, .66)), 1); ramp.color_ramp.elements[1].color = (*spec.get('light', (1.25, 1.22, 1.18)), 1); L.new(big.outputs[0], ramp.inputs[0]); c = mixed(c, ramp.outputs[0], 1.0, 'MULTIPLY')
    if 'moss' in spec:
        # grows on what looks up
        tone, much = spec['moss']; up = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], up.inputs[0]); n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 1.7; n2.inputs['Detail'].default_value = 8; L.new(geo.outputs['Position'], n2.inputs['Vector'])
        add = N.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; L.new(up.outputs[2], add.inputs[0]); add.inputs[1].default_value = 0.45; L.new(n2.outputs[0], add.inputs[2]); r2 = N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position = 1 - much; r2.color_ramp.elements[1].position = min(1, 1 - much + .16); r2.color_ramp.elements[1].color = (.80, .80, .80, 1); L.new(add.outputs[0], r2.inputs[0]); c = mixed(c, tone, r2.outputs[0], 'MIX')
    L.new(c, d.inputs[0]); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = spec.get('bump', 0.7); b.inputs['Distance'].default_value = 0.05; L.new(pics[1].outputs[0], b.inputs['Height']); L.new(b.outputs[0], d.inputs['Normal']); return m


SHADE = {}
NAMES = []


def put(name, v, f, mats, uv=None, smooth=None):
    me = bpy.data.meshes.new(name); me.from_pydata(b3(v).tolist(), [], np.asarray(f).tolist())
    for k in NAMES: me.materials.append(SHADE[k])
    me.polygons.foreach_set('material_index', np.array([NAMES.index(q) for q in mats] if isinstance(mats, list) else mats, np.int32)); me.polygons.foreach_set('use_smooth', np.asarray(smooth if smooth is not None else np.zeros(len(f), bool)))
    if uv is not None: u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', np.asarray(uv, F)[np.asarray(f).ravel()].ravel())
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def light(kind, at, to, power, tone, size=1.0, spread=None):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = tone
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = size
    else: l.shadow_soft_size = size
    o = bpy.data.objects.new('l', l); a, b = Vector((at[0], -at[2], at[1])), Vector((to[0], -to[2], to[1])); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o


def soup(v, f, k, s, g):
    corner = f.ravel(); s3 = np.repeat(s, 3); g3 = np.repeat(g, 3); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
    n3 = np.where(g3[:, None], 0, np.repeat(fn, 3, 0)); q = np.round(np.concatenate([v[corner], n3, s3[:, None], g3[:, None]], 1), 3); _, first, idx = np.unique(q, axis=0, return_index=True, return_inverse=True); return v[corner[first]], idx.reshape(-1, 3), np.sqrt(s3[first])


def normals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); key = np.round(v, 3); _, idx = np.unique(key, axis=0, return_inverse=True); n = np.zeros((idx.max() + 1, 3)); [np.add.at(n, idx[f[:, i]], fn) for i in range(3)]; n = n[idx]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def write(path, meshes):
    """Geometry only, places as floats, picture places as 16-bit numbers; `n` given = with normals."""
    out, views, accs, nodes, ms = bytearray(), [], [], [], []

    def add(x, kind, target, norm=False, bounds=False):
        while len(out) % 4: out.append(0)
        x = np.ascontiguousarray(x); extra = {}; w = x.shape[1] if x.ndim > 1 else 1
        if target == 34962 and w * x.itemsize % 4: x = np.concatenate([x, np.zeros((len(x), 1), x.dtype)], 1); extra = dict(byteStride=x.shape[1] * x.itemsize)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=x.nbytes, target=target, **extra)); out.extend(x.tobytes())
        a = dict(bufferView=len(views) - 1, componentType={'uint16': 5123, 'uint32': 5125, 'float32': 5126, 'int8': 5120}[x.dtype.name], count=x.size if kind == 'SCALAR' else len(x), type=kind)
        if norm: a['normalized'] = True
        if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        accs.append(a); return len(accs) - 1
    for name, v, f, uv, n in meshes:
        at = dict(POSITION=add(v.astype(F), 'VEC3', 34962, bounds=True), TEXCOORD_0=add(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), 'VEC2', 34962, True))
        if n is not None: at['NORMAL'] = add(np.round(n * 127).astype(np.int8), 'VEC3', 34962, True)
        ms.append(dict(name=name, primitives=[dict(attributes=at, indices=add(f.ravel().astype(np.uint16 if len(v) < 65536 else np.uint32), 'SCALAR', 34963))])); nodes.append(dict(name=name, mesh=len(ms) - 1)); print(name, len(f), 'triangles', len(v), 'points')
    doc = dict(asset=dict(version='2.0', generator='tools/games/dragon/worlds/kit.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=ms, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(out))])
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); out += b'\0' * (-len(out) % 4)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)


def smooth_light(a, r=2, near_=1.4, alike=.22):
    g = np.log(a + .02); out = np.zeros_like(a); wsum = np.zeros(a.shape[:2] + (1,), F)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1): q = np.roll(a, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True); w_ = np.exp(-(dx * dx + dy * dy) / (2 * near_ * near_) - far / (2 * alike * alike)); out += q * w_; wsum += w_
    return out / wsum


def run(scene_name, surfaces, groups, lights, sky=(.03, .03, .04), sizes=None, only=None, shaped=(), moved=None, hidden=(), folder='dragon', pad=3):
    """groups: {group: {part: Mesh}}; `shaped`: groups written with normals; `moved`: {part: offset taken away when written, or what brings its points home}; `hidden`: parts that cast nothing on the others."""
    args = sys.argv[1:]; work = Path(args[0]); mode = args[1]; work.mkdir(parents=True, exist_ok=True); out = ROOT / f'assets/games/{folder}{scene_name}'; out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3; scene.render.threads_mode = 'FIXED'; scene.render.threads = 4
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*sky, 1)
    for k, spec in surfaces.items(): NAMES.append(k); SHADE[k] = surface(work, k, spec)
    lights(); print({g: {n: len(m.arrays()[1]) for n, m in parts.items()} for g, parts in groups.items()}, round(time.time() - T0), 's')
    if mode == 'look':
        for parts in groups.values():
            for n, m in parts.items():
                if n not in hidden: v, f, k, s, g = m.arrays(); put(n, v, f, k, smooth=g)
        a = [float(x) for x in args[2:]] or [0, 5.2, 9.5, 0, 0, -12]; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.lens = a[6] if len(a) > 6 else 24; cam.data.clip_end = 900; cam.location = (a[0], -a[2], a[1]); cam.rotation_euler = (Vector((a[3], -a[5], a[4])) - cam.location).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(cam); scene.camera = cam
        scene.view_settings.view_transform = 'Filmic' if 'Filmic' in [q.identifier for q in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'AgX'
        scene.render.resolution_x, scene.render.resolution_y = 840, 500; scene.cycles.samples = 20; scene.cycles.use_denoising = True; scene.render.filepath = str(work / f'{scene_name}.png'); bpy.ops.render.render(write_still=True); print('look', round(time.time() - T0), 's'); return
    import xatlas
    SIZE = (sizes or {}).get(mode, 2048); mine = list(groups[mode])
    for g_, parts in groups.items():
        for n, m in parts.items():
            if g_ != mode and n not in hidden: v, f, k, s, g = m.arrays(); put(n, v, f, k, smooth=g)
    P = [groups[mode][n].arrays() for n in mine]; S = [soup(v, f, k, s, g) for v, f, k, s, g in P]
    area = sum(float((np.linalg.norm(np.cross((v * s[:, None])[f[:, 1]] - (v * s[:, None])[f[:, 0]], (v * s[:, None])[f[:, 2]] - (v * s[:, None])[f[:, 0]]), axis=1) / 2).sum()) for v, f, s in S); texel = math.sqrt(SIZE * SIZE * 0.76 / area)
    while True:
        atlas = xatlas.Atlas(); [atlas.add_mesh((v * s[:, None]).astype(F), f.astype(np.uint32)) for v, f, s in S]; c = xatlas.ChartOptions(); c.max_iterations = 1; o = xatlas.PackOptions(); o.resolution = SIZE; o.padding = pad; o.texels_per_unit = texel; o.bilinear = True; atlas.generate(c, o); print('picture', atlas.width, atlas.height, atlas.atlas_count, 'texels a metre', round(texel, 1), round(time.time() - T0), 's', flush=True)
        if atlas.atlas_count == 1 and max(atlas.width, atlas.height) <= SIZE: break
        texel *= 0.94
    final = []
    for i, n in enumerate(mine): v, f, _ = S[i]; m, t, uv = atlas[i]; final.append((n, v[m], t, uv * np.array((atlas.width, atlas.height)) / SIZE))
    base = np.cumsum([0] + [len(q[1]) for q in final]); kinds = sum((q[2] for q in P), []); flat = np.concatenate([q[4] for q in P])
    ob = put('all', np.concatenate([q[1] for q in final]), np.concatenate([q[2] + base[i] for i, q in enumerate(final)]), kinds, np.concatenate([q[3] for q in final]), flat)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob

    def bake(size, kind, samples):
        img = bpy.data.images.new('b', size, size, float_buffer=True)
        for k in NAMES: nt = SHADE[k].node_tree; t = nt.nodes.get('to') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'to'; t.image = img; nt.nodes.active = t
        scene.cycles.samples = samples; t = time.time(); bpy.ops.object.bake(type='EMIT' if kind is None else 'DIFFUSE', pass_filter=kind or set(), margin=4, margin_type='EXTEND', use_clear=True); px = np.empty(size * size * 4, F); img.pixels.foreach_get(px); print(kind, size, round(time.time() - t), 's', flush=True); return px.reshape(size, size, 4)[..., :3].copy()
    from scipy import ndimage
    if 'shine' in args:  # only what shines by itself, written over the picture that is there (the same model gives the same picture plan)
        shine = bake(SIZE, None, 4); old = np.asarray(Image.open(out / f'{mode}.jpg').convert('RGB')) / 255.0; x = 1 - np.exp(-.35 * shine); x = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
        x = np.where(shine.max(-1, keepdims=True) > .05, x, old); Image.fromarray((x * 255 + .5).astype(np.uint8)).save(out / f'{mode}.jpg', quality=88, optimize=True); print(mode, 'shines'); return
    col = bake(SIZE, {'COLOR'}, 6); lit = smooth_light(bake(SIZE // 2, {'DIRECT', 'INDIRECT'}, int(args[2]) if len(args) > 2 else 64)); lit = np.stack([ndimage.zoom(lit[..., q], 2, order=1) for q in range(3)], -1)
    # what shines by itself has no diffuse light: flames, dials and windows are written over it, bright ones towards white
    shine = bake(SIZE, None, 4); pic = np.where(shine.max(-1, keepdims=True) > .05, RANGE * (1 - np.exp(-.35 * shine)), col * lit); print('light', np.percentile(pic[pic.sum(-1) > 0], (50, 90, 99)).round(3)); x = np.clip(pic / RANGE, 0, 1); srgb = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
    Image.fromarray((srgb * 255 + .5).astype(np.uint8)).save(out / f'{mode}.jpg', quality=84, optimize=True)
    back = lambda n, v: (moved or {})[n](v) if callable((moved or {}).get(n)) else v - np.array((moved or {}).get(n, (0, 0, 0))); write(out / f'{mode}.glb', [(n, back(n, v), f, uv, normals(back(n, v), f) if mode in shaped else None) for n, v, f, uv in final]); print(mode, 'done in', round(time.time() - T0), 's', {p.name: p.stat().st_size // 1024 for p in out.iterdir()})
