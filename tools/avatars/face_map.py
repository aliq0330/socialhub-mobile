#!/usr/bin/env python3
"""Bakes the face of each avatar for the face settings of the creator (eyes, brows, mouth, their colours).

The Meshy bodies have no eyeballs or brow geometry: eyes, brows and lips are painted on the body picture, spread over a
fragmented UV atlas. So the app does not move them in the atlas; it looks them up in a front view of the face instead:

  assets/avatars/<sex>_face.jpg       the face seen straight from the front (orthographic), baked from the body picture
  assets/avatars/<sex>_face_skin.jpg  the same view with the features painted out (the bare skin under them)
  assets/avatars/<sex>_face_mask.png  soft masks in the same view: blue = each eye's layer (an ellipse holding the eye, its
                                      lashes and lid crease) and the mouth's, green = the brow hairs, red = the iris inside
                                      the eyes and the lips inside the mouth (painted lips, or the usual lip shape round a
                                      mouth drawn as a line)
  src/features/avatar/creator3d/engine/faceLandmarks.ts
                                      where that view is on the body (metres, rest pose of the 1.9 m model) and where the
                                      eyes, brows, mouth, nose, chin and jaw are

The body shader (runtime/faceLook.ts) moves, scales and turns the painted features by reading this view at warped points,
and recolours them with the masks; the face shape (width, jaw, chin, nose, cheeks) is moved as geometry (morph targets
made from the landmarks when the avatar loads).

Run from the repository root:  python3 tools/avatars/face_map.py
Needs numpy, Pillow and scipy.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_avatars as ba  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
AVATARS = ROOT / 'assets' / 'avatars'
LANDMARKS_TS = ROOT / 'src' / 'features' / 'avatar' / 'creator3d' / 'engine' / 'faceLandmarks.ts'
SIZE = 512  # pixels of the baked view (square)
SPAN = 0.22  # metres the view covers, both ways


def accessor(doc, bin_, index):
    a = doc['accessors'][index]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(ba.accessor_raw(doc, bin_, index), dtype=dt).reshape(a['count'], n)


def load_body(sex):
    doc, bin_ = ba.read_glb(AVATARS / f'{sex}.glb')
    prim = doc['meshes'][0]['primitives'][0]
    att = prim['attributes']
    pos = accessor(doc, bin_, att['POSITION']).astype(np.float64)
    nor = accessor(doc, bin_, att['NORMAL']).astype(np.float64)
    uv = accessor(doc, bin_, att['TEXCOORD_0']).astype(np.float64)
    idx = accessor(doc, bin_, prim['indices']).reshape(-1, 3).astype(np.int64)
    picture = np.asarray(Image.open(AVATARS / f'{sex}_base.jpg').convert('RGB')).astype(np.float64)
    return pos, nor, uv, idx, picture


def head_box(pos, nor):
    """The centre of the face view: the middle of the head at eye height, a little in front."""
    head = pos[(pos[:, 1] > 1.6) & (np.abs(pos[:, 0]) < 0.15)]
    top = head[:, 1].max()
    front = head[head[:, 2] > np.percentile(head[:, 2], 80)]
    cx = 0.0
    cy = top - 0.135
    return cx, cy, head


def bake(pos, nor, uv, idx, picture, cx, cy):
    """Orthographic front view (looking down -z) of the front-facing triangles, nearest surface wins."""
    x0, y1 = cx - SPAN / 2, cy + SPAN / 2
    px = SPAN / SIZE
    colour = np.zeros((SIZE, SIZE, 3))
    depth = np.full((SIZE, SIZE), -np.inf)
    rest = np.zeros((SIZE, SIZE, 3))  # the surface point (x, y, z) and its normal z, for the masks and the landmarks
    nz_img = np.zeros((SIZE, SIZE))
    h, w = picture.shape[:2]
    fn = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]])
    keep = (fn[:, 2] > 0) & (pos[idx].max(1)[:, 1] > cy - SPAN / 2) & (pos[idx].min(1)[:, 1] < cy + SPAN / 2) & (np.abs(pos[idx][:, :, 0]).min(1) < SPAN / 2) & (pos[idx][:, :, 2].mean(1) > -0.02)
    for t in np.where(keep)[0]:
        a, b, c = pos[idx[t]]
        # pixel coordinates (column, row) of the corners
        P = np.array([[(v[0] - x0) / px, (y1 - v[1]) / px] for v in (a, b, c)])
        lo = np.floor(P.min(0)).astype(int)
        hi = np.ceil(P.max(0)).astype(int)
        lo = np.clip(lo, 0, SIZE - 1)
        hi = np.clip(hi, 0, SIZE - 1)
        if (hi < lo).any():
            continue
        xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
        d = (P[1, 0] - P[0, 0]) * (P[2, 1] - P[0, 1]) - (P[2, 0] - P[0, 0]) * (P[1, 1] - P[0, 1])
        if abs(d) < 1e-12:
            continue
        l1 = ((xs - P[0, 0]) * (P[2, 1] - P[0, 1]) - (P[2, 0] - P[0, 0]) * (ys - P[0, 1])) / d
        l2 = ((P[1, 0] - P[0, 0]) * (ys - P[0, 1]) - (xs - P[0, 0]) * (P[1, 1] - P[0, 1])) / d
        l0 = 1 - l1 - l2
        inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        if not inside.any():
            continue
        z = l0 * a[2] + l1 * b[2] + l2 * c[2]
        rr = (ys - 0.5).astype(int)
        cc = (xs - 0.5).astype(int)
        better = inside & (z > depth[rr, cc])
        if not better.any():
            continue
        r, cl = rr[better], cc[better]
        L = np.stack([l0[better], l1[better], l2[better]], 1)
        tuv = L @ uv[idx[t]]
        # bilinear look-up in the body picture (glTF UVs: origin top-left)
        fx = np.clip(tuv[:, 0] * w - 0.5, 0, w - 1.001)
        fy = np.clip(tuv[:, 1] * h - 0.5, 0, h - 1.001)
        ix, iy = fx.astype(int), fy.astype(int)
        ax, ay = (fx - ix)[:, None], (fy - iy)[:, None]
        col = (picture[iy, ix] * (1 - ax) * (1 - ay) + picture[iy, ix + 1] * ax * (1 - ay) + picture[iy + 1, ix] * (1 - ax) * ay + picture[iy + 1, ix + 1] * ax * ay)
        colour[r, cl] = col
        depth[r, cl] = z[better]
        rest[r, cl] = L @ pos[idx[t]]
        n = L @ nor[idx[t]]
        nz_img[r, cl] = n[:, 2] / np.maximum(np.linalg.norm(n, axis=1), 1e-9)
    covered = np.isfinite(depth)
    return colour, covered, rest, nz_img


def to_metres(col, row, cx, cy):
    px = SPAN / SIZE
    return cx - SPAN / 2 + (col + 0.5) * px, cy + SPAN / 2 - (row + 0.5) * px


def features(colour, covered):
    """The painted features as pixel masks: brows and eyes (left and right of the picture), the mouth."""
    skin = np.median(colour[covered][colour[covered].sum(1) > 500], 0)
    dist = np.linalg.norm(colour - skin, axis=2) * covered
    lab, n = ndimage.label(dist > 40)
    parts = []
    for i in range(1, n + 1):
        m = lab == i
        if m.sum() < 400:
            continue
        rows, cols = np.where(m)
        parts.append({'mask': m, 'row': rows.mean(), 'col': cols.mean(), 'top': rows.min(), 'bottom': rows.max(), 'left': cols.min(), 'right': cols.max()})
    # the four parts round the eyes: the upper pair are the brows, the lower pair the eyes
    upper = sorted(parts, key=lambda p: p['row'])[:4]
    brows = sorted(sorted(upper, key=lambda p: p['row'])[:2], key=lambda p: p['col'])
    eyes = sorted(sorted(upper, key=lambda p: p['row'])[2:], key=lambda p: p['col'])
    assert all(abs(b['col'] - e['col']) < 60 and b['row'] < e['row'] for b, e in zip(brows, eyes)), 'brows and eyes not found'
    # the mouth: the darker line (or painted lips) in the middle below the eyes
    eye_row = np.mean([e['row'] for e in eyes])
    rows = np.arange(SIZE)[:, None] * np.ones((1, SIZE))
    cols = np.ones((SIZE, 1)) * np.arange(SIZE)[None, :]
    low = (rows > eye_row + 120) & (np.abs(cols - SIZE / 2) < 70) & covered
    mouth_lab, mn = ndimage.label(low & (dist > 18))
    sizes = ndimage.sum(np.ones_like(dist), mouth_lab, range(1, mn + 1))
    mouth = mouth_lab == (int(np.argmax(sizes)) + 1)
    mr, mc = np.where(mouth)
    return skin, dist, brows, eyes, {'row': float(mr.mean()), 'left': int(mc.min()), 'right': int(mc.max()), 'top': int(mr.min()), 'bottom': int(mr.max())}


def soft(mask, grow=1, blur=1.5):
    m = ndimage.binary_dilation(mask, iterations=grow) if grow else mask
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur)))


def iris_of(colour, eye):
    """The iris: the coloured disc inside the eye (not the black liner and lashes, not the white)."""
    m = eye['mask']
    filled = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
    c = colour
    lum = c @ [0.299, 0.587, 0.114]
    mx, mn = c.max(2), c.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    coloured = filled & m & (lum > 30) & (lum < 160) & (sat > 0.3) & (c[:, :, 0] > c[:, :, 1] * 1.25)
    # the liner round the eye is thin and joins the iris: an erosion cuts it off, the thick iris survives
    thick = ndimage.binary_erosion(coloured, iterations=3)
    lab, n = ndimage.label(thick)
    sizes = ndimage.sum(thick, lab, range(1, n + 1))
    core = ndimage.binary_dilation(lab == (int(np.argmax(sizes)) + 1), iterations=3) & coloured
    rows, cols = np.where(core)
    # the middle of the iris's extent (its pupil is dark and its highlight white, so the coloured pixels' mean is off-centre);
    # its width sets the size: the lids crop its height, not its width
    c_lo, c_hi = np.percentile(cols, 2), np.percentile(cols, 98)
    r_lo, r_hi = np.percentile(rows, 2), np.percentile(rows, 98)
    c0 = (c_lo + c_hi) / 2
    r0 = max((r_lo + r_hi) / 2, r_hi - (c_hi - c_lo) / 2)  # the lower lid crops less: centre from the bottom when cropped
    radius = (c_hi - c_lo) / 2 + 2.5
    rr, cc = np.mgrid[0:SIZE, 0:SIZE]
    disc = np.clip(radius + 0.5 - np.hypot(rr - r0, cc - c0), 0, 1)
    # the eyelids cover the top and bottom of the disc: keep it inside the eye opening
    disc *= filled
    return disc, float(r0), float(c0), float(radius), float((c[core] @ [0.299, 0.587, 0.114]).mean())


def node_matrix(n):
    m = np.eye(4)
    if 'matrix' in n:
        return np.array(n['matrix']).reshape(4, 4).T
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m[:3, :3] = r * np.array(n.get('scale', [1, 1, 1]))
    m[:3, 3] = n.get('translation', [0, 0, 0])
    return m


def head_joint_y(sex):
    """Height of the head joint in the rest pose (the app finds the face from this joint in any pose)."""
    doc, _ = ba.read_glb(AVATARS / f'{sex}.glb')
    parent = {c: i for i, n in enumerate(doc['nodes']) for c in n.get('children', [])}
    i = next(k for k, n in enumerate(doc['nodes']) if n['name'].endswith('Head'))
    m = node_matrix(doc['nodes'][i])
    while i in parent:
        i = parent[i]
        m = node_matrix(doc['nodes'][i]) @ m
    return float(m[1, 3])


def geometry_landmarks(pos, nor, mouth_y, eye_y):
    """Nose tip, chin, jaw and the head's centre from the mesh (rest pose)."""
    mid = np.abs(pos[:, 0]) < 0.012
    nose_zone = mid & (pos[:, 1] < eye_y - 0.01) & (pos[:, 1] > mouth_y + 0.005)
    nose = pos[nose_zone][np.argmax(pos[nose_zone][:, 2])]
    chin_zone = mid & (pos[:, 1] < mouth_y - 0.01) & (pos[:, 1] > mouth_y - 0.08) & (nor[:, 2] > 0.2)
    chin_pts = pos[chin_zone]
    chin = chin_pts[np.argmax(chin_pts[:, 2] - 0.6 * (chin_pts[:, 1] - mouth_y))]
    chin_bottom = float(chin_pts[:, 1].min())
    head = pos[(pos[:, 1] > eye_y - 0.01) & (pos[:, 1] < eye_y + 0.01) & (np.abs(pos[:, 0]) < 0.12)]
    centre_z = float((head[:, 2].max() + head[:, 2].min()) / 2)
    half_width = float(np.abs(head[:, 0]).max())
    jaw_rows = pos[(np.abs(pos[:, 1] - (mouth_y - 0.015)) < 0.006) & (pos[:, 2] > centre_z)]
    jaw_half = float(np.abs(jaw_rows[:, 0]).max())
    return nose, chin, chin_bottom, centre_z, half_width, jaw_half


def own_region(mask, grow_r=1.25, grow_c=1.12):
    """An ellipse round a feature's pixels (its middle, a little larger than its extent)."""
    rows, cols = np.where(mask)
    r0, c0 = (rows.min() + rows.max()) / 2, (cols.min() + cols.max()) / 2
    hr, hc = (rows.max() - rows.min() + 1) / 2 * grow_r + 2, (cols.max() - cols.min() + 1) / 2 * grow_c + 2
    rr, cc = np.mgrid[0:SIZE, 0:SIZE]
    return ((rr - r0) / hr) ** 2 + ((cc - c0) / hc) ** 2 <= 1, r0, c0, hr, hc


def inpaint(colour, hole, rounds=600):
    """Skin where the features were: each hole pixel becomes the mean of its neighbours until it settles (a smooth fill)."""
    out = colour.copy()
    known = ~hole
    # start from the nearest skin colour, then relax
    _, (ri, ci) = ndimage.distance_transform_edt(hole, return_indices=True)
    out[hole] = colour[ri, ci][hole]
    k = np.array([[0, 1, 0], [1, 0, 1], [0, 1, 0]]) / 4
    for _ in range(rounds):
        for ch in range(3):
            avg = ndimage.convolve(out[:, :, ch], k, mode='nearest')
            out[:, :, ch] = np.where(known, out[:, :, ch], avg)
    return out


def run(sex):
    pos, nor, uv, idx, picture = load_body(sex)
    cx, cy, head = head_box(pos, nor)
    colour, covered, rest, nz = bake(pos, nor, uv, idx, picture, cx, cy)
    skin, dist, brows, eyes, mouth = features(colour, covered)
    px = SPAN / SIZE
    rr, cc = np.mgrid[0:SIZE, 0:SIZE]

    def ellipse(mask, grow_r, grow_c):
        _, r0, c0, hr, hc = own_region(mask, grow_r, grow_c)
        return np.hypot((rr - r0) / hr, (cc - c0) / hc), r0, c0, hr, hc

    # each eye and each brow owns an ellipse round its painted pixels; the eye's holds the lashes and the lid crease above it,
    # so they all move together (left behind, a crease showed as a faint line when the eye moved). Where an eye's and a brow's
    # ellipses meet, a pixel goes to the nearer one (in ellipse units); their own painted pixels always stay theirs.
    eye_parts, brow_parts, eye_lm, brow_lm = [], [], [], []
    for e, b in zip(eyes, brows):
        ed, er0, ec0, ehr, ehc = ellipse(e['mask'], 1.55, 1.22)
        bd, br0, bc0, bhr, bhc = ellipse(b['mask'], 1.7, 1.12)
        eye_own = ndimage.binary_fill_holes(ndimage.binary_closing(e['mask'], iterations=3))
        brow_own = ndimage.binary_dilation(b['mask'], iterations=2) & ~eye_own
        eye_part = ((ed <= 1) & ~((bd <= 1) & (bd < ed)) & ~brow_own) | eye_own
        brow_part = (bd <= 1) & ~eye_part
        eye_parts.append(eye_part)
        brow_parts.append(brow_part)
        x, y = to_metres(ec0, er0, cx, cy)
        eye_lm.append({'x': x, 'y': y, 'halfWidth': (ehc + 3) * px, 'halfHeight': (ehr + 3) * px})
        x, y = to_metres(bc0, br0, cx, cy)
        brow_lm.append({'x': x, 'y': y, 'halfWidth': (bhc + 3) * px, 'halfHeight': (bhr + 3) * px})
    eye_mask = eye_parts[0] | eye_parts[1]
    brow_area = brow_parts[0] | brow_parts[1]
    # a brow's layer is its hairs only (as much as they differ from the skin): lowered, it must not lay skin over the eye
    near_hairs = ndimage.binary_dilation(brows[0]['mask'] | brows[1]['mask'], iterations=6)
    brow_alpha = brow_area * near_hairs * np.clip((dist - 6) / 14, 0, 1)
    brow_mask = brow_alpha > 0.5

    # the irises: one size for both eyes
    found = [iris_of(colour, e) for e in eyes]
    shared = max(f[3] for f in found)
    iris = np.zeros((SIZE, SIZE))
    for (disc, r0, c0, radius, lum) in found:
        iris = np.maximum(iris, np.clip(shared + 0.5 - np.hypot(rr - r0, cc - c0), 0, 1) * eye_mask)
    for lm_, f in zip(eye_lm, found):
        lm_['iris'] = shared * px
    iris_lum = [f[4] for f in found]

    # the mouth: the lips or the line, and the soft shading round it
    mouth_row = mouth['row']
    mouth_c = SIZE / 2 - 0.5
    mouth_half_c = max(mouth['right'] - SIZE / 2 + 0.5, SIZE / 2 - 0.5 - mouth['left'])
    mouth_half_r = max((mouth['bottom'] - mouth['top'] + 1) / 2, 4)
    mouth_region = ((rr - mouth_row) / (mouth_half_r * 1.8 + 3)) ** 2 + ((cc - mouth_c) / (mouth_half_c * 1.12 + 3)) ** 2 <= 1
    # the lips (for a lip colour): painted lips where there are any, else (a mouth drawn as a line) the usual shape round the line
    painted = ndimage.binary_fill_holes(ndimage.binary_closing(mouth_region & (dist > 14), iterations=2))
    centre_cols = np.abs(cc - mouth_c) < mouth_half_c * 0.15
    painted_height = (painted & centre_cols).sum(0)[np.abs(np.arange(SIZE) - mouth_c) < mouth_half_c * 0.15].mean()
    if painted_height > 0.3 * mouth_half_c:
        lab, n = ndimage.label(painted)
        lips = lab == (int(np.argmax(ndimage.sum(painted, lab, range(1, n + 1)))) + 1)  # no stray specks
        lip_kind = 'painted'
    else:
        xn = (cc - mouth_c) / mouth_half_c
        inside = np.clip(1 - xn ** 2, 0, 1)
        upper = 0.17 * mouth_half_c * inside ** 0.7 * (1 - 0.18 * np.exp(-(xn / 0.15) ** 2))
        lower = 0.27 * mouth_half_c * inside ** 0.55
        lips = (mouth_row - rr <= upper) & (rr - mouth_row <= lower) & (np.abs(xn) < 1)
        lip_kind = 'shaped round the line'
    # an even outline (the painted edge is ragged in places), then a soft edge
    lips = np.asarray(Image.fromarray((lips * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.0))) > 127
    lip_soft = soft(lips, 0, 1.6) / 255
    lips_rows = np.where(lips.any(1))[0]
    mouth_half_r_px = max(mouth_half_r * 1.8 + 3, np.abs(lips_rows - mouth_row).max() + 4)
    mouth_mask = (mouth_region & (dist > 12)) | lips
    mouth_mask = ndimage.binary_closing(mouth_mask, iterations=2)

    lum_all = colour @ [0.299, 0.587, 0.114]
    brow_lum = float(lum_all[brow_mask].mean())
    lip_lum = float((lum_all * lip_soft).sum() / lip_soft.sum())
    _, mouth_y = to_metres(SIZE / 2, mouth_row, cx, cy)
    eye_y = float(np.mean([e['y'] for e in eye_lm]))
    nose, chin, chin_bottom, centre_z, half_width, jaw_half = geometry_landmarks(pos, nor, mouth_y, eye_y)

    # the face picture: uncovered pixels take the colour of the nearest covered one (bilinear look-ups at the edge stay clean)
    _, (ri, ci) = ndimage.distance_transform_edt(~covered, return_indices=True)
    filled = colour[ri, ci]
    features_all = brow_area | eye_mask | mouth_mask
    skin_only = inpaint(filled, ndimage.binary_dilation(features_all, iterations=3))
    face_jpg = AVATARS / f'{sex}_face.jpg'
    skin_jpg = AVATARS / f'{sex}_face_skin.jpg'
    Image.fromarray(filled.clip(0, 255).round().astype(np.uint8)).save(face_jpg, 'JPEG', quality=92, optimize=True)
    Image.fromarray(skin_only.clip(0, 255).round().astype(np.uint8)).save(skin_jpg, 'JPEG', quality=90, optimize=True)
    mask = np.zeros((SIZE, SIZE, 3), np.uint8)
    # red: the iris inside the eyes, the lips inside the mouth (the shader reads it per feature, they never meet)
    mask[:, :, 0] = (np.maximum(iris, lip_soft) * 255).round().astype(np.uint8)
    brow_soft = np.asarray(Image.fromarray((brow_alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)))
    mask[:, :, 1] = brow_soft
    mask[:, :, 2] = np.maximum(soft(eye_mask, 0, 2.0), soft(mouth_mask, 1, 1.0))
    mask_png = AVATARS / f'{sex}_face_mask.png'
    Image.fromarray(mask).save(mask_png, optimize=True)
    mouth_half = mouth_half_c * px

    lm = {
        'view': {'centerX': cx, 'centerY': cy, 'span': SPAN},
        'frontZ': centre_z,
        'eyes': eye_lm,
        'brows': brow_lm,
        'mouth': {'x': 0.0, 'y': mouth_y, 'halfWidth': (mouth_half_c * 1.12 + 3) * px, 'halfHeight': mouth_half_r_px * px},
        'nose': {'x': 0.0, 'y': float(nose[1]), 'z': float(nose[2])},
        'chin': {'x': 0.0, 'y': float(chin[1]), 'z': float(chin[2]), 'bottomY': chin_bottom},
        'head': {'centerZ': centre_z, 'halfWidth': half_width, 'jawHalfWidth': jaw_half, 'eyeY': eye_y, 'jointY': head_joint_y(sex)},
        'irisLuminance': float(np.mean(iris_lum)) / 255,
        'browLuminance': brow_lum / 255,
        'skinLuminance': float(skin @ [0.299, 0.587, 0.114]) / 255,
        'lipLuminance': lip_lum / 255,
    }
    print(f'{sex}: eyes at y {eye_y:.4f}, x ±{abs(eye_lm[0]["x"]):.4f}; iris r {eye_lm[0]["iris"] * 1000:.1f} mm; brows y {brow_lm[0]["y"]:.4f}; mouth y {mouth_y:.4f} half {mouth_half * 1000:.1f} mm, lips {lip_kind}; '
          f'nose {np.round(nose, 4)}; chin {np.round(chin, 4)}; {face_jpg.stat().st_size // 1024} + {skin_jpg.stat().st_size // 1024} + {mask_png.stat().st_size // 1024} KB')
    return lm


def rounded(v):
    if isinstance(v, float):
        return round(v, 5)
    if isinstance(v, dict):
        return {k: rounded(x) for k, x in v.items()}
    if isinstance(v, list):
        return [rounded(x) for x in v]
    return v


def write_ts(all_lm):
    body = json.dumps(rounded(all_lm), indent=2)
    LANDMARKS_TS.write_text(f"""/**
 * GENERATED by tools/avatars/face_map.py from assets/avatars/{{male,female}}.glb and their pictures: do not edit by hand.
 *
 * Where the painted face of each avatar is, in the model's rest pose (metres, the 1.9 m model as exported, +z = front,
 * +x = the avatar's left). `view` is the square front view baked into `<sex>_face.jpg` / `<sex>_face_mask.png`. Eyes and brows:
 * [0] is at -x (the avatar's right), [1] at +x. `irisLuminance` / `browLuminance` / `skinLuminance` / `lipLuminance`: mean brightness (sRGB 0..1)
 * of the painted iris, brows, skin and lips, so a new colour keeps their shading and leaves the skin round them alone.
 * `head.jointY`: the head joint in the rest pose (the creator's face close-up follows that joint, `eyeY - jointY` above it).
 */
import type {{ Sex }} from './types.ts';

export interface FaceSpot {{
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
}}

export interface FaceLandmarks {{
  view: {{ centerX: number; centerY: number; span: number }};
  frontZ: number;
  eyes: [FaceSpot & {{ iris: number }}, FaceSpot & {{ iris: number }}];
  brows: [FaceSpot, FaceSpot];
  mouth: FaceSpot;
  nose: {{ x: number; y: number; z: number }};
  chin: {{ x: number; y: number; z: number; bottomY: number }};
  head: {{ centerZ: number; halfWidth: number; jawHalfWidth: number; eyeY: number; jointY: number }};
  irisLuminance: number;
  browLuminance: number;
  skinLuminance: number;
  lipLuminance: number;
  /** Only a face model (`faceModelLandmarks.ts`): the smooth surface its lips lie on, z = xx x² + y (Y - mouth.y) + yy (Y - mouth.y)² + a constant. */
  mouthSurface?: {{ xx: number; y: number; yy: number }};
}}

export const FACE_LANDMARKS: Readonly<Record<Sex, FaceLandmarks>> = {body};
""")


if __name__ == '__main__':
    write_ts({sex: run(sex) for sex in ('male', 'female')})
