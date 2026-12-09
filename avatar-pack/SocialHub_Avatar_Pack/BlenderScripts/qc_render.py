"""QC renders from the saved .blend (Cycles CPU, headless).  python qc_render.py male|female [set]"""
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sh_anim
import sh_preview
import sh_rig
import sh_spec as S

PACK = os.path.abspath(os.path.join(HERE, ".."))
OUTFIT = {
    "male": ["Tee_White", "Jacket_Leather_Black", "Pants_Cargo_Black", "Sneakers_White", "Hair_Wavy_Brown", "Chain_Silver", "Watch"],
    "female": ["CropTop_Black", "Jacket_Beige", "Pants_Cargo_Black", "Boots_Black", "Hair_Bun_DarkBrown", "Necklace_Silver",
               "Earrings_Hoop_Gold"],
}


def setup(sex):
    Sx = sex.capitalize()
    bpy.ops.wm.open_mainfile(filepath=os.path.join(PACK, "Characters", Sx, "Source", f"SocialHub_{Sx}.blend"))
    arm = bpy.data.objects[f"SH_{Sx}_Armature"]
    arm.animation_data_clear()
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    sh_rig.reset_pose(arm)
    bpy.ops.object.mode_set(mode="OBJECT")
    return Sx, arm


def show(Sx, names, body=True):
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        n = o.name.replace(f"SH_{Sx}_", "")
        keep = (n in names) or (body and (n == "Body" or n.startswith("Eye")))
        o.hide_render = not keep
        o.hide_viewport = not keep


def pose(arm, fn, f=0, n=24):
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    sh_rig.reset_pose(arm)
    fn(arm, f, n)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()


def set_shape(Sx, **vals):
    body = bpy.data.objects[f"SH_{Sx}_Body"]
    for k in body.data.shape_keys.key_blocks:
        if k.name != "Basis":
            k.value = vals.get(k.name, 0.0)


def run(sex, which):
    Sx, arm = setup(sex)
    out = os.path.join(PACK, "Documentation", "QC", sex)
    os.makedirs(out, exist_ok=True)
    S_ = S.head_frame(sex)
    hz = S_["cz"]
    H = S.SEX_HEIGHT[sex] if sex in S.SEX_HEIGHT else 1.78
    tgt = (0, 0, H / 2 + 0.03)
    do = lambda k: which in ("all", k)
    if do("dressed"):
        show(Sx, OUTFIT[sex])
        sh_preview.render(f"{out}/dressed.png", views=(("front", 0), ("q", 38), ("side", 90), ("back", 180)), target=tgt,
                          height=H + 0.25, size=(520, 880), samples=32)
    if do("nude"):
        show(Sx, [])
        sh_preview.render(f"{out}/nude_tpose.png", views=(("front", 0), ("side", 90), ("back", 180)), target=(0, 0, H / 2 + 0.03),
                          height=H + 0.25, size=(900, 900), samples=24)
    if do("head"):
        show(Sx, [OUTFIT[sex][4]])
        sh_preview.render(f"{out}/head_hair.png", views=(("front", 0), ("q", 35), ("side", 90)), target=(0, 0, hz), height=0.36,
                          size=(520, 620), samples=48)
        show(Sx, [])
        sh_preview.render(f"{out}/head_bare.png", views=(("front", 0), ("q", 35), ("side", 90)), target=(0, 0, hz), height=0.34,
                          size=(520, 620), samples=48)
    if do("hand"):
        show(Sx, [])
        w = S.joints(sex)["LeftHand"]
        sh_preview.render(f"{out}/hand_tpose.png", views=(("top", 0, 89), ("front", 0)), target=(w[0] + 0.07, 0, w[2]), height=0.22, size=(700, 560),
                          samples=24)
    if do("poses"):
        show(Sx, OUTFIT[sex])
        for nm, fn, f, n in (("apose", sh_anim.pose_apose, 0, 1), ("walk", sh_anim.pose_walk, 6, 24), ("run", sh_anim.pose_run, 3, 16),
                             ("sit", sh_anim.pose_sit, 0, 1), ("wave", sh_anim.pose_wave, 8, 48), ("dance", sh_anim.pose_dance, 6, 48)):
            pose(arm, fn, f, n)
            sh_preview.render(f"{out}/pose_{nm}.png", views=(("front", 0), ("side", 90)), target=tgt, height=H + 0.25,
                              size=(480, 760), samples=16)
        sh_rig.reset_pose(arm)
    if do("joints"):
        show(Sx, [])
        # bend test: elbows 90, knees 90, finger curl, shoulders down
        def bendtest(a, f, n):
            sh_anim._arms_down(a, 40, 0)
            for side, s in sh_anim.SIDES:
                sh_rig.rot(a, f"{side}ForeArm", sh_anim.Z, -s * 90)
                sh_rig.rot(a, f"{side}UpLeg", sh_anim.X, -70)
                sh_rig.rot(a, f"{side}Leg", sh_anim.X, 90)
            sh_anim._fingers(a, 70, thumb=30)
        pose(arm, bendtest)
        sh_preview.render(f"{out}/joint_bend.png", views=(("front", 0), ("side", 90), ("q", 40)), target=tgt, height=H + 0.25,
                          size=(520, 800), samples=16)
        sh_rig.reset_pose(arm)
    if do("face"):
        show(Sx, [])
        for nm, vals in (("neutral", {}),
                         ("smile", {"mouthSmileLeft": 1, "mouthSmileRight": 1, "cheekSquintLeft": 0.8, "cheekSquintRight": 0.8}),
                         ("jawopen", {"jawOpen": 1, "mouthLowerDownLeft": 0.5, "mouthLowerDownRight": 0.5}),
                         ("blink", {"eyeBlinkLeft": 1, "eyeBlinkRight": 1}),
                         ("surprised", {"jawOpen": 0.7, "eyeWideLeft": 1, "eyeWideRight": 1, "browInnerUp": 1, "browOuterUpLeft": 1,
                                        "browOuterUpRight": 1}),
                         ("angry", {"browDownLeft": 1, "browDownRight": 1, "eyeSquintLeft": 0.6, "eyeSquintRight": 0.6,
                                    "mouthFrownLeft": 0.6, "mouthFrownRight": 0.6, "noseSneerLeft": 0.5, "noseSneerRight": 0.5})):
            set_shape(Sx, **vals)
            bpy.context.view_layer.update()
            sh_preview.render(f"{out}/face_{nm}.png", views=(("front", 0),), target=(0, 0, hz), height=0.30, size=(420, 480), samples=32)
        set_shape(Sx)


if __name__ == "__main__":
    run(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "all")
