"""SocialHub avatar pack: body specification (single source of truth).

Units: metres. Blender axes: +Z up, character faces -Y, character LEFT is +X.
(glTF export maps this to +Y up, facing +Z.)

The same joint table drives (a) the Skin-modifier graph that grows the body mesh and
(b) the armature, so mesh and rig always agree.  Everything here is pure Python (no bpy).
"""

# ---------------------------------------------------------------------------------------------
# Male template.  Left-side entries are authored; right side is mirrored (x -> -x).
# (name, (x, y, z), (radius_x, radius_y))     radius = Skin-modifier half extents
# ---------------------------------------------------------------------------------------------
CENTER = [
    ("pelvis", (0, 0.000, 0.945), (0.158, 0.110)),
    ("waist",  (0, 0.000, 1.100), (0.128, 0.092)),
    ("ribs",   (0, 0.000, 1.235), (0.152, 0.104)),
    ("chest",  (0, 0.005, 1.360), (0.190, 0.120)),
    ("uchest", (0, 0.000, 1.455), (0.178, 0.100)),
    ("neck0",  (0, 0.004, 1.520), (0.064, 0.066)),
    ("neck1",  (0, 0.007, 1.585), (0.050, 0.054)),
    ("neck2",  (0, 0.010, 1.625), (0.046, 0.050)),
]
CENTER_EDGES = [("pelvis", "waist"), ("waist", "ribs"), ("ribs", "chest"), ("chest", "uchest"),
                ("uchest", "neck0"), ("neck0", "neck1"), ("neck1", "neck2")]

# Left side nodes (suffix _L is added; mirrored copy gets _R).
SIDE = [
    # shoulder girdle + arm (T-pose, along +X at z=1.455)
    ("clav",  (0.105, 0.000, 1.482), (0.052, 0.068)),
    ("delt",  (0.208, 0.000, 1.452), (0.064, 0.064)),
    ("biceps", (0.335, 0.000, 1.452), (0.050, 0.050)),
    ("elbow", (0.470, 0.000, 1.452), (0.040, 0.040)),
    ("fore",  (0.575, 0.000, 1.452), (0.038, 0.034)),
    ("wrist", (0.722, 0.000, 1.452), (0.030, 0.021)),
    # hand: knuckle row + fingers
    ("palm",  (0.785, 0.000, 1.448), (0.036, 0.013)),
    ("mcp_i", (0.838, -0.033, 1.448), (0.011, 0.011)),
    ("mcp_m", (0.842, -0.011, 1.448), (0.011, 0.011)),
    ("mcp_r", (0.838, 0.011, 1.448), (0.011, 0.011)),
    ("mcp_p", (0.830, 0.032, 1.448), (0.010, 0.010)),
    # legs
    ("hip",   (0.080, 0.000, 0.930), (0.094, 0.096)),
    ("thigh", (0.090, 0.000, 0.730), (0.090, 0.094)),
    ("knee",  (0.092, 0.006, 0.505), (0.062, 0.064)),
    ("calf",  (0.092, 0.018, 0.350), (0.058, 0.064)),
    ("ankle", (0.090, 0.012, 0.0945), (0.036, 0.038)),
    ("heel",  (0.090, 0.050, 0.0375), (0.034, 0.032)),
    ("ball",  (0.090, -0.125, 0.0234), (0.044, 0.024)),
    ("toe",   (0.090, -0.205, 0.0134), (0.040, 0.016)),
]
SIDE_EDGES = [("uchest", "clav"), ("clav", "delt"), ("delt", "biceps"), ("biceps", "elbow"),
              ("elbow", "fore"), ("fore", "wrist"), ("wrist", "palm"),
              ("palm", "mcp_i"), ("palm", "mcp_m"), ("palm", "mcp_r"), ("palm", "mcp_p"),
              ("mcp_i", "mcp_m"), ("mcp_m", "mcp_r"), ("mcp_r", "mcp_p"),
              ("pelvis", "hip"), ("hip", "thigh"), ("thigh", "knee"), ("knee", "calf"),
              ("calf", "ankle"), ("ankle", "heel"), ("ankle", "ball"), ("ball", "toe")]

# Fingers: (finger, [joint positions after the MCP], radii).  Hand palm is facing down, fingers +X.
# Positions relative to the owning mcp node are generated in finger_chain().
FINGERS = {
    "Index":  dict(mcp="mcp_i", lengths=(0.040, 0.024, 0.020), dy=-0.003, r=0.0085),
    "Middle": dict(mcp="mcp_m", lengths=(0.044, 0.028, 0.021), dy=-0.001, r=0.0090),
    "Ring":   dict(mcp="mcp_r", lengths=(0.040, 0.026, 0.020), dy=0.001, r=0.0085),
    "Little": dict(mcp="mcp_p", lengths=(0.032, 0.020, 0.018), dy=0.004, r=0.0075),
}
# Thumb: starts near the wrist, points forward-out then bends.  3 bones: metacarpal + 2 phalanges.
THUMB = dict(
    start=(0.752, -0.030, 1.442),
    pts=[(0.795, -0.050, 1.436), (0.826, -0.070, 1.430), (0.848, -0.083, 1.426), (0.864, -0.093, 1.423)],
    r=(0.013, 0.0115, 0.0105, 0.0095),
)

# Per-node scale factors applied for FEMALE (relative to male template).
# 'z' scales height, 'x' widens/narrows laterally (positions), 'r' multiplies both radii (or (rx, ry)).
FEMALE_SCALE_Z = 168.0 / 178.0
FEMALE_NODE = {
    # torso
    "pelvis": dict(r=(0.98, 0.92)),
    "waist":  dict(r=(0.82, 0.88)),
    "ribs":   dict(r=(0.78, 0.88)),
    "chest":  dict(r=(0.76, 0.88)),
    "uchest": dict(r=(0.78, 0.90)),
    "neck0":  dict(r=(0.82, 0.82)),
    "neck1":  dict(r=(0.82, 0.82)),
    "neck2":  dict(r=(0.82, 0.82)),
    # arms
    "clav": dict(x=0.84, r=(0.82, 0.82)),
    "delt": dict(x=0.83, r=(0.80, 0.80)),
    "biceps": dict(x=0.83, r=(0.80, 0.80)),
    "elbow": dict(x=0.83, r=(0.82, 0.82)),
    "fore": dict(x=0.83, r=(0.82, 0.82)),
    "wrist": dict(x=0.83, r=(0.80, 0.80)),
    "palm": dict(x=0.83, r=(0.84, 0.88)),
    "mcp_i": dict(x=0.83, r=(0.86, 0.86)), "mcp_m": dict(x=0.83, r=(0.86, 0.86)),
    "mcp_r": dict(x=0.83, r=(0.86, 0.86)), "mcp_p": dict(x=0.83, r=(0.86, 0.86)),
    # legs
    "hip": dict(x=0.97, r=(0.93, 0.92)),
    "thigh": dict(x=0.97, r=(0.90, 0.90)),
    "knee": dict(x=0.97, r=(0.88, 0.88)),
    "calf": dict(x=0.98, r=(0.86, 0.86)),
    "ankle": dict(x=0.98, r=(0.82, 0.82)),
    "heel": dict(x=0.98, r=(0.84, 0.84)),
    "ball": dict(x=0.98, r=(0.88, 0.88)),
    "toe": dict(x=0.98, r=(0.88, 0.88)),
}
FEMALE_ARM_SCALE = 0.83          # lateral scale of everything on the arm / hand (T-pose arm span)
FEMALE_FOOT_SCALE = 0.90         # foot length scale (y of heel/ball/toe)

# Deform-bone hierarchy.  (name, parent, head, tail) with joint names resolved by joints().
# Names follow the brief (Hips/Spine/.../LeftUpLeg...) plus Mixamo-style finger names.
FINGER_NAMES = ["Thumb", "Index", "Middle", "Ring", "Little"]


def _mirror(p):
    return (-p[0], p[1], p[2])


def build_nodes(sex):
    """Return (nodes, edges): nodes = {name: ((x,y,z),(rx,ry))}.  Includes finger chains."""
    dyn = []
    nodes = {}
    for n, p, r in CENTER:
        nodes[n] = (p, r)
    side = {}
    for n, p, r in SIDE:
        side[n] = (p, r)
    # fingers
    fch = {}
    for fname, f in FINGERS.items():
        mx, my, mz = side[f["mcp"]][0]
        pts, x = [], mx
        for i, L in enumerate(f["lengths"]):
            x += L
            pts.append((x, my + f["dy"] * (i + 1), mz - 0.0015 * (i + 1)))
        fch[fname] = (f["mcp"], pts, f["r"])
    for fname, (mcp, pts, r) in fch.items():
        prev = mcp
        for i, p in enumerate(pts):
            nm = f"f{fname}{i + 1}"
            rr = r * (1.0 - 0.08 * i)
            side[nm] = (p, (rr, rr))
            dyn.append((prev, nm))
            prev = nm
    # thumb
    prev = "wrist"
    for i, p in enumerate(THUMB["pts"]):
        nm = f"fThumb{i + 1}"
        side[nm] = (p, (THUMB["r"][i], THUMB["r"][i]))
        dyn.append((prev if i > 0 else "palm", nm))
        prev = nm

    if sex == "female":
        nodes2 = {}
        for n, (p, r) in nodes.items():
            nodes2[n] = _fem(n, p, r)
        nodes = nodes2
        side2 = {}
        for n, (p, r) in side.items():
            side2[n] = _fem(n, p, r, finger=n.startswith("f"))
        side = side2
    for n, (p, r) in side.items():
        nodes[n + "_L"] = (p, r)
        nodes[n + "_R"] = (_mirror(p), r)
    edges = list(CENTER_EDGES)
    for a, b in SIDE_EDGES + dyn:
        for s in ("L", "R"):
            edges.append((_nn(a, s, side), _nn(b, s, side)))
    return nodes, edges



def _nn(n, s, side):
    return f"{n}_{s}" if n in side else n


def _fem(n, p, r, finger=False):
    x, y, z = p
    z = z * FEMALE_SCALE_Z
    spec = FEMALE_NODE.get(n, {})
    key = n
    if finger:
        spec = dict(x=FEMALE_ARM_SCALE, r=(0.86, 0.86))
    if "x" in spec:
        x = x * spec["x"]
    # keep arm height tied to shoulder height
    if finger or n in ("clav", "delt", "biceps", "elbow", "fore", "wrist", "palm", "mcp_i", "mcp_m", "mcp_r", "mcp_p"):
        z = 1.455 * FEMALE_SCALE_Z + (p[2] - 1.452) * 0.85
    if n in ("heel", "ball", "toe"):
        y = y * FEMALE_FOOT_SCALE
    rr = spec.get("r", (1.0, 1.0))
    if isinstance(rr, (int, float)):
        rr = (rr, rr)
    # limbs slimmer overall
    return ((x, y, z), (r[0] * rr[0] * (0.97 if n.startswith("f") else 1.0), r[1] * rr[1] * 0.97))


# ---- joint table for the armature -------------------------------------------------------------

def joints(sex):
    """World positions of rig joints for the given sex (T-pose)."""
    nodes, _ = build_nodes(sex)
    P = {k: v[0] for k, v in nodes.items()}
    J = {}
    z0 = P["pelvis"][2]
    J["Hips"] = (0, 0.0, z0 + 0.025 * (1 if sex == "male" else 0.95))
    J["Spine"] = (0, 0.0, P["waist"][2])
    J["Spine1"] = (0, 0.0, P["ribs"][2] + 0.005)
    J["Spine2"] = (0, 0.002, P["chest"][2] + 0.01)
    J["Neck"] = (0, P["neck0"][1], P["neck0"][2] - 0.012)
    J["Head"] = (0, P["neck1"][1], P["neck1"][2] + 0.005)
    J["HeadTop"] = (0, 0.011, S_TOP[sex])
    for s, sg in (("Left", "L"), ("Right", "R")):
        sx = 1 if sg == "L" else -1
        def g(k):
            return P[f"{k}_{sg}"]
        J[f"{s}Shoulder"] = (sx * 0.030, P["uchest"][1], g("clav")[2] + 0.004)
        J[f"{s}Arm"] = g("delt")
        J[f"{s}ForeArm"] = g("elbow")
        J[f"{s}Hand"] = g("wrist")
        J[f"{s}HandEnd"] = (g("mcp_m")[0] + 0.0, g("palm")[1], g("palm")[2])
        J[f"{s}UpLeg"] = (g("hip")[0], 0.0, g("hip")[2] - 0.005)
        J[f"{s}Leg"] = (g("knee")[0], g("knee")[1], g("knee")[2])
        J[f"{s}Foot"] = (g("ankle")[0], g("ankle")[1] - 0.004, g("ankle")[2])
        J[f"{s}ToeBase"] = (g("ball")[0], g("ball")[1], g("ball")[2] + 0.002)
        J[f"{s}ToeEnd"] = (g("toe")[0], g("toe")[1] - 0.012, g("toe")[2])
        # fingers (positions along the chain)
        for fname in ("Index", "Middle", "Ring", "Little"):
            mcp = FINGERS[fname]["mcp"]
            chain = [g(mcp)] + [g(f"f{fname}{i}") for i in (1, 2, 3)]
            for i, p in enumerate(chain):
                J[f"{s}Hand{fname}{i + 1}"] = p
            J[f"{s}Hand{fname}End"] = (chain[-1][0] + (0.012 if sx > 0 else -0.012), chain[-1][1], chain[-1][2])
        th = [g("palm")] if False else []
        tchain = [g(f"fThumb{i}") for i in (1, 2, 3, 4)]
        base = (sx * abs(THUMB["start"][0]) * (FEMALE_ARM_SCALE if sex == "female" else 1.0),
                THUMB["start"][1], tchain[0][2])
        J[f"{s}HandThumb1"] = base
        J[f"{s}HandThumb2"] = tchain[0]
        J[f"{s}HandThumb3"] = tchain[1]
        J[f"{s}HandThumbEnd"] = tchain[3]
        J[f"{s}HandThumb3_tip"] = tchain[2]
    # eyes
    return J


# ---- head: ring profile (z, half_width a, half_depth b, centre y, superellipse exponent) -------------
HEAD_PROFILE_M = [
    (1.560, 0.040, 0.044, 0.008, 2.0),
    (1.574, 0.057, 0.060, 0.011, 2.1),
    (1.590, 0.065, 0.077, 0.013, 2.2),
    (1.610, 0.071, 0.090, 0.014, 2.3),
    (1.640, 0.074, 0.098, 0.014, 2.4),
    (1.672, 0.077, 0.103, 0.013, 2.5),
    (1.702, 0.077, 0.104, 0.012, 2.5),
    (1.730, 0.071, 0.097, 0.011, 2.4),
    (1.756, 0.058, 0.080, 0.011, 2.3),
    (1.772, 0.038, 0.054, 0.011, 2.1),
    (1.780, 0.014, 0.020, 0.011, 2.0),
]


def head_profile(sex):
    if sex == "male":
        return HEAD_PROFILE_M
    s = FEMALE_SCALE_Z
    out = []
    top = HEAD_PROFILE_M[-1][0]
    for z, a, b, cy, p in HEAD_PROFILE_M:
        zz = 1.560 * s + 0.0 + (z - 1.560) * 0.92 + 0.0 if False else (1.560 * s + 0.004) + (z - 1.560) * 0.93
        out.append((zz, a * 0.92, b * 0.93, cy, p + 0.05))
    return out


def head_surface_y(sex, x, z, side=-1):
    """Front (side=-1) or back (+1) surface y of the head loft at height z and lateral x (metres)."""
    prof = head_profile(sex)
    zs = [r[0] for r in prof]
    import bisect
    z = min(max(z, zs[0]), zs[-1])
    k = max(1, min(len(prof) - 1, bisect.bisect_left(zs, z)))
    z0, a0, b0, c0, p0 = prof[k - 1]
    z1, a1, b1, c1, p1 = prof[k]
    t = 0 if z1 == z0 else (z - z0) / (z1 - z0)
    a = a0 + (a1 - a0) * t; b = b0 + (b1 - b0) * t; c = c0 + (c1 - c0) * t; p = p0 + (p1 - p0) * t
    q = min(abs(x) / a, 0.999)
    return c + side * b * (1 - q ** p) ** (1 / p), a


def head_frame(sex):
    """Face landmark heights/positions (metres)."""
    if sex == "male":
        return dict(cx=0.0, cy=0.012, cz=1.675, w=0.077, eye_z=1.682, eye_x=0.032, mouth_z=1.607, nose_z=1.640,
                    brow_z=1.704, chin_z=1.572, ear_z=1.664, top=1.78)
    p = head_profile(sex)
    f = (p[-1][0] - p[0][0]) / (1.78 - 1.560)
    def zz(z):
        return p[0][0] + (z - 1.560) * f
    return dict(cx=0.0, cy=0.012, cz=zz(1.675), w=0.071, eye_z=zz(1.682), eye_x=0.030, mouth_z=zz(1.607),
                nose_z=zz(1.640), brow_z=zz(1.704), chin_z=zz(1.574), ear_z=zz(1.664), top=p[-1][0])


SEX_HEIGHT = {"male": 1.78, "female": 1.68}
S_TOP = {"male": 1.78, "female": 1.68}
