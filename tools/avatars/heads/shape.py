"""The shape of each head: the owner's full-resolution sculpt, for a face model bent to that face, with eyes and lips raised where they are painted."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
import face_map as fm  # noqa: E402
from geo import *  # noqa: E402,F403

AV = fm.AVATARS
SEXES = ('male', 'female')
MODELS = {s: [p.stem for p in sorted((HERE / 'patches').glob(f'{s}_*.glb'))] for s in SEXES}
# the cut between head and body: height at z = 0 and its slope (higher at the back of the neck)
CUT = {'male': (1.627, -0.42), 'female': (1.615, -0.36)}
CENTRE = np.array([0, 1.715, -0.02])
N512 = 512
PX = 0.22 / N512
COL = (np.arange(N512) + 0.5) * PX - 0.11
ROW = 1.875 - (np.arange(N512) + 0.5) * PX
XX, YY = np.meshgrid(COL, ROW)
blur = ndimage.gaussian_filter


def above_cut(P, sex, low=0.0):
    a, b = CUT[sex]
    return P[:, 1] - (a + b * P[:, 2]) + low


def load_source(path, sex, weld_it=True):
    """The Meshy sculpt moved onto the app's body (the same model before its reduction: a rigid move and a scale near 1)."""
    m = trimesh.load(path, force='mesh', process=False)
    V, F = np.asarray(m.vertices, float), np.asarray(m.faces)
    pos = fm.load_body(sex)[0]
    h = pos[pos[:, 1] > 1.55]
    V = V - [0, V[:, 1].min(), 0]
    o = np.array([0, 1.7, 0])
    for _ in range(25):
        P = V[F].mean(1)
        _, i = cKDTree(P).query(h)
        n = unit(np.cross(V[F[i, 1]] - V[F[i, 0]], V[F[i, 2]] - V[F[i, 0]]))
        r = ((h - P[i]) * n).sum(1)
        k = abs(r) < np.quantile(abs(r), 0.9)
        q = np.linalg.lstsq(np.c_[n, n * (P[i] - o)][k], r[k], rcond=None)[0]
        V = (V - o) * (1 + q[3:]) + o + q[:3]
    print(f'{sex}: source {len(F)} triangles, {np.quantile(abs(r), 0.5) * 1e3:.2f} mm from the app body (median)')
    if not weld_it:
        return V, F
    P, F, _ = weld(V, F)
    return P, F


def crop(P, F, sex):
    F = F[above_cut(P[F].mean(1), sex, 0.03) > 0]
    comp = max(trimesh.graph.connected_components(trimesh.graph.face_adjacency(F), nodes=np.arange(len(F))), key=len)
    return compact(P, F[comp])


def picture(name):
    return np.asarray(Image.open(AV / name).convert('RGB')).astype(float)


def lid_curves(x):
    """The two lids of each painted eye ([right, left], x from the left to the right of the picture) as smooth curves through its corners: (x of the
    corners, their y, the upper and the lower curve's factors). The lids are marked by hand (lids.json: millimetres from the middle and above
    1.700 m): the lashes are as dark as the top of the iris, so a guess from the colours ran through the skin or the iris."""
    marks = json.loads((HERE / 'lids.json').read_text())[x]
    out = []
    for side, s in (('right', -1), ('left', 1)):
        m = marks[side]
        ends = [m['outer'], m['inner']][::s * -1]
        (x0, y0), (x1, y1) = [(s * a / 1000, 1.7 + b / 1000) for a, b in ends]
        lid = {'x': [x0, x1], 'y': [y0, y1]}
        for which in ('upper', 'lower'):
            q = np.array(m[which]) / 1000 * [s, 1] + [0, 1.7]
            t = (q[:, 0] - x0) / (x1 - x0)
            B = np.sin(np.pi * t)[:, None] * (t - 0.5)[:, None] ** np.arange(4)
            f, *_ = np.linalg.lstsq(B, q[:, 1] - (y0 + (y1 - y0) * t), rcond=None)
            lid[which] = [float(v) for v in f]
        out.append(lid)
    return out


def lid_y(lid, x, which):
    """Height of a lid at x (outside the corners: the corner's height)."""
    t = np.clip((x - lid['x'][0]) / (lid['x'][1] - lid['x'][0]), 0, 1)
    s = t - 0.5
    a, b, c, d = lid[which]
    return lid['y'][0] + (lid['y'][1] - lid['y'][0]) * t + np.sin(np.pi * t) * (a + s * (b + s * (c + s * d)))


def eye_openings(x, big=1):
    """Between the lids, the whole painted eye, the iris and the mask of the face view; and the lids as curves."""
    mask = np.asarray(Image.open(HERE / 'masks' / f'{x}.png').convert('RGB')).astype(float) / 255
    eye = (mask[:, :, 2] > 0.3) & (YY > 1.72)
    iris = (mask[:, :, 0] > 0.5) & (YY > 1.72)
    rgb = np.asarray(Image.open(HERE / 'pictures' / f'{x}.jpg').convert('RGB').resize((N512, N512), Image.LANCZOS)).astype(float)
    white = eye & ((rgb.max(2) - rgb.min(2)) / np.maximum(rgb.max(2), 1) < 0.2) & (rgb.min(2) > 150)
    lids = lid_curves(x)
    out = np.zeros_like(eye)
    for lid in lids:
        across = (XX > lid['x'][0]) & (XX < lid['x'][1]) & (YY < lid_y(lid, XX, 'upper'))
        low = lid_y(lid, XX, 'lower')
        # the round end of the lower lid at the nose: the white the curve leaves out
        out |= across & ((YY > low) | (white & (YY > low - 0.002)))
    return out, eye, iris, mask, lids


def at(pic, P):
    """A picture of the face view read at the points' x and y."""
    return ndimage.map_coordinates(pic, [(1.875 - P[:, 1]) / PX - 0.5, (P[:, 0] + 0.11) / PX - 0.5], order=1, mode='nearest')


def load_patch(x):
    """The face model made with tools/avatars/faces: the smooth surface it approximates."""
    doc, bin_ = fm.ba.read_glb(HERE / 'patches' / f'{x}.glb')
    prim = doc['meshes'][0]['primitives'][0]
    Q = np.frombuffer(fm.ba.accessor_raw(doc, bin_, prim['attributes']['POSITION']), '<f4').reshape(-1, 3).astype(float)
    F = np.frombuffer(fm.ba.accessor_raw(doc, bin_, prim['indices']), '<u2').reshape(-1, 3).astype(int)
    P, F, _ = weld(Q, F, 1e-6)
    return P, F


def eye_frame(op):
    """Middle, half width and half height of each opening (metres)."""
    out = []
    for s in (-1, 1):
        r, c = np.where(op & (XX * s > 0))
        out.append((COL[[c.min(), c.max()]].mean(), ROW[[r.min(), r.max()]].mean(), np.ptp(COL[c]) / 2, np.ptp(ROW[r]) / 2))
    return out


def raise_eyes(P, F, op, eye, strength=1.0):
    """Lids and eyeballs under painted eyes: the ball swells a little inside the opening, sits behind the lids' rims, and the upper lid has its fold."""
    N = normals(P, F)
    front = (P[:, 2] > 0) & (N[:, 2] > 0.15)
    inside = ndimage.distance_transform_edt(op) * PX
    outside = ndimage.distance_transform_edt(~op) * PX
    upper = np.zeros((N512, N512))
    for cx, cy, w, h in eye_frame(op):
        near = np.abs(XX - cx) < w + 0.012
        upper = np.where(near, sm(-0.3 * h, 0.5 * h, YY - cy), upper)
    ball = np.zeros((N512, N512))
    for cx, cy, w, h in eye_frame(op):
        e = np.clip(1 - ((XX - cx) / (w * 1.15)) ** 2 - ((YY - cy) / (max(h, 0.55 * w) * 1.35)) ** 2, 0, 1)
        ball = np.maximum(ball, np.sqrt(e) * (abs(XX - cx) < w + 0.004))
    depth = np.where(op, -0.0014 * sm(0, 0.0012, inside) + 0.0016 * ball * sm(0, 0.004, inside), 0)
    rim = np.where(op, 0, np.exp(-(outside / 0.0022) ** 2)) * (0.45 + 0.75 * upper) * 0.0011
    lid = np.where(op, 0, np.exp(-((outside - 0.0032) / 0.0020) ** 2)) * upper * 0.0007
    fold = -np.where(op, 0, np.exp(-((outside - 0.0068) / 0.0013) ** 2)) * upper * 0.0007
    h = blur(depth + rim + lid + fold, 0.9)
    P = P.copy()
    P[front] += (at(h, P[front]) * strength)[:, None] * unit(np.c_[N[front, 0] * 0.5, N[front, 1] * 0.3, N[front, 2]])
    return P


def raise_lips(P, F, mask, my, amount):
    """The painted lips as two soft rolls that meet in the line of the mouth."""
    N = normals(P, F)
    lips = blur(((mask[:, :, 0] > 0.5) & (YY < 1.72)).astype(float), 1.5) > 0.5
    ins = ndimage.distance_transform_edt(lips) * PX
    h = blur(np.sqrt(np.clip(ins / 0.0045, 0, 1)) * lips, 2.0) * amount
    front = (P[:, 2] > 0.02) & (N[:, 2] > 0.1) & (P[:, 1] < 1.72)
    P = P.copy()
    P[front] += at(h, P[front])[:, None] * N[front]
    return P


def ears_of(P, F):
    """The points of the ears: what stands off the evened head at its sides; and the sides."""
    Q = diffuse(P, F, P, 0.03)
    off = ((P - Q) * normals(Q, F)).sum(1)
    side = (abs(P[:, 0]) > 0.055) & (P[:, 1] > 1.69) & (P[:, 1] < 1.83) & (P[:, 2] > -0.11) & (P[:, 2] < 0.05)
    return side & (off > 0.0022) & (abs(P[:, 0]) > 0.075), side


def round_the_ears(P, F):
    """The sculpt has small creases where the ears grow out of the head: the skin there is evened, the ears keep their form."""
    ear, side = ears_of(P, F)
    zone = side & (cKDTree(P[ear]).query(P)[0] < 0.034) & ~ear & (P[:, 1] > 1.70)
    return diffuse(P, F, P, 0.012, zone)


def head_of(x, src):
    """The dense head of a body ('male') or a face model ('male_soft')."""
    sex = x.split('_')[0]
    P, F = src
    P = round_the_ears(P, F)
    op, eye, iris, mask, lids = eye_openings(x)
    if x == 'female':
        # the brows are only painted: their ridge goes
        zone = (at(blur(ndimage.binary_dilation(mask[:, :, 1] > 0.3, iterations=11).astype(float), 2), P) > 0.5) & (P[:, 2] > 0) & (at(blur(ndimage.binary_dilation(op, iterations=9).astype(float), 2), P) < 0.5)
        P = diffuse(P, F, P, 0.04, zone)
        P = diffuse(P, F, P, 0.004, grow(F, len(P), zone, 2))
    if '_' in x:
        # the sculpt's own eyes and brows (made for the first face) go: a smooth ground for the new ones
        own = eye_openings(sex)[1]
        man = sex == 'male'  # his brow bone is part of the sculpt and stays
        zone = (at(blur(ndimage.binary_dilation(own if man else own | (eye_openings(sex)[3][:, :, 1] > 0.24), iterations=5 if man else 14).astype(float), 3), P) > 0.5) & (P[:, 2] > 0.0) & (P[:, 1] > 1.727) & (abs(P[:, 0]) > 0.012)
        P = diffuse(P, F, P, 0.025 if man else 0.05, zone)
        P = diffuse(P, F, P, 0.004, grow(F, len(P), zone, 4))
        # bend the sculpt to the face model: only the slow part of the difference, so nose, lips and ears keep the sculpt's fine form
        QP, QF = load_patch(x)
        QN = normals(QP, QF)
        T = mesh(QP, QF)
        U = unit(P - CENTRE)
        r, tri, ba = outer_hit(T, CENTRE, U)
        flat = CENTRE + U * r[:, None]
        cor, cn = QP[QF[tri]], QN[QF[tri]]
        proj = flat[:, None] - ((flat[:, None] - cor) * cn).sum(2, keepdims=True) * cn
        curved = flat * 0.35 + (proj * ba[:, :, None]).sum(1) * 0.65
        r = np.where(r > 0, ((curved - CENTRE) * U).sum(1), -1)
        d = r - np.linalg.norm(P - CENTRE, axis=1)
        ok = (r > 0) & (abs(d) < 0.022)
        B = QP[border(QF)]
        w = sm(0.004, 0.026, cKDTree(B).query(P)[0]) * ok
        nose = np.exp(-(P[:, 0] / 0.020) ** 2 - ((P[:, 1] - 1.712) / 0.016) ** 2)
        D = diffuse(P, F, np.where(ok, d, 0) * w, 0.0045 + 0.004 * nose)
        P = P + U * D[:, None]
        P = diffuse(P, F, P, 0.0012)
    # finer triangles where eyes and mouth are
    ez = blur(ndimage.binary_dilation(eye, iterations=12).astype(float), 2)
    lz = blur(ndimage.binary_dilation((mask[:, :, 2] > 0.3) & (YY < 1.72), iterations=8).astype(float), 2)
    fine = lambda m, l: ((l > 0.0013) & (at(ez, m) > 0.5) & (m[:, 2] > 0)) | ((l > 0.0016) & (at(lz, m) > 0.5) & (m[:, 2] > 0.02))
    P, F, _ = split(P, F, fine, rounds=4)
    if '_' in x:
        P = raise_eyes(P, F, op, eye)
        P = raise_lips(P, F, mask, 1.683, 0.0007 if sex == 'male' else 0.0010)
    return P, F, op, mask, lids


def write_clay(path, P, F, C=None):
    m = trimesh.Trimesh(P, F, process=False, vertex_normals=normals(P, F))
    if C is not None:
        m.visual.vertex_colors = C
    m.export(path)


if __name__ == '__main__':
    out = Path(sys.argv[3])
    for sex, src in zip(SEXES, sys.argv[1:3]):
        S = crop(*load_source(src, sex), sex)
        for x in [sex, *MODELS[sex]]:
            P, F, *_ = head_of(x, S)
            print(x, len(F))
            write_clay(out / f'{x}.glb', P, F)
