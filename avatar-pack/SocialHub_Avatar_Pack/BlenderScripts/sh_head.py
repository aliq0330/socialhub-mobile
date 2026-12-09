"""Head: ring-loft skull mesh (horizontal edge loops, M verts per ring), facial feature displacement, eyes,
and the union with the neck of the body mesh."""
import math
import bmesh
import bpy
import numpy as np

import sh_spec as S


def _gauss(d2, r):
    return np.exp(-d2 / (2.0 * r * r))


def _interp_profile(prof, nrings):
    """Resample the control profile to nrings with smooth (cubic-ish) interpolation."""
    zs = np.array([p[0] for p in prof]); A = np.array([p[1] for p in prof]); B = np.array([p[2] for p in prof])
    C = np.array([p[3] for p in prof]); P = np.array([p[4] for p in prof])
    # parameter u along profile (arc-like) to keep density near the face: denser at the middle
    u = np.linspace(0, 1, nrings)
    zq = zs[0] + (zs[-1] - zs[0]) * (0.5 - 0.5 * np.cos(np.pi * u)) * 0.35 + (zs[-1] - zs[0]) * u * 0.65
    zq[0], zq[-1] = zs[0], zs[-1]

    def sm(v):
        # monotone cubic (Catmull-Rom on non-uniform) via numpy: use np.interp on a pre-smoothed dense grid
        dense = np.linspace(zs[0], zs[-1], 400)
        lin = np.interp(dense, zs, v)
        k = 25
        ker = np.hanning(2 * k + 1); ker /= ker.sum()
        pad = np.pad(lin, k, mode="edge")
        sm_ = np.convolve(pad, ker, mode="valid")
        sm_[0], sm_[-1] = v[0], v[-1]
        return np.interp(zq, dense, sm_)
    return zq, sm(A), sm(B), sm(C), sm(P)


def build_head(sex, M=96, rings=76, name="Head"):
    prof = S.head_profile(sex)
    zq, A, B, C, P = _interp_profile(prof, rings)
    me = bpy.data.meshes.new(name + "_mesh")
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bm = bmesh.new()
    ringv = []
    for k in range(rings):
        row = []
        for i in range(M):
            th = 2 * math.pi * i / M          # th=0 -> +x, th=pi/2 -> +y (back), th=-pi/2 -> -y (front)
            c, s_ = math.cos(th), math.sin(th)
            p = P[k]
            x = A[k] * np.sign(c) * abs(c) ** (2.0 / p)
            y = C[k] + B[k] * np.sign(s_) * abs(s_) ** (2.0 / p)
            row.append(bm.verts.new((x, y, zq[k])))
        ringv.append(row)
    for k in range(rings - 1):
        for i in range(M):
            bm.faces.new((ringv[k][i], ringv[k][(i + 1) % M], ringv[k + 1][(i + 1) % M], ringv[k + 1][i]))
    bm.faces.new(list(reversed(ringv[0])))
    bm.faces.new(ringv[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return ob


def _arr(ob):
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get("co", co)
    nr = np.empty(n * 3); me.vertices.foreach_get("normal", nr)
    return co.reshape(n, 3), nr.reshape(n, 3)


def face_features(ob, sex):
    h = S.head_frame(sex)
    male = sex == "male"
    co, nr = _arr(ob)
    n = len(co)

    def fy(x, z):
        return S.head_surface_y(sex, x, z, -1)[0]

    def sidex(z):
        return S.head_surface_y(sex, 0.0, z, -1)[1]

    ex, ez = h["eye_x"], h["eye_z"]
    mz, nz, bz = h["mouth_z"], h["nose_z"], h["brow_z"]
    F = []

    def add(x, z, r, a, dy=0.0):
        F.append(((x, fy(x, z) + dy, z), r, a))
    for s in (1, -1):
        add(s * 0.030, bz - 0.002, 0.022, 0.0050 if male else 0.0035)           # brow ridge
        add(s * 0.052, bz - 0.006, 0.016, 0.0035 if male else 0.0020, 0.012)     # brow tail
        add(s * ex, ez, 0.0160, -0.0210, 0.002)                                   # eye socket
        add(s * ex, ez + 0.0125, 0.0100, 0.0015)                                  # upper lid fold
        add(s * ex, ez - 0.021, 0.014, 0.0030)                                    # under-eye bulge
        add(s * 0.046, ez - 0.032, 0.022, 0.0070 if male else 0.0100, 0.012)     # cheekbone
        add(s * 0.048, mz + 0.002, 0.016, -0.0035, 0.018)                         # cheek hollow
        add(s * 0.017, nz - 0.012, 0.0085, 0.0095)                                # nostril wings
        add(s * 0.019, mz - 0.001, 0.0115, -0.0030)                               # mouth corners
        add(s * 0.029, mz + 0.006, 0.0150, 0.0035, 0.004)                         # nasolabial fullness
        add(s * 0.050, h["chin_z"] + 0.026, 0.026, 0.0070 if male else 0.0020, 0.030)   # jaw angle
    # nose
    add(0, nz + 0.030, 0.0115, 0.0085)
    add(0, nz + 0.012, 0.0105, 0.0070)
    add(0, nz - 0.004, 0.0125, 0.0170 if male else 0.0140)
    # lips
    add(0, mz + 0.012, 0.0070, -0.0020)                   # philtrum
    add(0, mz + 0.0050, 0.0165, 0.0085)                  # upper lip
    add(0, mz - 0.0100, 0.0175, 0.0100 if not male else 0.0080)   # lower lip
    for x in np.linspace(-0.027, 0.027, 9):              # mouth line groove
        add(x, mz - 0.0025 + 0.012 * (abs(x) / 0.027) ** 2 * 0.5, 0.0058, -0.0040)
    # chin
    add(0, h["chin_z"] + 0.016, 0.021, 0.0125 if male else 0.0085, 0.004)
    add(0, h["chin_z"] + 0.034, 0.014, -0.0030)           # mentolabial fold
    # ears
    for s in (1, -1):
        zc = h["ear_z"] + 0.002
        F.append(((s * (sidex(zc) + 0.0), h["cy"] + 0.020, zc), 0.017, 0.0105))
        F.append(((s * (sidex(zc) + 0.0), h["cy"] + 0.019, zc), 0.0090, -0.0050))
    disp = np.zeros(n)
    for c, r, a in F:
        d2 = ((co - np.array(c)) ** 2).sum(1)
        disp += a * _gauss(d2, r)
    # forehead flatten/forward for male, jaw width tweak
    co2 = co + nr * disp[:, None]
    ob.data.vertices.foreach_set("co", co2.ravel())
    ob.data.update()
    return ob


def build_eye(sex, side, name):
    h = S.head_frame(sex)
    r = 0.0128 if sex == "male" else 0.0124
    sx = 1 if side == "L" else -1
    ex, ez = h["eye_x"], h["eye_z"]
    y_surface = S.head_surface_y(sex, ex, ez, -1)[0]
    y = y_surface + 0.0036          # centre sits behind the skin plane so the front half pokes through the socket
    bm = bmesh.new()
    bm.loops.layers.uv.verify()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=r, calc_uvs=True)
    # rotate so the pupil pole points to -Y (forward):  UV sphere pole is +Z -> rotate -90 deg about X
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__("mathutils").Matrix.Rotation(math.radians(90), 3, "X"))
    me = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.location = (sx * ex, y, ez)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def union_with_body(body, head, voxel=None):
    """Boolean-union the head loft into the body (neck overlaps the head's lower volume)."""
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    mod = body.modifiers.new("U", "BOOLEAN")
    mod.operation = "UNION"
    mod.solver = "EXACT"
    mod.object = head
    bpy.ops.object.modifier_apply(modifier="U")
    bpy.data.objects.remove(head, do_unlink=True)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(body.data)
    bm.free()
    body.data.materials.clear()
    for p in body.data.polygons:
        p.use_smooth = True
    return body
