"""Small modelling kit of the game "Şehrin Sahibi": bevelled primitives with a colour, soft shade in the corners (rays into a BVH) and a compact GLB.
Blender is only used as a library (bmesh, mathutils). x to the right, y away from the viewer, z up; one unit is the width of a field of the board."""
import json
import math
import random
import struct

import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def lin(hexa):
    h = hexa.lstrip('#')
    return tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (0, 2, 4))


class Model:
    """Collects triangles in two halves: fixed colours and `tint` (white, multiplied by the player's colour in the game)."""

    def __init__(self, name):
        self.name = name
        self.tris = []  # (three corners, three normals, colour, tint)
        self.stack = [Matrix.Identity(4)]

    # ---- where the next parts go
    def at(self, x=0, y=0, z=0, turn=0, scale=1, tilt=0, lean=0):
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(lean, 4, 'Y') @ Matrix.Scale(scale, 4)
        self.stack.append(self.stack[-1] @ m)
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.stack.pop()

    def take(self, bm, color, tint=False, smooth=0.6):
        """`smooth`: edges flatter than this many radians are rounded in the light."""
        m = self.stack[-1]
        bm.transform(m)
        if m.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update()
        c = lin(color)
        for f in bm.faces:
            if f.calc_area() < 1e-9:
                continue
            ns = []
            for v in f.verts:
                n = Vector()
                for g in v.link_faces:
                    if g is f or g.normal.angle(f.normal, 9) < smooth:
                        n += g.normal * max(g.calc_area(), 1e-7)
                ns.append(n.normalized() if n.length > 0 else f.normal)
            self.tris.append(([v.co.copy() for v in f.verts], ns, c, tint))
        bm.free()

    # ---- parts; x, y is the middle, z the foot
    def box(self, x, y, z, w, d, h, color, bevel=0.008, turn=0, tint=False, top=1.0, topy=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = (top, top if topy is None else topy) if v.co.z > 0 else (1, 1)
            v.co = Vector((v.co.x * w * k[0], v.co.y * d * k[1], (v.co.z + 0.5) * h))
        b = min(bevel, w * 0.3, d * 0.3, h * 0.3)
        if b > 0.0015:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z'))
        self.take(bm, color, tint, 0.3)

    def cyl(self, x, y, z, r, h, color, seg=16, r2=None, tint=False, turn=0, axis='z'):
        r2 = r if r2 is None else r2
        self.lathe(x, y, z, [(0, 0), (r, 0), (r2, h), (0, h)] if r2 > 0 else [(0, 0), (r, 0), (0, h)], color, seg, tint, turn, axis, 0.75 if seg > 7 else 0.1)

    def lathe(self, x, y, z, profile, color, seg=20, tint=False, turn=0, axis='z', smooth=0.75):
        bm = bmesh.new()
        rings = []
        for r, h in profile:
            rings.append([bm.verts.new((0, 0, h))] if r < 1e-5 else [bm.verts.new((r * math.cos(turn + 2 * math.pi * i / seg), r * math.sin(turn + 2 * math.pi * i / seg), h)) for i in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                vs = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
                vs = [v for k, v in enumerate(vs) if v not in vs[:k]]
                if len(vs) > 2:
                    bm.faces.new(vs)
        if axis == 'x':
            bm.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
        if axis == 'y':
            bm.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))
        bm.transform(Matrix.Translation((x, y, z)))
        self.take(bm, color, tint, smooth)

    def ball(self, x, y, z, r, color, sx=1, sy=1, sz=1, seg=14, tint=False, low=-1.0, turn=0):
        """Middle at x, y, z; `low` cuts the ball off at that height (-1 whole, 0 a dome)."""
        n = max(4, seg // 2)
        a0 = math.asin(max(-1, low))
        prof = [(math.cos(a0 + (math.pi / 2 - a0) * i / n), math.sin(a0 + (math.pi / 2 - a0) * i / n)) for i in range(n + 1)]
        if low > -1:
            prof = [(0, prof[0][1])] + prof
        with self.at(x, y, z, turn):
            self.stack[-1] = self.stack[-1] @ Matrix.Diagonal((sx * r, sy * r, sz * r, 1))
            self.lathe(0, 0, 0, prof, color, seg, tint, smooth=1.0)

    def poly(self, points, depth, color, x=0, y=0, z=0, turn=0, tint=False, bevel=0.0, flat=False):
        """An outline (x, z) standing up, `depth` thick around y; `flat`: the outline lies down (x, y) and `depth` is its height."""
        bm = bmesh.new()
        vs = [bm.verts.new((p[0], 0, -p[1] if flat else p[1])) for p in points]
        f = bm.faces.new(vs)
        out = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in out['geom']:
            if isinstance(v, bmesh.types.BMVert):
                v.co.y += depth
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].normal.angle(e.link_faces[1].normal) > 0.9], offset=bevel, segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.triangulate(bm, faces=[g for g in bm.faces if len(g.verts) > 4], ngon_method='EAR_CLIP')
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ (Matrix.Rotation(math.pi / 2, 4, 'X') if flat else Matrix.Translation((0, -depth / 2, 0))))
        self.take(bm, color, tint, 0.5)

    def gable(self, x, y, z, w, d, h, color, turn=0, tint=False):
        """A roof with its ridge along x."""
        with self.at(x, y, z, turn + math.pi / 2):
            self.poly([(-d / 2, 0), (d / 2, 0), (d / 2, 0.012), (0, h), (-d / 2, 0.012)], w, color, tint=tint)

    def hip(self, x, y, z, w, d, h, color, turn=0, tint=False, ridge=0.0):
        bm = bmesh.new()
        base = [bm.verts.new(p) for p in ((-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0))]
        a = bm.verts.new((-ridge / 2, 0, h)) if ridge > 0 else None
        b = bm.verts.new((ridge / 2, 0, h))
        a = a or b
        for f in ([base[0], base[1], b, a], [base[1], base[2], b], [base[2], base[3], a, b], [base[3], base[0], a], base[::-1]):
            vs = [v for k, v in enumerate(f) if v not in f[:k]]
            bm.faces.new(vs)
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z'))
        self.take(bm, color, tint, 0.1)

    def arch(self, x, y, z, w, h, depth, hole_w, hole_h, color, turn=0, seg=7, pointed=False, feet=0.0):
        """A wall w x h with an arched opening from the ground."""
        r = hole_w / 2
        spring = hole_h - r * (1.25 if pointed else 1)
        arc = []
        for i in range(seg + 1):
            a = math.pi * i / seg
            px = -r * math.cos(a)
            pz = r * math.sin(a) if not pointed else r * 1.25 * (1 - (abs(px) / r) ** 1.7)
            arc.append((px, spring + pz))
        self.poly([(-w / 2, feet), (-r, 0), *arc, (r, 0), (w / 2, feet), (w / 2, h), (-w / 2, h)], depth, color, x, y, z, turn)

    def tube(self, points, r, color, seg=8, tint=False, closed=False, r2=None):
        pts = [Vector(p) for p in points]
        n = len(pts)
        bm = bmesh.new()
        rings = []
        up = Vector((0, 0, 1))
        for i, p in enumerate(pts):
            t = (pts[(i + 1) % n] - pts[i - 1]) if closed else (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])
            t.normalize()
            side = t.cross(up if abs(t.z) < 0.95 else Vector((1, 0, 0))).normalized()
            other = side.cross(t)
            rr = r if r2 is None else r + (r2 - r) * i / (n - 1)
            rings.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / seg) + other * math.sin(2 * math.pi * k / seg)) * rr) for k in range(seg)])
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for k in range(seg):
                bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        if not closed:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.take(bm, color, tint, 0.9)

    def windows(self, x, y, z, w, h, cols, rows, color='#2E4766', size=0.55, turn=0, glow=None, seed=1):
        """Panes in front of a wall whose middle is at x, y (facing -y before the turn)."""
        rnd = random.Random(seed)
        with self.at(x, y, z, turn):
            for i in range(cols):
                for k in range(rows):
                    c = glow if glow and rnd.random() < 0.3 else color
                    self.box((i + 0.5) / cols * w - w / 2, 0, (k + 0.5 - size / 2) / rows * h, w / cols * size, 0.012, h / rows * size, c, 0)

    def rock(self, x, y, z, r, color, sz=1.0, seed=1, rough=0.25, sub=2):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        rnd = random.Random(seed)
        for v in bm.verts:
            v.co *= 1 + (rnd.random() - 0.5) * rough
            v.co = Vector((v.co.x * r, v.co.y * r, max(-0.02, v.co.z * r * sz)))
        bm.transform(Matrix.Translation((x, y, z)))
        self.take(bm, color, False, 0.1)

    def tree(self, x, y, z=0, s=1.0, color='#3F8F4B', kind='round'):
        self.cyl(x, y, z, 0.012 * s, 0.06 * s, '#6B4426', 5)
        if kind == 'pine':
            for k in range(3):
                self.cyl(x, y, z + (0.045 + k * 0.05) * s, (0.055 - k * 0.013) * s, 0.075 * s, color, 7, 0)
        elif kind == 'palm':
            for k in range(6):
                a = k * math.pi / 3
                self.tube([(x, y, z + 0.13 * s), (x + 0.045 * s * math.cos(a), y + 0.045 * s * math.sin(a), z + 0.15 * s), (x + 0.085 * s * math.cos(a), y + 0.085 * s * math.sin(a), z + 0.115 * s)], 0.012 * s, color, 4)
            self.cyl(x, y, z, 0.01 * s, 0.14 * s, '#8A6238', 5)
        else:
            self.ball(x, y, z + 0.095 * s, 0.055 * s, color, seg=8, sz=1.1)


def shade(model, rays=48, reach=0.45, strength=0.75, ground=True):
    """Darkens the colours where little light comes in."""
    verts, faces = [], []
    for co, _, _, _ in model.tris:
        k = len(verts)
        verts += co
        faces.append((k, k + 1, k + 2))
    if ground:
        k = len(verts)
        verts += [Vector((-9, -9, -0.001)), Vector((9, -9, -0.001)), Vector((9, 9, -0.001)), Vector((-9, 9, -0.001))]
        faces += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    tree = BVHTree.FromPolygons(verts, faces)
    rnd = random.Random(7)
    dirs = []
    while len(dirs) < rays:
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if 0.05 < v.length < 1:
            dirs.append(v.normalized())
    memo = {}
    out = []
    for co, ns, _, _ in model.tris:
        mid = (co[0] + co[1] + co[2]) / 3
        fn = (co[1] - co[0]).cross(co[2] - co[0]).normalized()
        light = []
        for p, n in zip(co, ns):
            key = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(fn.x, 1), round(fn.y, 1), round(fn.z, 1))
            if key not in memo:
                o = p.lerp(mid, 0.06) + fn * 0.004
                lost = 0.0
                for d in dirs:
                    v = (fn * 1.02 + d).normalized()
                    hit = tree.ray_cast(o, v, reach)
                    if hit[0] is not None:
                        lost += (1 - hit[3] / reach) ** 0.6
                memo[key] = 1 - strength * lost / rays
            light.append(round(memo[key] * 14) / 14)
        out.append(light)
    return out


class Glb:
    """Positions int16, normals int8, colours uint8 (KHR_mesh_quantization): 16 bytes a corner."""

    def __init__(self):
        self.bin = bytearray()
        self.views, self.acc, self.meshes, self.nodes = [], [], [], []

    def view(self, data, target, stride=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.views.append({'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data), 'target': target, **({'byteStride': stride} if stride else {})})
        self.bin += data
        return len(self.views) - 1

    def add(self, name, co, no, col):
        """Triangle soup in the game's axes (y up)."""
        co, no, col = np.asarray(co, float), np.asarray(no, float), np.asarray(col, float)
        lo, hi = co.min(0), co.max(0)
        mid, half = (lo + hi) / 2, float(max((hi - lo).max() / 2, 1e-6))
        p = np.round(np.round((co - mid) / half * 4095) / 4095 * 32767).astype(np.int16)
        n = np.round(np.round(no * 24) / 24 * 127).astype(np.int8)
        # The loader reads COLOR_0 as linear light, 8 bits.
        c = np.clip(np.round(col * 255), 0, 255).astype(np.uint8)
        rows = np.zeros(len(p), dtype=[('p', np.int16, 4), ('n', np.int8, 4), ('c', np.uint8, 4)])
        rows['p'][:, :3], rows['n'][:, :3], rows['c'][:, :3] = p, n, c
        rows['c'][:, 3] = 255
        uniq, idx = np.unique(rows, return_inverse=True)
        small = len(uniq) < 65536
        v = self.view(uniq.tobytes(), 34962, 16)
        i = self.view(idx.reshape(-1).astype(np.uint16 if small else np.uint32).tobytes(), 34963)
        base = len(self.acc)
        self.acc += [
            {'bufferView': v, 'byteOffset': 0, 'componentType': 5122, 'normalized': True, 'count': len(uniq), 'type': 'VEC3', 'min': [int(x) / 32767 for x in p.min(0)], 'max': [int(x) / 32767 for x in p.max(0)]},
            {'bufferView': v, 'byteOffset': 8, 'componentType': 5120, 'normalized': True, 'count': len(uniq), 'type': 'VEC3'},
            {'bufferView': v, 'byteOffset': 12, 'componentType': 5121, 'normalized': True, 'count': len(uniq), 'type': 'VEC4'},
            {'bufferView': i, 'componentType': 5123 if small else 5125, 'count': len(idx), 'type': 'SCALAR'},
        ]
        self.meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': base, 'NORMAL': base + 1, 'COLOR_0': base + 2}, 'indices': base + 3, 'material': 0}]})
        self.nodes.append({'name': name, 'mesh': len(self.meshes) - 1, 'translation': [round(float(x), 5) for x in mid], 'scale': [round(half, 6)] * 3})
        return len(idx) // 3

    def model(self, m, **kw):
        light = shade(m, **kw)
        done = {}
        for tint in (False, True):
            co, no, col = [], [], []
            for (c, n, color, t), l in zip(m.tris, light):
                if t != tint:
                    continue
                for k in range(3):
                    co.append((c[k].x, c[k].z, -c[k].y))
                    no.append((n[k].x, n[k].z, -n[k].y))
                    col.append([x * l[k] for x in color])
            if co:
                done['tint' if tint else 'fixed'] = self.add(m.name + ('_tint' if tint else ''), co, no, col)
        return done

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        doc = {
            'asset': {'version': '2.0', 'generator': 'tools/games/estate'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
            'scene': 0, 'scenes': [{'nodes': list(range(len(self.nodes)))}], 'nodes': self.nodes, 'meshes': self.meshes, 'materials': [{'name': 'paint', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.6}}],
            'accessors': self.acc, 'bufferViews': self.views, 'buffers': [{'byteLength': len(self.bin)}],
        }
        j = json.dumps(doc, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(self.bin)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(self.bin), 0x004E4942) + self.bin)
