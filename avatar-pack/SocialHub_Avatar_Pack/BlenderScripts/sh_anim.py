"""Procedural FK animation clips (test/starter set).  Deltas are expressed in the T-pose (rest) world frame and
composed down the hierarchy (see sh_rig.rot).  These are keyed FK clips, NOT motion-capture quality."""
import math
import bpy
from mathutils import Vector

import sh_rig as R

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
SIDES = (("Left", 1), ("Right", -1))
FING = ["Index", "Middle", "Ring", "Little"]


def _fingers(arm, curl, thumb=None):
    for side, s in SIDES:
        for i, f in enumerate(FING):
            c = curl * (0.8 + 0.15 * i)
            for k, w in ((1, 0.8), (2, 1.0), (3, 0.7)):
                R.rot(arm, f"{side}Hand{f}{k}", Y, s * c * w)
        t = curl * 0.35 if thumb is None else thumb
        R.rot(arm, f"{side}HandThumb2", Y, s * t)
        R.rot(arm, f"{side}HandThumb3", Y, s * t)


def _arms_down(arm, deg=72, bend=12, swing=(0, 0), fore_extra=(0, 0)):
    for (side, s), sw, fe in zip(SIDES, swing, fore_extra):
        R.rot_multi(arm, f"{side}Arm", [(Y, s * deg), (X, sw)])
        R.rot(arm, f"{side}ForeArm", Z, -s * (bend + fe))
        R.rot(arm, f"{side}Shoulder", Y, s * 6)


def _set_hips(arm, x=0.0, up=0.0, fwd=0.0):
    arm.pose.bones["Hips"].location = (x, up, fwd)


def pose_idle(arm, f, n):
    p = 2 * math.pi * f / n
    br = math.sin(p)
    _arms_down(arm, 72, 14 + 2 * br, swing=(1.5 * br, -1.5 * br))
    _fingers(arm, 22)
    R.rot(arm, "Spine1", X, -1.0 * br)
    R.rot(arm, "Spine2", X, -1.5 * br)
    R.rot(arm, "Head", X, 1.2 * br)
    R.rot(arm, "Head", Z, 3.0 * math.sin(p * 0.5)) if False else None
    _set_hips(arm, 0, 0.003 * br, 0)
    for side, s in SIDES:
        R.rot(arm, f"{side}UpLeg", Z, s * 1.5)


def _leg(arm, side, hip, knee, foot=None):
    R.rot(arm, f"{side}UpLeg", X, -hip)
    R.rot(arm, f"{side}Leg", X, knee)
    R.rot(arm, f"{side}Foot", X, (hip - knee) * 0.7 if foot is None else foot)


def pose_walk(arm, f, n, run=False):
    p = 2 * math.pi * f / n
    A = 46.0 if run else 26.0
    K = 95.0 if run else 50.0
    for (side, s), ph in zip(SIDES, (0.0, math.pi)):
        a = A * math.sin(p + ph)
        k = (8 if run else 5) + K * max(0.0, math.cos(p + ph + (0.35 if run else 0.5))) ** 1.4
        _leg(arm, side, a, k)
        R.rot(arm, f"{side}ToeBase", X, -0.25 * max(0, -math.sin(p + ph)) * 40)
    sw = 20.0 if run else 17.0
    bend = 85 if run else 15
    _arms_down(arm, 74, bend, swing=(sw * math.sin(p), -sw * math.sin(p)), fore_extra=(0, 0))
    _fingers(arm, 30 if run else 22)
    R.rot(arm, "Spine1", Z, 5 * math.sin(p))
    R.rot(arm, "Spine2", Z, 4 * math.sin(p))
    R.rot(arm, "Head", Z, -5 * math.sin(p))
    if run:
        R.rot(arm, "Spine", X, -7)
        R.rot(arm, "Spine1", X, -4)
    _set_hips(arm, 0.012 * math.sin(p), (0.045 if run else 0.018) * abs(math.cos(p)) - (0.06 if run else 0.025),
              -0.0)


def pose_run(arm, f, n):
    pose_walk(arm, f, n, run=True)


def pose_wave(arm, f, n):
    p = 2 * math.pi * f / n
    pose_idle(arm, f, n)
    # left arm up, forearm waving
    R.rot_multi(arm, "LeftArm", [(Z, -30), (Y, -35)])
    R.rot(arm, "LeftForeArm", Y, -(80 + 26 * math.sin(p * 2)))
    R.rot(arm, "LeftHand", Z, -14 * math.sin(p * 2 + 0.6))
    for i, fn in enumerate(FING):
        for k in (1, 2, 3):
            R.rot(arm, f"LeftHand{fn}{k}", Y, 6)
    R.rot(arm, "Head", Z, -6)


def pose_dance(arm, f, n):
    p = 2 * math.pi * f / n
    for (side, s), ph in zip(SIDES, (0.0, math.pi)):
        R.rot_multi(arm, f"{side}Arm", [(Y, -s * (35 + 25 * math.sin(p * 2 + ph))), (Z, -s * 10)])
        R.rot(arm, f"{side}ForeArm", Y, -s * (60 + 25 * math.sin(p * 2 + ph + 1.0)))
        _leg(arm, side, 14 * math.sin(p * 2 + ph + 1.57), 14 + 14 * (0.5 + 0.5 * math.sin(p * 2 + ph)))
    _fingers(arm, 14)
    R.rot(arm, "Spine1", Z, 10 * math.sin(p))
    R.rot(arm, "Spine2", Z, -10 * math.sin(p))
    R.rot(arm, "Head", Z, 8 * math.sin(p + 0.4))
    R.rot(arm, "Hips", Z, -8 * math.sin(p))
    _set_hips(arm, 0.045 * math.sin(p), 0.02 * math.cos(p * 4) - 0.03, 0)


def pose_celebrate(arm, f, n):
    p = 2 * math.pi * f / n
    jump = max(0.0, math.sin(p))
    for side, s in SIDES:
        R.rot_multi(arm, f"{side}Arm", [(Y, -s * (62 + 8 * math.sin(p * 2))), (Z, -s * 8)])
        R.rot(arm, f"{side}ForeArm", Y, -s * 12)
        _leg(arm, side, 8 * (1 - jump), 20 * (1 - jump) + 6 * jump, foot=-12 * jump)
    _fingers(arm, 20)
    R.rot(arm, "Head", X, -8)
    R.rot(arm, "Spine2", X, 4)
    _set_hips(arm, 0, 0.14 * jump - 0.05 * (1 - jump) * 0.5, 0)


def pose_sit(arm, f, n):
    _arms_down(arm, 66, 55, swing=(-30, -30))
    _fingers(arm, 20)
    for side, s in SIDES:
        _leg(arm, side, 90, 90, foot=0)
        R.rot_multi(arm, f"{side}UpLeg", [(X, -90), (Z, s * 4)])
    R.rot(arm, "Spine", X, 3)
    R.rot(arm, "Head", X, -4)
    _set_hips(arm, 0, -0.455, 0.045)


def pose_tpose(arm, f, n):
    pass


def pose_apose(arm, f, n):
    for side, s in SIDES:
        R.rot(arm, f"{side}Arm", Y, s * 42)
        R.rot(arm, f"{side}ForeArm", Z, -s * 6)
    _fingers(arm, 10)
    for side, s in SIDES:
        R.rot(arm, f"{side}UpLeg", Z, s * 4)


CLIPS = {
    # name: (fn, frames, fps, loop)
    "T_Pose": (pose_tpose, 1, 24, False),
    "A_Pose": (pose_apose, 1, 24, False),
    "Idle": (pose_idle, 96, 24, True),
    "Walking": (pose_walk, 24, 24, True),
    "Running": (pose_run, 16, 24, True),
    "Waving": (pose_wave, 48, 24, True),
    "Dancing": (pose_dance, 48, 24, True),
    "Celebrating": (pose_celebrate, 40, 24, True),
    "Sitting": (pose_sit, 1, 24, False),
}


def bake_clip(arm, name, only_bones=None):
    fn, n, fps, loop = CLIPS[name]
    if arm.animation_data is None:
        arm.animation_data_create()
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    frames = n if loop else max(n, 1)
    for f in range(frames):
        R.reset_pose(arm)
        fn(arm, f, n)
        for pb in arm.pose.bones:
            if pb.name.startswith("ctl_"):
                continue
            pb.keyframe_insert("rotation_quaternion", frame=f + 1)
            if pb.name in ("Hips", "Root"):
                pb.keyframe_insert("location", frame=f + 1)
    bpy.ops.object.mode_set(mode="OBJECT")
    act.use_fake_user = True
    act.use_frame_range = True
    act.frame_start = 1
    act.frame_end = max(frames, 1)
    act.use_cyclic = bool(loop)
    # push to an NLA track so every action exports as its own glTF animation
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 1, act)
    st.name = name
    arm.animation_data.action = None
    return act


def bake_all(arm, names=None):
    for nm in (names or CLIPS.keys()):
        bake_clip(arm, nm)
    R.reset_pose(arm)
