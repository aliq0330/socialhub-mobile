"""Humanoid armature (deform skeleton + IK/FK control layer) and weight computation.

Deform skeleton naming follows the brief (Root, Hips, Spine, Spine1, Spine2, Neck, Head, LeftShoulder, LeftArm,
LeftForeArm, LeftHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase ...) plus Mixamo-style finger names
(LeftHandIndex1 ...), LeftEye/RightEye.  Control bones are prefixed `ctl_` and are NOT exported to GLB.
"""
import math
import bpy
import numpy as np
from mathutils import Vector, Matrix, Quaternion

import sh_spec as S

FINGERS = ["Thumb", "Index", "Middle", "Ring", "Little"]


def bone_table(sex):
    """[(name, parent, head, tail, roll_axis, radius)]  deform bones only."""
    J = S.joints(sex)
    h = S.head_frame(sex)
    T = []
    V = Vector
    z_axis = (0, 0, 1)

    def add(name, parent, head, tail, align=None, radius=0.04):
        T.append((name, parent, V(head), V(tail), align, radius))
    add("Root", None, (0, 0.0, 0.0), (0, 0.0, 0.15), None, 0.05)
    add("Hips", "Root", J["Hips"], J["Spine"], None, 0.14)
    add("Spine", "Hips", J["Spine"], J["Spine1"], None, 0.13)
    add("Spine1", "Spine", J["Spine1"], J["Spine2"], None, 0.14)
    add("Spine2", "Spine1", J["Spine2"], J["Neck"], None, 0.15)
    add("Neck", "Spine2", J["Neck"], J["Head"], None, 0.055)
    add("Head", "Neck", J["Head"], J["HeadTop"], None, 0.09)
    for sg, side in (("L", "Left"), ("R", "Right")):
        sx = 1 if sg == "L" else -1
        eye = (sx * h["eye_x"], S.head_surface_y(sex, h["eye_x"], h["eye_z"], -1)[0] + 0.0036, h["eye_z"])
        add(f"{side}Eye", "Head", eye, (eye[0], eye[1] - 0.02, eye[2]), None, 0.013)
        add(f"{side}Shoulder", "Spine2", J[f"{side}Shoulder"], J[f"{side}Arm"], z_axis, 0.05)
        add(f"{side}Arm", f"{side}Shoulder", J[f"{side}Arm"], J[f"{side}ForeArm"], z_axis, 0.055)
        add(f"{side}ForeArm", f"{side}Arm", J[f"{side}ForeArm"], J[f"{side}Hand"], z_axis, 0.04)
        add(f"{side}Hand", f"{side}ForeArm", J[f"{side}Hand"], J[f"{side}HandEnd"], z_axis, 0.04)
        for f in ("Index", "Middle", "Ring", "Little"):
            prev = f"{side}Hand"
            for i in (1, 2, 3):
                nm = f"{side}Hand{f}{i}"
                head = J[f"{side}Hand{f}{i}"]
                tail = J[f"{side}Hand{f}{i + 1}"] if i < 3 else J[f"{side}Hand{f}End"]
                if i == 3:
                    tail = J[f"{side}Hand{f}4"]
                add(nm, prev, head, tail, z_axis, 0.010)
                prev = nm
        # thumb: metacarpal + two phalanges
        add(f"{side}HandThumb1", f"{side}Hand", J[f"{side}HandThumb1"], J[f"{side}HandThumb2"], z_axis, 0.014)
        add(f"{side}HandThumb2", f"{side}HandThumb1", J[f"{side}HandThumb2"], J[f"{side}HandThumb3"], z_axis, 0.013)
        add(f"{side}HandThumb3", f"{side}HandThumb2", J[f"{side}HandThumb3"], J[f"{side}HandThumbEnd"], z_axis, 0.011)
        add(f"{side}UpLeg", "Hips", J[f"{side}UpLeg"], J[f"{side}Leg"], None, 0.085)
        add(f"{side}Leg", f"{side}UpLeg", J[f"{side}Leg"], J[f"{side}Foot"], None, 0.058)
        add(f"{side}Foot", f"{side}Leg", J[f"{side}Foot"], J[f"{side}ToeBase"], None, 0.04)
        add(f"{side}ToeBase", f"{side}Foot", J[f"{side}ToeBase"], J[f"{side}ToeEnd"], None, 0.03)
    return T


def build_armature(sex, name):
    arm = bpy.data.armatures.new(name + "_arm")
    ob = bpy.data.objects.new(name, arm)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.edit_bones
    T = bone_table(sex)
    for nm, par, head, tail, align, rad in T:
        b = eb.new(nm)
        b.head = head
        b.tail = tail
        if (tail - head).length < 1e-4:
            b.tail = head + Vector((0, 0, 0.02))
        b.use_deform = True
    for nm, par, head, tail, align, rad in T:
        b = eb[nm]
        if par:
            b.parent = eb[par]
            if nm.startswith(("LeftHand", "RightHand")) is False and par not in ("Root",):
                b.use_connect = False
    for nm, par, head, tail, align, rad in T:
        if align is not None:
            eb[nm].align_roll(Vector(align))
    # --- control layer (not exported) -------------------------------------------------------------
    J = S.joints(sex)
    ctl = {}

    def c(nm, head, tail, par="Root"):
        b = eb.new(nm)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.use_deform = False
        b.parent = eb[par]
        ctl[nm] = b
        return b
    for sg, side in (("L", "Left"), ("R", "Right")):
        h = J[f"{side}Hand"]
        c(f"ctl_IK_Hand.{sg}", h, (h[0] + (0.06 if sg == "L" else -0.06), h[1], h[2]))
        f = J[f"{side}Foot"]
        c(f"ctl_IK_Foot.{sg}", (f[0], f[1], 0.0), (f[0], f[1] - 0.12, 0.0))
        e = J[f"{side}ForeArm"]
        c(f"ctl_Pole_Elbow.{sg}", (e[0], e[1] + 0.35, e[2]), (e[0], e[1] + 0.42, e[2]))
        k = J[f"{side}Leg"]
        c(f"ctl_Pole_Knee.{sg}", (k[0], k[1] - 0.45, k[2]), (k[0], k[1] - 0.52, k[2]))
    hp = J["Hips"]
    c("ctl_Pelvis", (0, 0.0, hp[2]), (0, -0.12, hp[2]))
    c("ctl_Chest", (0, 0.0, J["Spine2"][2]), (0, -0.12, J["Spine2"][2]), par="Root")
    c("ctl_Head", (0, 0.0, J["Head"][2]), (0, -0.12, J["Head"][2]))
    c("ctl_EyeAim", (0, -0.45, S.head_frame(sex)["eye_z"]), (0, -0.50, S.head_frame(sex)["eye_z"]))
    bpy.ops.object.mode_set(mode="OBJECT")
    # ----- constraints: IK (influence driven by custom property, default FK = 0) ---------------------
    bpy.ops.object.mode_set(mode="POSE")
    ob["IK_Arm_L"] = 0.0
    ob["IK_Arm_R"] = 0.0
    ob["IK_Leg_L"] = 0.0
    ob["IK_Leg_R"] = 0.0
    for sg, side in (("L", "Left"), ("R", "Right")):
        pb = ob.pose.bones
        for lower, tgt, pole, chain, prop in (
            (f"{side}ForeArm", f"ctl_IK_Hand.{sg}", f"ctl_Pole_Elbow.{sg}", 2, f"IK_Arm_{sg}"),
            (f"{side}Leg", f"ctl_IK_Foot.{sg}", f"ctl_Pole_Knee.{sg}", 2, f"IK_Leg_{sg}"),
        ):
            con = pb[lower].constraints.new("IK")
            con.name = "IK"
            con.target = ob
            con.subtarget = tgt
            con.pole_target = ob
            con.pole_subtarget = pole
            con.pole_angle = math.radians(-90 if "Arm" in prop else -90)
            con.chain_count = chain
            con.influence = 0.0
            dr = con.driver_add("influence").driver
            dr.type = "AVERAGE"
            v = dr.variables.new()
            v.name = "ik"
            v.targets[0].id = ob
            v.targets[0].data_path = f'["{prop}"]'
        # foot copies rotation of the IK foot control when IK is on
        con = pb[f"{side}Foot"].constraints.new("COPY_ROTATION")
        con.name = "IK_FootRot"
        con.target = ob
        con.subtarget = f"ctl_IK_Foot.{sg}"
        con.influence = 0.0
        dr = con.driver_add("influence").driver
        dr.type = "AVERAGE"
        v = dr.variables.new(); v.name = "ik"
        v.targets[0].id = ob; v.targets[0].data_path = f'["IK_Leg_{sg}"]'
    # eye aim (Damped Track) — optional, off by default
    ob["EyeAim"] = 0.0
    for side in ("Left", "Right"):
        con = ob.pose.bones[f"{side}Eye"].constraints.new("DAMPED_TRACK")
        con.name = "EyeAim"
        con.target = ob
        con.subtarget = "ctl_EyeAim"
        con.influence = 0.0
        dr = con.driver_add("influence").driver
        dr.type = "AVERAGE"
        v = dr.variables.new(); v.name = "e"
        v.targets[0].id = ob; v.targets[0].data_path = '["EyeAim"]'
    # control bone display
    for b in ob.pose.bones:
        if b.name.startswith("ctl_"):
            b.custom_shape_scale_xyz = (1, 1, 1)
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.display_type = "OCTAHEDRAL"
    return ob


def deform_bone_names(arm):
    return [b.name for b in arm.data.bones if b.use_deform]


# ------------------------------------------------------------------------------------------------
# Weights
# ------------------------------------------------------------------------------------------------

def _seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(float(ab @ ab), 1e-12), 0.0, 1.0)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1), t


def compute_weights(coords, edges, bones, only=None, sharp=0.55, smooth_iter=6, lam=0.5, extra_mask=None):
    """coords (N,3); edges (E,2); bones: list of (name, head, tail, radius).
    Returns (names, W[N,B]) with W rows normalised, max 4 influences."""
    N = len(coords)
    names = [b[0] for b in bones]
    D = np.empty((N, len(bones)))
    for j, (nm, h, t, r) in enumerate(bones):
        d, tt = _seg_dist(coords, np.array(h, float), np.array(t, float))
        D[:, j] = d / r
    dmin = D.min(1, keepdims=True)
    Wt = np.clip(1.0 - (D - dmin) / sharp, 0.0, None) ** 2
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9)
    if edges is not None and smooth_iter:
        a, b = edges[:, 0], edges[:, 1]
        deg = np.bincount(np.concatenate([a, b]), minlength=N).astype(float)
        for _ in range(smooth_iter):
            acc = np.zeros_like(Wt)
            np.add.at(acc, a, Wt[b])
            np.add.at(acc, b, Wt[a])
            Wt = (1 - lam) * Wt + lam * acc / np.maximum(deg[:, None], 1)
    # keep top 4
    idx = np.argsort(-Wt, axis=1)[:, 4:]
    np.put_along_axis(Wt, idx, 0.0, axis=1)
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9)
    return names, Wt


def mesh_edges(ob):
    me = ob.data
    e = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", e)
    return e.reshape(-1, 2)


def apply_weights(ob, names, W, thresh=0.003):
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    for j, nm in enumerate(names):
        col = W[:, j]
        idx = np.nonzero(col > thresh)[0]
        if len(idx) == 0:
            continue
        vg = ob.vertex_groups.new(name=nm)
        for i in idx.tolist():
            vg.add([i], float(col[i]), "REPLACE")


def weight_whole_mesh(ob, sex, armature, only_bones=None, **kw):
    T = bone_table(sex)
    bones = [(n, h, t, r) for n, p, h, t, a, r in T if n != "Root" and (only_bones is None or n in only_bones)]
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get("co", co); co = co.reshape(n, 3)
    names, W = compute_weights(co, mesh_edges(ob), bones, **kw)
    apply_weights(ob, names, W)
    return names, W


def bind(ob, armature):
    ob.parent = armature
    for m in list(ob.modifiers):
        if m.type == "ARMATURE":
            ob.modifiers.remove(m)
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = armature
    ob.matrix_parent_inverse = armature.matrix_world.inverted()


def bind_rigid(ob, armature, bone):
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
    bind(ob, armature)


# ------------------------------------------------------------------------------------------------
# Posing helpers (world-axis deltas expressed in bone-local space)
# ------------------------------------------------------------------------------------------------

def _rest_rot(arm, bone):
    return arm.data.bones[bone].matrix_local.to_quaternion()


def rot(arm, bone, axis, deg):
    """Rotate `bone` about a world-space axis by deg, relative to its rest orientation (parent-relative)."""
    pb = arm.pose.bones[bone]
    ax = Vector(axis).normalized()
    D = Quaternion(ax, math.radians(deg))
    Rc = _rest_rot(arm, bone)
    q = Rc.inverted() @ D @ Rc
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = q


def rot_multi(arm, bone, rots):
    """rots = [(axis, deg), ...] applied in order (each in world axes)."""
    D = Quaternion((1, 0, 0, 0))
    for axis, deg in rots:
        D = Quaternion(Vector(axis).normalized(), math.radians(deg)) @ D
    Rc = _rest_rot(arm, bone)
    pb = arm.pose.bones[bone]
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = Rc.inverted() @ D @ Rc


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)


def copy_weights_from(src, dst):
    """Copy skin weights to `dst` from the nearest vertex of `src` (garments follow the body exactly)."""
    from mathutils import kdtree
    me = src.data
    kd = kdtree.KDTree(len(me.vertices))
    for v in me.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    names = {g.index: g.name for g in src.vertex_groups}
    for g in list(dst.vertex_groups):
        dst.vertex_groups.remove(g)
    groups = {}
    for v in dst.data.vertices:
        _, i, _ = kd.find(v.co)
        for ge in me.vertices[i].groups:
            nm = names[ge.group]
            if nm not in groups:
                groups[nm] = dst.vertex_groups.new(name=nm)
            groups[nm].add([v.index], ge.weight, "REPLACE")
