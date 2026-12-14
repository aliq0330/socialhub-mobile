"""The changeable parts of a stylized face: shape morphs, tint masks and brow shapes.

The faces are painted (eyes, brows and lips live in the colour texture), so the face controls work on the painted
regions: a morph that grows the eye region grows the painted eye with it; the iris and the skin are recoloured in the
shader through a mask; the painted brows are painted out and four procedural brow shapes are drawn in their place.

Landmarks were read off front renders of each source face (see README.md); they are fixed, like the bodies."""
import numpy as np
import cv2

import texture as T

# Front-view landmarks in metres (x: the model's left is +x; the faces are symmetric). y is the height above the floor.
# Measured 2026-12-14 on the second pair of Meshy bodies (male "Bald_Avatar_T-Pose", female "Open_Arms_Avatar"): the painted
# eye, brow and lips were found as colour regions on the front picture of the baked face (front_canvas), the nose between
# the eyes and the mouth in the same proportion as on the first pair.
LANDMARKS = {
    'male': {'eye': [0.0515, 1.617], 'eyeR': [0.030, 0.018], 'brow': [[0.021, 1.6415], [0.060, 1.6525], [0.081, 1.6505]],
             'browTh': [0.0088, 0.0030], 'nose': [0.0, 1.5736], 'noseR': [0.022, 0.029], 'mouth': [0.0, 1.5366],
             'mouthR': [0.034, 0.015], 'chin': 1.493, 'cheekY': 1.593, 'irisR': 0.0135},
    'female': {'eye': [0.051, 1.5028], 'eyeR': [0.029, 0.019], 'brow': [[0.021, 1.534], [0.055, 1.5403], [0.0765, 1.5375]],
               'browTh': [0.0066, 0.0022], 'nose': [0.0, 1.464], 'noseR': [0.020, 0.027], 'mouth': [0.0, 1.4309],
               'mouthR': [0.033, 0.014], 'chin': 1.392, 'cheekY': 1.481, 'irisR': 0.0132},
}

MORPHS = ['eyeSize', 'eyeGap', 'eyeTilt', 'noseSize', 'mouthWidth', 'jawWidth']
BROW_SHAPES = ['thin', 'normal', 'thick', 'arched']


def smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def ellipse_falloff(px, py, cx, cy, rx, ry, inner=0.55):
    """1 inside the inner part of the ellipse, easing to 0 at its rim."""
    d = np.sqrt(((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2)
    return smooth((1.0 - d) / (1.0 - inner))


def front_z(pos, x, y, r=0.006):
    near = pos[(np.abs(pos[:, 0] - x) < r) & (np.abs(pos[:, 1] - y) < r)]
    return float(near[:, 2].max())


def morphs(sex, pos):
    """Per-vertex position deltas (one array per morph, influence 1). The app uses influences in [-1, 1]."""
    L = LANDMARKS[sex]
    x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]
    ex, ey = L['eye']
    rx, ry = L['eyeR']
    front = smooth((z - 0.0) / 0.04)
    out = {}
    eye_w, gap_w, ez = {}, {}, {}
    for s in (1, -1):
        ez[s] = front_z(pos, s * ex, ey)
        near = smooth((z - (ez[s] - 0.035)) / 0.02)
        eye_w[s] = ellipse_falloff(x, y, s * ex, ey, rx * 1.25, ry * 1.35) * near
        gap_w[s] = ellipse_falloff(x, y, s * ex, ey, rx * 1.9, ry * 2.2, inner=0.35) * near
    d = np.zeros_like(pos)
    for s in (1, -1):
        c = np.array([s * ex, ey, ez[s] - 0.012])
        d += (pos - c) * 0.22 * eye_w[s][:, None]
    out['eyeSize'] = d
    d = np.zeros_like(pos)
    for s in (1, -1):
        d[:, 0] += s * 0.0055 * gap_w[s]
    out['eyeGap'] = d
    d = np.zeros_like(pos)
    for s in (1, -1):
        # outer corners up, inner corners down (a turn about the eye centre in the front plane)
        d[:, 1] += (x - s * ex) * s * 0.20 * eye_w[s]
    out['eyeTilt'] = d
    nx, ny = L['nose']
    nrx, nry = L['noseR']
    nose_w = ellipse_falloff(x, y, nx, ny, nrx * 1.3, nry * 1.2, inner=0.4) * front
    base = np.array([0.0, ny - 0.006, front_z(pos, 0.0, ny + 0.02) - 0.03])
    out['noseSize'] = (pos - base) * 0.22 * nose_w[:, None]
    mx, my = L['mouth']
    mrx, mry = L['mouthR']
    mouth_w = ellipse_falloff(x, y, mx, my, mrx * 1.35, mry * 1.9, inner=0.45) * front
    d = np.zeros_like(pos)
    d[:, 0] = x * 0.24 * mouth_w
    out['mouthWidth'] = d
    chin, cheek = L['chin'], L['cheekY']
    # the jaw: lower face widens most at the jaw line, nothing at the cheekbones and under the chin (the neck stays)
    up = smooth((cheek - y) / (cheek - my))
    down = smooth((y - (chin - 0.03)) / 0.03)
    side = smooth(np.abs(x) / 0.03)
    jaw_w = up * down * side * smooth((z + 0.04) / 0.05)
    d = np.zeros_like(pos)
    d[:, 0] = x * 0.13 * jaw_w
    out['jawWidth'] = d
    return np.stack([out[m] for m in MORPHS])


def texel_positions(uv, tri, pos, size):
    tid, bary = T.raster(uv, tri, pos, size)
    ok = tid >= 0
    P = np.zeros((size, size, 3))
    P[ok] = (pos[tri[tid[ok]]] * bary[ok][..., None]).sum(1)
    return P, ok


def brow_curve(L, shape):
    (xi, yi), (xp, yp), (xo, yo) = L['brow']
    thi, tho = L['browTh']
    k = {'thin': 0.55, 'normal': 1.0, 'thick': 1.45, 'arched': 0.9}[shape]
    if shape == 'arched':
        yp += 0.006
        xp += 0.004
        yo -= 0.002
    u = np.linspace(0, 1, 240)
    # quadratic through the peak: control point chosen so the curve passes the peak at u = 0.5
    cx, cy = 2 * xp - (xi + xo) / 2, 2 * yp - (yi + yo) / 2
    bx = (1 - u) ** 2 * xi + 2 * (1 - u) * u * cx + u ** 2 * xo
    by = (1 - u) ** 2 * yi + 2 * (1 - u) * u * cy + u ** 2 * yo
    th = (thi * (1 - u) ** 0.8 + tho * u) * k
    th *= 0.75 + 0.25 * smooth(u / 0.18)          # a softer inner start
    return bx, by, th, u


def draw_brows(sex, P, ok):
    L = LANDMARKS[sex]
    ax = np.abs(P[..., 0])
    zone = ok & (P[..., 2] > 0.0) & (np.abs(P[..., 1] - L['brow'][1][1]) < 0.03) & (ax < 0.11)
    pts = np.stack([ax[zone], P[..., 1][zone]], 1)
    out = np.zeros(P.shape[:2] + (4,), np.float32)
    for c, shape in enumerate(BROW_SHAPES):
        bx, by, th, u = brow_curve(L, shape)
        curve = np.stack([bx, by], 1)
        d2 = ((pts[:, None, :] - curve[None]) ** 2).sum(-1)
        j = d2.argmin(1)
        dist = np.sqrt(d2[np.arange(len(pts)), j])
        half = th[j] / 2
        a = smooth((half + 0.0005 - dist) / 0.001)
        # end caps: fade at the outer tip
        a *= smooth((1.0 - u[j]) / 0.08) * smooth((u[j] + 0.02) / 0.06)
        # hair strokes along the brow (slanted lines) give the painted look of the source brows
        sx = pts[:, 0] * 2600 + pts[:, 1] * 1500
        a *= 0.9 + 0.1 * np.sin(sx) ** 2
        ch = np.zeros(P.shape[:2], np.float32)
        ch[zone] = a
        out[..., c] = ch
    return out


def front_canvas(P, ok, img, box, res):
    """The front face as a plain picture (x right, y up), so it can be edited without the texture's chart seams."""
    x0, x1, y0, y1 = box
    w, h = int((x1 - x0) * res), int((y1 - y0) * res)
    sel = ok & (P[..., 2] > 0.0) & (P[..., 0] > x0) & (P[..., 0] < x1) & (P[..., 1] > y0) & (P[..., 1] < y1)
    px = ((P[..., 0][sel] - x0) * res).astype(int).clip(0, w - 1)
    py = ((y1 - P[..., 1][sel]) * res).astype(int).clip(0, h - 1)
    acc = np.zeros((h, w, 3), np.float32)
    cnt = np.zeros((h, w), np.float32)
    np.add.at(acc, (py, px), img[sel])
    np.add.at(cnt, (py, px), 1.0)
    have = cnt > 0
    acc[have] /= cnt[have][:, None]
    # small holes: masked blur
    num = cv2.GaussianBlur(acc * have[..., None], (0, 0), 1.5)
    den = cv2.GaussianBlur(have.astype(np.float32), (0, 0), 1.5)[..., None]
    fill = num / np.maximum(den, 1e-4)
    acc[~have] = fill[~have]
    return acc, den[..., 0] > 0.05


def canvas_sample(canvas, x, y, box, res):
    x0, x1, y0, y1 = box
    h, w = canvas.shape[:2]
    u = ((x - x0) * res - 0.5).clip(0, w - 1.001)
    v = ((y1 - y) * res - 0.5).clip(0, h - 1.001)
    i, j = v.astype(int), u.astype(int)
    fv, fu = (v - i)[..., None], (u - j)[..., None]
    return (canvas[i, j] * (1 - fu) * (1 - fv) + canvas[i, j + 1] * fu * (1 - fv)
            + canvas[i + 1, j] * (1 - fu) * fv + canvas[i + 1, j + 1] * fu * fv)


DEBUG_DIR = None
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def masks(sex, P, ok, img):
    """mask: R skin (tinted by the skin tone), G iris (recoloured by the eye colour). Also paints out the brows."""
    L = LANDMARKS[sex]
    ex, ey = L['eye']
    rx, ry = L['eyeR']
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    lum = img @ LUMA
    head = ok & (y > L['chin'] - 0.05)
    skin_ref = np.median(img[head & (z > 0) & (lum > 0.45) & (np.abs(y - L['cheekY']) < 0.02)], 0)
    lum_ref = float(skin_ref @ LUMA)
    eye = np.zeros(lum.shape, np.float32)
    for s in (1, -1):
        eye = np.maximum(eye, ellipse_falloff(x, y, s * ex, ey, rx * 1.02, ry * 1.05, inner=0.8) * (z > 0.0))

    # ---- brows painted out, on a front picture of the face
    (bxi, byi), (bxp, byp), (bxo, byo) = L['brow']
    res = 4000.0
    box = (-0.12, 0.12, byp - 0.05, byp + 0.035)
    cv_, cover = front_canvas(P, ok, img, box, res)
    h, w = cv_.shape[:2]
    gx = box[0] + (np.arange(w) + 0.5) / res
    gy = box[3] - (np.arange(h) + 0.5) / res
    GX, GY = np.meshgrid(gx, gy)
    AX = np.abs(GX)
    line = np.interp(AX, [bxi - 0.012, bxp, bxo + 0.012], [byi - 0.002, byp, byo - 0.002])
    zone = (AX > bxi - 0.016) & (AX < bxo + 0.016) & (np.abs(GY - line) < 0.016)
    clum = cv_ @ LUMA
    dark = zone & (clum < lum_ref * 0.9)
    dark = cv2.dilate(dark.astype(np.uint8), np.ones((13, 13), np.uint8))
    c8 = (np.clip(cv_, 0, 1) * 255).astype(np.uint8)
    painted = cv2.inpaint(c8, dark, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255
    # the lighter band the painting left around the old brows: eased towards the smooth skin around it
    eye_c = np.zeros(GX.shape, np.float32)
    for s in (1, -1):
        eye_c = np.maximum(eye_c, ellipse_falloff(GX, GY, s * ex, ey, rx * 1.3, ry * 1.5, inner=0.5))
    keep = ((eye_c < 0.01) & cover).astype(np.float32)
    num = cv2.GaussianBlur(painted * keep[..., None], (0, 0), 30)
    den = cv2.GaussianBlur(keep, (0, 0), 30)[..., None]
    soft = num / np.maximum(den, 1e-4)
    band = (AX > bxi - 0.02) & (AX < bxo + 0.02) & (np.abs(GY - line) < 0.02)
    bw = cv2.GaussianBlur(band.astype(np.float32), (0, 0), 12) * (1 - eye_c)
    painted = painted * (1 - 0.85 * bw[..., None]) + soft * (0.85 * bw[..., None])
    if DEBUG_DIR:
        cv2.imwrite(f'{DEBUG_DIR}/canvas_before.png', (np.clip(cv_[..., ::-1], 0, 1) * 255).astype(np.uint8))
        cv2.imwrite(f'{DEBUG_DIR}/canvas_after.png', (np.clip(painted[..., ::-1], 0, 1) * 255).astype(np.uint8))
        cv2.imwrite(f'{DEBUG_DIR}/canvas_dark.png', (dark > 0).astype(np.uint8) * 255)
    # back onto the texture, only where it changed, with a soft edge
    change = np.clip(cv2.GaussianBlur((dark > 0).astype(np.float32), (0, 0), 3) * 2 + bw, 0, 1)
    tex_w = canvas_sample(change[..., None], x, y, box, res)[..., 0] * ok * (z > 0.0)
    tex_w *= (x > box[0]) & (x < box[1]) & (y > box[2]) & (y < box[3])
    newc = canvas_sample(painted, x, y, box, res)
    clean = img * (1 - tex_w[..., None]) + newc * tex_w[..., None]
    lum = clean @ LUMA

    # ---- skin: everything skin-coloured; the underwear (dark, below the neck) and the painted eyes are left as they are
    hue_far = np.linalg.norm(clean - skin_ref * (lum[..., None] / max(lum_ref, 1e-3)), axis=-1)
    cloth = (y < L['chin'] - 0.08) & ((lum < 0.30) | (hue_far > 0.25))
    skin = ok & ~cloth
    # in the eyes only the whites are kept from the tint (lashes are black either way; the iris has its own tint)
    sat = clean.max(-1) - clean.min(-1)
    white = smooth((lum - 0.55) / 0.15) * smooth((0.25 - sat) / 0.1)
    skin = skin.astype(np.float32) * (1 - eye * white)

    # ---- iris: the dark disc of the painted eye (its pupil is left dark)
    r = L['irisR']
    iris = np.zeros(lum.shape, np.float32)
    for s in (1, -1):
        sel = ok & (z > 0.0) & (eye > 0.3) & ((x * s) > 0)
        sx, sy, sl = x[sel], y[sel], lum[sel]
        darkp, light = sl < 0.42, sl > 0.6
        best, bc = -1e9, (s * ex, ey)
        for dx in np.arange(-0.008, 0.0081, 0.0005):
            for dy in np.arange(-0.008, 0.0081, 0.0005):
                c = (s * ex + dx, ey + dy)
                inside = ((sx - c[0]) ** 2 + (sy - c[1]) ** 2) < r * r
                sc = float((inside & darkp).sum()) - 1.5 * float((inside & light).sum())
                if sc > best:
                    best, bc = sc, c
        d = np.sqrt((x - bc[0]) ** 2 + (y - bc[1]) ** 2)
        disc = smooth((r - d) / 0.0012) * smooth((d - r * 0.42) / 0.0012)
        iris = np.maximum(iris, disc * (eye > 0.3) * (z > 0.0) * ok * ~((lum > 0.42)))
    mask = np.zeros(lum.shape + (3,), np.float32)
    mask[..., 0] = skin
    mask[..., 1] = iris
    iris_lum = float(np.median(lum[iris > 0.5])) if (iris > 0.5).any() else 0.1
    return mask, clean, [float(v) for v in skin_ref], max(iris_lum, 0.03)


def build(sex, welded, wtri, vmap, uv, tri, img, size=1024, log=print):
    pos = welded[vmap]
    P, ok = texel_positions(uv, tri, pos, size)
    mask, clean, skin_ref, iris_lum = masks(sex, P, ok, img)
    brows = draw_brows(sex, P, ok)
    # the texture outside the charts: grow every map a little so mipmaps never pull in black
    mask = T.dilate(mask, ok, 6)
    # the padding around the charts still holds the old colours (the painted brows): grow the edited colour over it
    clean = T.dilate(clean.astype(np.float32), ok, 24)
    brows = T.dilate(brows, ok, 6)
    m = morphs(sex, welded)
    log(f'face: iris texels {(mask[..., 1] > 0.5).sum()}, skin {(mask[..., 0] > 0.5).mean():.2f}, morph max {np.abs(m).max() * 1000:.1f} mm')
    return {'morph': m, 'color': np.clip(clean, 0, 1), 'mask': np.clip(mask, 0, 1), 'brows': np.clip(brows, 0, 1),
            'morphs': MORPHS, 'skinBase': skin_ref, 'irisBaseLum': iris_lum, 'browShapes': BROW_SHAPES, 'landmarks': LANDMARKS[sex]}
