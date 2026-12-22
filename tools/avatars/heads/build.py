"""Heads and bodies of the avatars from the owner's full-resolution Meshy sculpts (README.md):

    python3 tools/avatars/heads/build.py --male <Crimson Sentinel, untextured>.glb --female <Female Character Model, untextured>.glb \\
        --male-painted <the same, textured>.glb --female-painted <...>.glb [--only male_soft,...]
    python3 tools/avatars/heads/build.py --lids        after a change of lids.json: only the masks and the eyes' landmarks (no model needed)

Writes assets/avatars/heads/<id>.glb (10 heads), assets/avatars/bodies/<sex>.glb, the pictures assets/avatars/faces/<id>_face.jpg and _mask.png and
src/features/avatar/creator3d/engine/faceLandmarks.ts + faceModelLandmarks.ts. Needs numpy, scipy, Pillow, trimesh, rtree, embreex, fast-simplification.
"""
import argparse
import base64
import json
from concurrent.futures import ProcessPoolExecutor

import fast_simplification

from shape import *  # noqa: F401,F403
from shape import AV, COL, CUT, HERE, MODELS, N512, PX, ROW, SEXES, XX, YY, above_cut, at, blur, crop, ears_of, eye_openings, fm, head_of, lid_y, load_source, ndimage

TRIANGLES = 9000
BIG = 1024
OFF = {'male': 0.0021, 'female': 0.0014}  # metres a body triangle may lie off the sculpt before it is split
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def bell(P, at_, size):
    return np.exp(-(((P - at_) / size) ** 2).sum(1))


def both(P, x, y, z, size):
    return bell(P, np.array([x, y, z]), size) + bell(P, np.array([-x, y, z]), size)


def body_parts(sex):
    """The app's body: places, pictures' places, triangles, weights over the 52 joints."""
    pos, nor, uv, idx, pic = fm.load_body(sex)
    doc, bin_ = fm.ba.read_glb(AV / f'{sex}.glb')
    at_ = doc['meshes'][0]['primitives'][0]['attributes']
    J = fm.accessor(doc, bin_, at_['JOINTS_0']).astype(int)
    W = fm.accessor(doc, bin_, at_['WEIGHTS_0']).astype(float)
    full = np.zeros((len(pos), 52))
    np.add.at(full, (np.repeat(np.arange(len(pos)), 4), J.ravel()), W.ravel())
    return pos, uv, idx, full / full.sum(1, keepdims=True), pic, doc, bin_


def four(full):
    o = np.argsort(-full, 1)[:, :4]
    w = np.take_along_axis(full, o, 1)
    w[w < 0.004] = 0
    w /= w.sum(1, keepdims=True)
    q = np.floor(w * 65535).astype(int)
    q[np.arange(len(q)), q.argmax(1)] += 65535 - q.sum(1)
    return np.where(q > 0, o, 0).astype('u1'), q.astype('<u2')


def beard(P, N, lm_mouth):
    """How dense the stubble is at each point: moustache, chin and jaw up to the sideburns, not the cheeks, the lips or the neck."""
    x, y, z = abs(P[:, 0]), P[:, 1], P[:, 2]
    my = 1.683
    # the upper edge climbs from the corner of the mouth to the front of the ear
    far = np.clip((0.075 - z) / 0.105, 0, 1)
    edge = my + 0.004 + 0.058 * far ** 1.7
    jaw = sm(0.006, -0.008, y - edge) * sm(1.628, 1.644, y + 0.10 * np.clip(-z, 0, 1)) * sm(-0.052, -0.034, z)
    tache = sm(0.034, 0.024, x) * sm(my - 0.002, my + 0.004, y) * sm(my + 0.021, my + 0.013, y + 0.12 * x) * (z > 0.03)
    lips = np.exp(-(x / 0.026) ** 6) * np.exp(-((y - my + 0.001) / 0.0085) ** 4) * (z > 0.03)
    bare = np.exp(-((x - 0.017) / 0.007) ** 2) * np.exp(-((y - my + 0.013) / 0.005) ** 2) * 0.7  # beside the tuft under the lip
    return np.clip(np.maximum(jaw * (1 - bare) * sm(0.010, 0.030, above_cut(P, 'male')), tache * 0.9) * (1 - lips), 0, 1)


def shade(ao):
    """The soft shade of the hollows as a factor on the skin (linear light): blood-warm, never grey."""
    a = np.clip((ao - 0.16) / 0.62, 0, 1) ** 0.85
    floor = np.array([0.42, 0.21, 0.155])
    return floor + (1 - floor) * a[:, None]


def colours(x, sex, P, N, ao, body_skin):
    """Skin per vertex (linear light): warm blood tones where they are on a face, soft warm shade in the hollows. Alpha: 1 - stubble."""
    man = sex == 'male'
    c = np.tile(lin(np.array([0.985, 0.752, 0.628]) if man else np.array([0.992, 0.765, 0.660])), (len(P), 1))
    tint = lambda k, col: c * (1 - k[:, None]) + c * np.asarray(col) * k[:, None]
    ear = sm(0.086, 0.101, abs(P[:, 0])) * sm(1.685, 1.70, P[:, 1]) * sm(1.80, 1.775, P[:, 1]) * sm(0.03, 0.008, P[:, 2])
    c = tint(ear * 0.42, [1.0, 0.72, 0.64])
    cheek = np.clip(both(P, 0.050, 1.714, 0.056, np.array([0.030, 0.021, 0.034])), 0, 1)
    c = tint(cheek * (0.09 if man else 0.46) * (1.35 if x == 'female_sweet' else 1), [1.0, 0.64, 0.58])
    c = tint(np.clip(bell(P, np.array([0, 1.714, 0.098]), np.array([0.015, 0.013, 0.022])), 0, 1) * 0.34, [1.0, 0.68, 0.60])
    c = tint(np.clip(bell(P, np.array([0, 1.652, 0.07]), np.array([0.022, 0.014, 0.035])), 0, 1) * 0.20, [1.0, 0.74, 0.66])
    c = tint(np.clip(both(P, 0.045, 1.768, 0.065, np.array([0.024, 0.012, 0.030])), 0, 1) * (0.16 if man else 0.28), [0.93, 0.70, 0.66])
    # the hollows: blood-warm, never grey
    a = np.clip((ao - 0.16) / 0.62, 0, 1) ** 0.85
    c = c * shade(ao)
    # near the cut the head takes the body's own colour, so the neck is one piece
    k = sm(0.040, 0.004, above_cut(P, sex))[:, None]
    c = c * (1 - k) + body_skin * shade(ao) * k
    return np.clip(c, 0, 1)


def face_picture(x, sex, painted):
    """The face straight from the front, 1024 px: for the first faces read again from the sculpt's own large picture."""
    out = AV / 'faces' / f'{x}_face.jpg'
    if '_' in x:
        im = Image.open(HERE / 'pictures' / f'{x}.jpg').convert('RGB')
        im = im.resize((BIG, BIG), Image.BICUBIC)
    else:
        im = Image.fromarray(front_view(painted, sex))
    im = Image.fromarray(clean_lines(np.asarray(im).astype(float), *((0.9, 5) if '_' in x else (1.9, 14))))
    im.save(out, 'JPEG', quality=90, optimize=True, subsampling=0)
    return im


def clean_lines(img, soft=1.9, rounds=14):
    """Enlarged and painted pictures have stairs along lashes and brows: the picture is softened, then its edges are drawn together again (a shock filter), smooth and sharp."""
    x = np.stack([blur(img[:, :, c], soft) for c in range(3)], 2)
    for _ in range(rounds):
        g = x @ [0.299, 0.587, 0.114]
        s = blur(g, 1.6)
        gy, gx = np.gradient(s)
        # the second derivative across the edge says on which side of it a point is
        gyy, gyx = np.gradient(gy)
        _, gxx = np.gradient(gx)
        side = gx * gx * gxx + 2 * gx * gy * gyx + gy * gy * gyy
        way = -np.sign(side) * np.clip(np.hypot(gx, gy) / 1.5, 0, 1)
        up = np.maximum.reduce([np.roll(x, 1, 0), np.roll(x, -1, 0), np.roll(x, 1, 1), np.roll(x, -1, 1), x])
        lo = np.minimum.reduce([np.roll(x, 1, 0), np.roll(x, -1, 0), np.roll(x, 1, 1), np.roll(x, -1, 1), x])
        w = way[:, :, None]
        x = x + 0.32 * np.where(w > 0, w * (up - x), -w * (lo - x))
    return x.clip(0, 255).round().astype('u1')


def front_view(path, sex):
    m = trimesh.load(path, force='mesh', process=False)
    V, F = np.asarray(m.vertices, float), np.asarray(m.faces)
    tex = np.asarray(m.visual.material.baseColorTexture.convert('RGB')).astype(float)
    uv = np.asarray(m.visual.uv)
    # the same move as the sculpt's (load_source finds it again: same model)
    P, _ = load_source(path, sex, weld_it=False)
    keep = (P[F][:, :, 1].min(1) > 1.6) & (P[F][:, :, 2].mean(1) > 0)
    T = mesh(P, F[keep])
    px = 0.22 / BIG
    X, Y = np.meshgrid((np.arange(BIG) + 0.5) * px - 0.11, 1.875 - (np.arange(BIG) + 0.5) * px)
    o = np.c_[X.ravel(), Y.ravel(), np.full(BIG * BIG, 0.5)]
    loc, ri, ti = T.ray.intersects_location(o, np.tile([0.0, 0, -1], (len(o), 1)), multiple_hits=False)
    ba = np.clip(trimesh.triangles.points_to_barycentric(T.triangles[ti], loc), 0, 1)
    t = (uv[F[keep][ti]] * ba[:, :, None]).sum(1)
    h, w = tex.shape[:2]
    col = np.stack([ndimage.map_coordinates(tex[:, :, c], [(1 - t[:, 1]) * h - 0.5, t[:, 0] * w - 0.5], order=1, mode='nearest') for c in range(3)], 1)
    img = np.zeros((BIG * BIG, 3))
    hit = np.zeros(BIG * BIG, bool)
    img[ri] = col
    hit[ri] = True
    img, hit = img.reshape(BIG, BIG, 3), hit.reshape(BIG, BIG)
    _, (r, c) = ndimage.distance_transform_edt(~hit, return_indices=True)
    return img[r, c].clip(0, 255).round().astype('u1')


def face_mask(x, op, mask):
    """Red: 0.5 between the lids, 1 on the iris and the lips; green: the brows; blue: what is drawn of an eye and of the mouth."""
    up = YY > 1.72
    iris = mask[:, :, 0] * up
    if x == 'female':
        # her red iris is painted larger than the mask's circle: the rest of the red is iris too, or it stays red under another eye colour
        rgb = np.asarray(Image.open(AV / 'faces' / f'{x}_face.jpg').convert('RGB').resize((N512, N512), Image.LANCZOS)).astype(float)
        red = (rgb[:, :, 0] > 90) & (rgb.min(2) < 0.45 * rgb[:, :, 0]) & op & ndimage.binary_dilation(iris > 0.5, iterations=9)
        iris = np.maximum(iris, red)
    iris = blur(iris.astype(float), 0.7) * op
    red = np.where(up, 0.5 * blur(op.astype(float), 0.8) + 0.5 * iris, mask[:, :, 0])
    m = np.stack([red, blur(mask[:, :, 1], 0.8), blur(mask[:, :, 2], 1.0)], 2)
    Image.fromarray((m.clip(0, 1) * 85).round().astype('u1') * 3).save(AV / 'faces' / f'{x}_mask.png', optimize=True)


def lash_height(x, lid):
    """How high the painted upper lashes stand over the lid's edge along the middle of the eye (metres)."""
    lum = np.asarray(Image.open(AV / 'faces' / f'{x}_face.jpg').convert('L').resize((N512, N512), Image.LANCZOS)).astype(float)
    out = []
    for t in np.linspace(0.3, 0.7, 9):
        X = lid['x'][0] + t * (lid['x'][1] - lid['x'][0])
        up = float(lid_y(lid, np.array(X), 'upper'))
        col = lum[:, int((X + 0.11) / PX)]
        h = np.arange(0.0004, 0.012, PX / 2)
        dark = col[((1.875 - up - h) / PX).astype(int)] < 105
        out.append(h[np.argmin(dark)] if dark[0] and not dark.all() else h[0])
    return float(np.median(out))


def eye_spots(x, old, op, mask, lids):
    """The eyes of the landmarks: the middle of each opening, what is painted of it, the iris and the lids' curves (the shader closes the eye along them)."""
    eyes = []
    for s, e, lid in zip((-1, 1), old, lids):
        r, cc = np.where((mask[:, :, 2] > 0.02) & (YY > 1.72) & (XX * s > 0))
        ri, ci = np.where((mask[:, :, 0] > 0.5) & (YY > 1.72) & (XX * s > 0))
        mid = np.array(sum(lid['x']) / 2)
        eyes.append(dict(e, x=float(mid), y=float((lid_y(lid, mid, 'upper') + lid_y(lid, mid, 'lower')) / 2),
                         halfWidth=float(np.ptp(COL[cc]) / 2 + PX * 2), halfHeight=float(np.ptp(ROW[r]) / 2 + PX * 2), irisX=float(COL[ci].mean()), irisY=float(ROW[ri].mean()),
                         lid=dict(lid, lashes=lash_height(x, lid))))
    return eyes


def iris_luminance(rgb, op, mask):
    lum = rgb @ [0.299, 0.587, 0.114] / 255
    return float(lum[(mask[:, :, 0] > 0.9) & (YY > 1.72) & op & (lum > 0.10) & (lum < 0.68)].mean())


def lids_only():
    """After a change of lids.json: the masks and the eyes of the landmarks again. Needs no full-resolution model."""
    done = json.loads((HERE / 'landmarks.out.json').read_text())
    for x in done:
        op, _, _, mask, lids = eye_openings(x)
        face_mask(x, op, mask)
        rgb = np.asarray(Image.open(AV / 'faces' / f'{x}_face.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)).astype(float)
        done[x].update(eyes=eye_spots(x, done[x]['eyes'], op, mask, lids), irisLuminance=iris_luminance(rgb, op, mask))
    return done


def glb(path, name, doc_nodes, skin, ibm, arrays, index, extras, rough):
    b, bv, ac = b'', [], []
    items = [(a, ct, ty, 34962, ex) for _, a, ct, ty, ex in arrays] + [(index.reshape(-1), 5123 if index.max() < 65536 else 5125, 'SCALAR', 34963, {}), (ibm, 5126, 'MAT4', None, {})]
    for i, (a, ct, ty, tg, ex) in enumerate(items):
        b += b'\0' * (-len(b) % 4)
        v = dict(buffer=0, byteOffset=len(b), byteLength=a.nbytes)
        if tg:
            v['target'] = tg
        if tg == 34962:
            v['byteStride'] = a.nbytes // len(a)
        bv.append(v)
        b += a.tobytes()
        ac.append(dict(bufferView=i, componentType=ct, count=len(a), type=ty, **ex))
    b += b'\0' * (-len(b) % 4)
    n = len(arrays)
    sk = dict(skin, inverseBindMatrices=n + 1)
    doc = dict(asset=dict(version='2.0', generator='tools/avatars/heads'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=doc_nodes[0], nodes=doc_nodes[1], skins=[sk],
               meshes=[dict(name=name, primitives=[dict(attributes={k: i for i, (k, *_) in enumerate(arrays)}, indices=n, material=0)], extras=extras)],
               materials=[dict(name=name, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=rough))], buffers=[dict(byteLength=len(b))], bufferViews=bv, accessors=ac)
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
    return path.stat().st_size


i1 = lambda v: np.c_[np.round(np.clip(v, -1, 1) * 127), np.zeros(len(v))].astype('i1')
b64 = lambda a: base64.b64encode(a.tobytes()).decode()


def names_only(doc):
    return doc['scenes'], [{k: v for k, v in n.items() if k not in ('translation', 'rotation', 'scale', 'matrix')} for n in doc['nodes']]


def in_use(F):
    """The order in which the triangles use the vertices (kinder to the phone's vertex cache)."""
    u, i = np.unique(F.ravel(), return_index=True)
    o = u[np.argsort(i)]
    rank = np.zeros(F.max() + 1, int)
    rank[o] = np.arange(len(o))
    return o, rank[F]


def build_head(job):
    x, S, whole, painted = job
    sex = x.split('_')[0]
    P, F, op, mask, lids = head_of(x, S)
    N = normals(P, F)
    pos, uv, idx, full, pic, doc, bin_ = body_parts(sex)
    old = mesh(pos, idx)
    # fewer triangles, most of them where the form is fine; the shading is the dense head's
    q, f = fast_simplification.simplify(P.astype('f4'), F.astype('i4'), target_count=TRIANGLES, agg=3)
    q, f, _ = weld(q.astype(float), f, 1e-6)
    dense = mesh(P, F)
    tri, ba, _ = nearest(dense, q)
    n = unit((N[F[tri]] * ba[:, :, None]).sum(1))
    # where the shading of a triangle would run across a crease (round the ears, the nostrils) it is split
    ear = cKDTree(P[ears_of(P, F)[0]])
    def crease(m, l):
        t, b, _ = nearest(dense, m[:, :3])
        true = unit((N[F[t]] * b[:, :, None]).sum(1))
        by_ear = ear.query(m[:, :3])[0]
        return ((l > 0.0028) & ((unit(m[:, 3:6]) * true).sum(1) < 0.80)) | ((l > 0.0056) & (by_ear > 0.0008) & (by_ear < 0.010))
    q, f, _ = split(np.c_[q, n], f, crease, curved=False, rounds=3)
    tri, ba, pt = nearest(dense, q[:, :3])
    q = np.where((np.linalg.norm(pt - q[:, :3], axis=1) < 0.002)[:, None], pt, q[:, :3])
    n = unit((N[F[tri]] * ba[:, :, None]).sum(1))
    face_n = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    f = f[np.linalg.norm(face_n, axis=1) > 2e-10]
    # what is above it: head, neck and shoulders
    shoulders = whole[0], whole[1][above_cut(whole[0][whole[1]].mean(1), sex) < 0.0]
    scene = mesh(np.concatenate([P, shoulders[0]]), np.concatenate([F, shoulders[1] + len(P)]))
    ao = occlusion(scene, q, n)
    ao = diffuse(q, f, ao, 0.0016)
    o, f = in_use(f)
    q, n, ao = q[o], n[o], ao[o]
    btri, bba, _ = nearest(old, q)
    # the body's own skin colour next to the cut, without its painted shade
    tuv = (uv[idx[btri]] * bba[:, :, None]).sum(1)
    h, w = pic.shape[:2]
    skin = np.stack([ndimage.map_coordinates(blur(pic[:, :, c], 3), [tuv[:, 1] * h - 0.5, tuv[:, 0] * w - 0.5], order=1, mode='nearest') for c in range(3)], 1) / 255
    near = abs(above_cut(q, sex)) < 0.02
    skin = np.tile(lin(np.median(skin[near], 0)), (len(q), 1))
    c = colours(x, sex, q, n, ao, skin)
    a = 1 - beard(q, n, 0) if x == 'male_stubble' else np.ones(len(q))
    # below the cut the head slips under the body
    cut = above_cut(q, sex)
    q2 = q - n * (0.0022 * sm(0.001, -0.014, cut))[:, None]
    J, W = four((full[idx[btri]] * bba[:, :, None]).sum(1))
    ctri, _, _ = nearest(old, q[f].mean(1))
    sk = doc['skins'][0]
    ibm = np.frombuffer(fm.ba.accessor_raw(doc, bin_, sk['inverseBindMatrices']), '<f4').reshape(-1, 16)
    p4 = q2.astype('<f4')
    arrays = [('POSITION', p4, 5126, 'VEC3', {'min': [float(v) for v in p4.min(0)], 'max': [float(v) for v in p4.max(0)]}), ('NORMAL', i1(n), 5120, 'VEC3', {'normalized': True}),
              ('COLOR_0', np.round(np.c_[np.sqrt(c), a] * 255).astype('u1'), 5121, 'VEC4', {'normalized': True}),
              ('JOINTS_0', J, 5121, 'VEC4', {}), ('WEIGHTS_0', W, 5123, 'VEC4', {'normalized': True})]
    extras = dict(bodyTriangles=dict(count=len(idx), of=b64(ctri.astype('<u2'))))
    size = glb(AV / 'heads' / f'{x}.glb', x, names_only(doc), sk, ibm, arrays, f.astype('<u2') if len(q) < 65536 else f.astype('<u4'), extras, 0.5)
    im = face_picture(x, sex, painted)
    face_mask(x, op, mask)
    lm = landmarks(x, sex, q, n, mask, op, lids, np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(float))
    return x, lm, f'{x}: {len(f)} triangles, {len(q)} vertices, {size // 1024} KB, shade {ao.min():.2f}..{ao.max():.2f}'


def landmarks(x, sex, P, N, mask, op, lids, rgb):
    old = json.loads((HERE / 'landmarks.json').read_text())[x]
    lum = rgb @ [0.299, 0.587, 0.114] / 255
    my = old['mouth']['y']
    y = P[:, 1] - my
    k = (abs(P[:, 0]) < 0.044) & (y > -0.028) & (y < 0.014) & (P[:, 2] > 0.02)
    A = np.c_[np.ones(k.sum()), P[k, 0] ** 2, y[k], y[k] ** 2]
    c = np.linalg.lstsq(A, P[k, 2], rcond=None)[0]
    eyes = eye_spots(x, old['eyes'], op, mask, lids)
    nose = P[(abs(P[:, 0]) < 0.012) & (P[:, 1] < 1.735) & (P[:, 1] > my + 0.005)]
    nose = nose[nose[:, 2].argmax()]
    # the picture's own colours: its skin beside the eyes and round the mouth, and how bright iris, brows and lips are (a new colour keeps their shading)
    rim = (mask[:, :, 2] > 0.02) & (mask[:, :, 2] < 0.45)
    side = lambda k: [float(v) for v in np.median(rgb[rim & k], 0) / 255]
    skins = [side(YY > 1.72), side(YY < 1.72)]
    lum_of = lambda k: float(np.median(lum[k]))
    more = dict(browLuminance=lum_of(mask[:, :, 1] > 0.85), lipLuminance=lum_of((mask[:, :, 0] > 0.9) & (YY < 1.72)), skinLuminance=float(np.array(skins[0]) @ [0.299, 0.587, 0.114]), pictureSkin=skins)
    return dict(old, **more, eyes=eyes, nose={'x': 0.0, 'y': float(nose[1]), 'z': float(nose[2])}, irisLuminance=iris_luminance(rgb, op, mask), mouthSurface={'xx': float(c[1]), 'y': float(c[2]), 'yy': float(c[3])})


def build_body(sex, V, F):
    """The app's body with rounder limbs: its own triangles split where they are long, the new points on the sculpt; no head (that is a file of its own)."""
    pos, uv, idx, full, pic, doc, bin_ = body_parts(sex)
    out = above_cut(pos, sex)[idx].min(1) > 0  # wholly above the cut: head
    keep = np.where(~out)[0]
    A = np.c_[pos, uv, full]
    S = mesh(V, F)
    N = normals(V, F)
    tree = cKDTree(V)
    # only where the sculpt bulges out of (or into) the flat triangle by more than half a millimetre
    def off(m, l):
        i = tree.query(m[:, :3])[1]
        fine = 1 - 0.55 * sm(1.30, 1.42, m[:, 1])  # neck and shoulders are seen from near
        d = abs(((m[:, :3] - V[i]) * N[i]).sum(1))
        return (l > 0.009) & (d > OFF[sex] * fine) & (d < 0.006)
    P, f, src = split(A, idx[keep], off, curved=False, rounds=4)
    p = P[:, :3]
    tri, ba, pt = nearest(S, p)
    d = pt - p
    far = np.linalg.norm(d, axis=1)
    p = p + d * sm(0.006, 0.003, far)[:, None]
    n = unit((N[F[tri]] * ba[:, :, None]).sum(1))
    # where the sculpt is not near (it should be everywhere) the body's own shading
    wp, wf, first = weld(p, f, 1e-6)
    own = normals(wp, wf)[cKDTree(wp).query(p)[1]]
    n = unit(np.where((far < 0.005)[:, None] & ((n * own).sum(1) > 0.2)[:, None], n, own))
    cut = above_cut(p, sex)
    p = p - n * (0.0022 * sm(-0.001, 0.014, cut))[:, None]
    J, W = four(P[:, 5:])
    ao = occlusion(S, P[:, :3] + d, n)
    ao = diffuse(wp, wf, ao[first], 0.004)[cKDTree(wp).query(p + n * (0.0022 * sm(-0.001, 0.014, cut))[:, None])[1]]
    dark = np.round(np.c_[shade(ao), np.ones(len(p))] * 255).astype('u1')
    o, f = in_use(f)
    p4 = p[o].astype('<f4')
    sk = doc['skins'][0]
    ibm = np.frombuffer(fm.ba.accessor_raw(doc, bin_, sk['inverseBindMatrices']), '<f4').reshape(-1, 16)
    arrays = [('POSITION', p4, 5126, 'VEC3', {'min': [float(v) for v in p4.min(0)], 'max': [float(v) for v in p4.max(0)]}), ('NORMAL', i1(n[o]), 5120, 'VEC3', {'normalized': True}),
              ('TEXCOORD_0', P[o, 3:5].astype('<f4'), 5126, 'VEC2', {}), ('COLOR_0', dark[o], 5121, 'VEC4', {'normalized': True}), ('JOINTS_0', J[o], 5121, 'VEC4', {}), ('WEIGHTS_0', W[o], 5123, 'VEC4', {'normalized': True})]
    s = glb(AV / 'bodies' / f'{sex}.glb', 'Body', (doc['scenes'], doc['nodes']), sk, ibm, arrays, f.astype('<u2'), dict(bodyTriangles=dict(count=len(idx), of=b64(keep[src].astype('<u2')))), 0.5)
    print(f'{sex} body: {len(idx)} -> {len(f)} triangles, {len(o)} vertices, {s // 1024} KB')


def write_ts(done):
    """The landmarks as the app reads them (landmarks.out.json keeps the heads that were not built this time)."""
    eng = HERE.parents[2] / 'src' / 'features' / 'avatar' / 'creator3d' / 'engine'
    show = lambda keys: json.dumps({k: done[k] for k in keys}, indent=2)
    p = eng / 'faceLandmarks.ts'
    p.write_text(p.read_text().split('export const FACE_LANDMARKS')[0] + 'export const FACE_LANDMARKS: Readonly<Record<Sex, FaceLandmarks>> = ' + show(SEXES) + ';\n')
    ids = [x for s in SEXES for x in MODELS[s]]
    if all(x in done for x in ids):
        p = eng / 'faceModelLandmarks.ts'
        p.write_text(p.read_text().split('export const FACE_MODEL_LANDMARKS')[0] + 'export const FACE_MODEL_LANDMARKS: Readonly<Record<FaceId, FaceLandmarks>> = ' + show(ids) + ';\n')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    for k in ('male', 'female', 'male-painted', 'female-painted', 'only'):
        ap.add_argument('--' + k)
    ap.add_argument('--lids', action='store_true', help='only the masks and the eyes of the landmarks, after a change of lids.json')
    a = ap.parse_args()
    LM = HERE / 'landmarks.out.json'
    if a.lids:
        LM.write_text(json.dumps(fm.rounded(lids_only()), indent=1))
        write_ts(json.loads(LM.read_text()))
        raise SystemExit
    only = a.only.split(',') if a.only else None
    jobs = []
    for sex, path, painted in ((SEXES[0], a.male, a.male_painted), (SEXES[1], a.female, a.female_painted)):
        V, F = load_source(path, sex)
        if not only or f'{sex}_body' in only:
            build_body(sex, V, F)
        S = crop(V, F, sex)
        near = compact(V, F[V[F].mean(1)[:, 1] > 1.35])
        jobs += [(x, S, near, painted) for x in [sex, *MODELS[sex]] if not only or x in only]
    done = json.loads(LM.read_text()) if LM.exists() else {}
    with ProcessPoolExecutor(4) as e:
        for x, lm, text in e.map(build_head, jobs):
            done[x] = lm
            print(text)
    LM.write_text(json.dumps(fm.rounded(done), indent=1))
    write_ts(json.loads(LM.read_text()))
