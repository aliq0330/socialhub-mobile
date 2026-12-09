"""Facial blend shapes (ARKit-named subset), skin colouring (vertex colours) and eye texture/material."""
import math
import bpy
import numpy as np

import sh_spec as S


def _arr(ob):
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get("co", co)
    return co.reshape(n, 3)


def _g(co, c, r):
    d2 = ((co - np.array(c)) ** 2).sum(1)
    return np.exp(-d2 / (2 * r * r))


def _ss(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class FaceCtx:
    def __init__(self, ob, sex, zshift=0.0):
        self.h = S.head_frame(sex)
        self.sex = sex
        self.co = _arr(ob)
        self.z0 = zshift
        h = self.h
        self.ez = h["eye_z"] + zshift
        self.ex = h["eye_x"]
        self.mz = h["mouth_z"] + zshift
        self.bz = h["brow_z"] + zshift
        self.nz = h["nose_z"] + zshift
        self.chin = h["chin_z"] + zshift
        self.fy = lambda x, z: S.head_surface_y(sex, x, z - zshift, -1)[0]
        self.head_mask = (self.co[:, 2] > self.chin - 0.03) & (self.co[:, 1] < 0.045)


def shapes(ctx):
    """Return {name: displacement (N,3)}.  Left = character left = +X."""
    co = ctx.co
    N = len(co)
    ex, ez, mz, bz, nz = ctx.ex, ctx.ez, ctx.mz, ctx.bz, ctx.nz
    out = {}
    face = ctx.head_mask & (co[:, 1] < ctx.h["cy"] - 0.02)     # front half of the head

    def D():
        return np.zeros((N, 3))

    def sgn(side):
        return 1 if side == "Left" else -1

    for side in ("Left", "Right"):
        s = sgn(side)
        ec = np.array([s * ex, ctx.fy(ex, ez), ez])
        near = np.exp(-(((co - ec) ** 2).sum(1)) / (2 * 0.020 ** 2)) * face
        up = (co[:, 2] > ez - 0.003)
        # blink: upper lid down over the globe, lower lid up a little
        d = D()
        lid_up = np.where(up, -(co[:, 2] - (ez - 0.006)) * 0.98, 0.0)
        lid_dn = np.where(~up, (ez - 0.006 - co[:, 2]) * 0.40, 0.0)
        d[:, 2] = (lid_up + lid_dn) * near
        d[:, 1] = -0.0300 * near ** 1.5      # lids travel over the globe (skin sits ~17mm behind the eyeball front at rest)
        out[f"eyeBlink{side}"] = d
        d = D(); d[:, 2] = np.where(up, 0.0050, -0.0025) * near; d[:, 1] = 0.0012 * near
        out[f"eyeWide{side}"] = d
        d = D()
        d[:, 2] = np.where(up, -0.0022, 0.0042) * near
        d[:, 2] += 0.0030 * _g(co, [s * 0.044, ec[1] + 0.012, ez - 0.026], 0.016) * face
        out[f"eyeSquint{side}"] = d
        # brows
        d = D(); w = _g(co, [s * 0.034, ctx.fy(0.034, bz), bz], 0.018) * face
        d[:, 2] = -0.0085 * w; d[:, 0] = -s * 0.0030 * w; d[:, 1] = -0.0018 * w
        out[f"browDown{side}"] = d
        d = D(); w = _g(co, [s * 0.056, ctx.fy(0.056, bz), bz], 0.018) * face
        d[:, 2] = 0.0095 * w
        out[f"browOuterUp{side}"] = d
        # mouth
        cor = np.array([s * 0.022, ctx.fy(0.022, mz), mz])
        wc = _g(co, cor, 0.014) * face
        wch = _g(co, [s * 0.040, ctx.fy(0.040, mz + 0.014), mz + 0.014], 0.020) * face
        d = D(); d[:, 0] = s * 0.0075 * wc + s * 0.0030 * wch; d[:, 2] = 0.0075 * wc + 0.0045 * wch; d[:, 1] = 0.0015 * wc
        out[f"mouthSmile{side}"] = d
        d = D(); d[:, 0] = s * 0.0020 * wc; d[:, 2] = -0.0085 * wc; d[:, 1] = 0.0010 * wc
        out[f"mouthFrown{side}"] = d
        d = D(); d[:, 0] = s * 0.0090 * wc
        out[f"mouthStretch{side}"] = d
        d = D(); d[:, 0] = s * 0.0020 * wc; d[:, 2] = 0.0050 * wc; d[:, 1] = -0.0030 * wc
        out[f"mouthDimple{side}"] = d
        lo = _g(co, [s * 0.012, ctx.fy(0.012, mz - 0.011), mz - 0.011], 0.014) * face
        d = D(); d[:, 2] = -0.0070 * lo
        out[f"mouthLowerDown{side}"] = d
        up_l = _g(co, [s * 0.012, ctx.fy(0.012, mz + 0.008), mz + 0.008], 0.014) * face
        d = D(); d[:, 2] = 0.0060 * up_l
        out[f"mouthUpperUp{side}"] = d
        d = D(); w = _g(co, [s * 0.018, ctx.fy(0.018, nz - 0.010), nz - 0.010], 0.011) * face
        d[:, 2] = 0.0050 * w; d[:, 1] = -0.0015 * w
        out[f"noseSneer{side}"] = d
        d = D(); w = _g(co, [s * 0.046, ctx.fy(0.046, ez - 0.030), ez - 0.030], 0.020) * face
        d[:, 2] = 0.0050 * w; d[:, 1] = -0.0020 * w
        out[f"cheekSquint{side}"] = d
        d = D(); w = _g(co, [s * 0.048, ctx.fy(0.048, mz + 0.012), mz + 0.012], 0.022) * face
        d[:, 0] = s * 0.0050 * w; d[:, 1] = -0.0100 * w
        out[f"cheekPuff{side}"] = d
        d = D(); w = _g(co, [s * 0.020, ctx.fy(0.020, mz - 0.004), mz - 0.004], 0.016) * face
        d[:, 1] = 0.0030 * w; d[:, 2] = -0.0015 * w
        out[f"mouthPress{side}"] = d
    # symmetric
    d = D(); w = _g(co, [0.0, ctx.fy(0, bz), bz + 0.002], 0.026) * face
    d[:, 2] = 0.0110 * w
    out["browInnerUp"] = d
    d = D(); w = _g(co, [0, ctx.fy(0, mz), mz], 0.032) * face
    d[:, 0] = -co[:, 0] * 0.38 * w; d[:, 1] = -0.0130 * w
    out["mouthPucker"] = d
    d = D(); w = _g(co, [0, ctx.fy(0, mz), mz], 0.030) * face
    d[:, 0] = -co[:, 0] * 0.28 * w; d[:, 1] = -0.0150 * w
    out["mouthFunnel"] = d
    d = D(); w = _g(co, [0, ctx.fy(0, mz), mz], 0.034) * face
    d[:, 0] = 0.0070 * w
    out["mouthLeft"] = d
    d2 = d.copy(); d2[:, 0] = -d[:, 0]
    out["mouthRight"] = d2
    d = D(); w = _g(co, [0, ctx.fy(0, mz - 0.012), mz - 0.012], 0.020) * face
    d[:, 2] = 0.0045 * w; d[:, 1] = 0.0040 * w
    out["mouthShrugLower"] = d
    d = D(); w = _g(co, [0, ctx.fy(0, mz + 0.006), mz + 0.006], 0.020) * face
    d[:, 2] = 0.0050 * w
    out["mouthShrugUpper"] = d
    # jaw (rotate lower face about the ear axis); chin moves down and back
    hinge_y, hinge_z = ctx.h["cy"] + 0.040, ctx.h["ear_z"] + ctx.z0 - 0.012
    m = _ss(-co[:, 2], -(mz + 0.004), -(mz - 0.010)) * ctx.head_mask * (np.abs(co[:, 0]) < 0.085)

    def jaw(ang):
        a = math.radians(ang)
        ry = co[:, 1] - hinge_y; rz = co[:, 2] - hinge_z
        ny = ry * math.cos(a) - rz * math.sin(a)
        nzz = ry * math.sin(a) + rz * math.cos(a)
        d = D(); d[:, 1] = (ny - ry) * m; d[:, 2] = (nzz - rz) * m
        return d
    out["jawOpen"] = jaw(15.0)
    d = D(); d[:, 1] = -0.0090 * m
    out["jawForward"] = d
    d = D(); d[:, 0] = 0.0070 * m
    out["jawLeft"] = d
    d = D(); d[:, 0] = -0.0070 * m
    out["jawRight"] = d
    return out


def add_shape_keys(ob, ctx):
    S_ = shapes(ctx)
    ob.shape_key_add(name="Basis", from_mix=False)
    base = _arr(ob)
    for nm, d in S_.items():
        sk = ob.shape_key_add(name=nm, from_mix=False)
        co = base + d
        sk.data.foreach_set("co", co.ravel())
    ob.data.update()
    return list(S_.keys())


# ----------------------------------------------------------------------------------------------
# Skin colouring (linear RGB vertex colours)
# ----------------------------------------------------------------------------------------------

def _lin(c):
    c = np.array(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def paint_skin(ob, ctx, skin_srgb, lip_srgb, brow_srgb, stubble=0.0, blush=0.5, hair_srgb=None):
    co = ctx.co
    N = len(co)
    base = _lin(skin_srgb)
    col = np.tile(base, (N, 1))
    face = ctx.head_mask & (co[:, 1] < ctx.h["cy"] - 0.0)
    ex, ez, mz, bz, nz = ctx.ex, ctx.ez, ctx.mz, ctx.bz, ctx.nz
    fy = ctx.fy

    def mix(w, c):
        nonlocal col
        w = np.clip(w, 0, 1)[:, None]
        col = col * (1 - w) + _lin(c) * w

    # subtle large-scale variation
    n1 = 0.5 + 0.5 * np.sin(co[:, 0] * 41 + co[:, 2] * 27) * np.sin(co[:, 1] * 33 + co[:, 2] * 19)
    col *= (1.0 - 0.035 * n1)[:, None]
    # cheeks / nose / ears blush
    for s in (1, -1):
        mix(_g(co, [s * 0.046, fy(0.046, ez - 0.036), ez - 0.036], 0.020) * blush * face, (0.88, 0.45, 0.40))
        mix(_g(co, [s * 0.075, 0.032, ctx.h["ear_z"] + ctx.z0], 0.018) * 0.35, (0.86, 0.50, 0.42))
    mix(_g(co, [0, fy(0, nz - 0.004), nz - 0.004], 0.014) * 0.45 * face, (0.88, 0.50, 0.44))
    # lips (anisotropic: wide and low)
    def ga(c, rx, rz):
        return np.exp(-(((co[:, 0] - c[0]) / rx) ** 2 + ((co[:, 2] - c[2]) / rz) ** 2) / 2.0)
    up_l = ga([0, 0, mz + 0.0055], 0.0155, 0.0062) * face
    lo_l = ga([0, 0, mz - 0.0100], 0.0140, 0.0072) * face
    mix((up_l + lo_l) * 0.95, lip_srgb)
    mix(ga([0, 0, mz - 0.0030], 0.0225, 0.0014) * face * 0.8, (0.42, 0.20, 0.19))   # mouth line
    # brows (thin arched strokes)
    for s in (1, -1):
        for (x, dz) in ((0.017, 0.001), (0.026, 0.0025), (0.035, 0.0035), (0.044, 0.0030), (0.052, 0.0010), (0.059, -0.0025)):
            mix(ga([s * x, 0, bz + dz], 0.0055, 0.0042) * (0.9 if hair_srgb is None else 0.9) * face, brow_srgb)
    # eye shadow / lash line
    for s in (1, -1):
        mix(ga([s * ex, 0, ez + 0.0105], 0.0120, 0.0034) * 0.50 * face, (0.20, 0.12, 0.10))
        mix(ga([s * ex, 0, ez - 0.0105], 0.0100, 0.0025) * 0.22 * face, (0.40, 0.25, 0.22))
        mix(ga([s * (ex - 0.001), 0, ez + 0.020], 0.014, 0.006) * 0.10 * face, (0.45, 0.30, 0.28))
    # stubble / beard shadow: soft, jaw + upper lip, cut out around the lips
    if stubble > 0:
        zlo = _ss(co[:, 2], ctx.chin - 0.012, ctx.chin + 0.010)
        zhi = 1.0 - _ss(co[:, 2], mz + 0.020, mz + 0.034)
        side = _ss(0.080 - np.abs(co[:, 0]), 0.0, 0.040)
        front = _ss(ctx.h["cy"] - 0.015 - co[:, 1], 0.0, 0.050)
        lipcut = 1.0 - np.clip(ga([0, 0, mz - 0.003], 0.024, 0.0105) * 1.3, 0, 1)
        w = zlo * zhi * side * (0.55 + 0.45 * front) * lipcut * ctx.head_mask
        mix(w * stubble * 0.30, (0.42, 0.30, 0.26))
    me = ob.data
    ca = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    rgba = np.concatenate([col, np.ones((N, 1))], axis=1)
    ca.data.foreach_set("color", rgba.ravel())
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = list(me.color_attributes.keys()).index("Col")


def make_eye_image(path, iris_srgb=(0.36, 0.22, 0.10), size=512):
    from PIL import Image, ImageDraw, ImageFilter
    w = size; h = size
    img = np.zeros((h, w, 3), float)
    v = np.linspace(0, 1, h)[:, None] * np.ones((1, w))      # 0 top .. 1 bottom (top = pole = forward)
    u = np.ones((h, 1)) * np.linspace(0, 1, w)[None, :]
    sclera = np.array([0.93, 0.91, 0.90])
    ir = np.array(iris_srgb)
    rng = np.random.default_rng(4)
    streak = 0.5 + 0.5 * np.sin(u * 2 * np.pi * 36 + rng.random() * 6) * np.sin(u * 2 * np.pi * 11)
    iris_t = np.clip((v - 0.05) / 0.11, 0, 1)
    iris_col = ir[None, None, :] * (0.65 + 0.55 * streak[..., None]) * (1.15 - 0.35 * iris_t[..., None])
    img[:] = sclera
    is_iris = v < 0.165
    img = np.where(is_iris[..., None], iris_col, img)
    pupil = v < 0.058
    img = np.where(pupil[..., None], np.array([0.01, 0.01, 0.012]), img)
    ramp = np.clip(1 - np.abs(v - 0.158) / 0.022, 0, 1)
    img = img * (1 - 0.85 * ramp[..., None])
    # faint veins in sclera
    img = np.where((v > 0.18)[..., None], img * (1 - 0.04 * streak[..., None]), img)
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(path)
    return path
