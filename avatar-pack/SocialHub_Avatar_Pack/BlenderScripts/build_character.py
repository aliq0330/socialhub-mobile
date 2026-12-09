"""Build one SocialHub character (male|female): body, face, rig, weights, shape keys, outfits, hair, accessories,
animation clips, .blend + GLB exports and QC renders.

Run (headless):   python build_character.py male|female [--no-render]
Needs the `bpy` pip module (Blender 5.x).  Output goes to ../ (the SocialHub_Avatar_Pack folder).
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sh_anim
import sh_body
import sh_face
import sh_head
import sh_outfit as O
import sh_preview
import sh_rig
import sh_spec as S

PACK = os.path.abspath(os.path.join(HERE, ".."))


def log(*a):
    print("[build]", *a, flush=True)


def skin_material(name, vcol=True):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.62
    return m


def eye_material(name, img_path):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = bpy.data.images.load(img_path)
    nt.links.new(tx.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.30
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = 0.35
    return m


def export_glb(path, objs, animations=False, morph=True, skins=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=False, export_skins=skins,
              export_morph=morph, export_animations=animations, export_def_bones=True, export_yup=True,
              export_image_format="AUTO", export_materials="EXPORT", export_normals=True, export_texcoords=True,
              export_morph_normal=False, export_animation_mode="NLA_TRACKS", export_optimize_animation_size=True,
              export_force_sampling=True, export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True,
              export_extras=False, export_cameras=False, export_lights=False)
    kw = {k: v for k, v in kw.items() if k in props}
    bpy.ops.export_scene.gltf(**kw)
    return os.path.getsize(path)


def build(sex, render=True):
    t0 = time.time()
    male = sex == "male"
    Sx = sex.capitalize()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    sc.render.fps = 24
    out = {"sex": sex, "files": {}, "stats": {}}

    # ---------------- PHASE 1: base mesh -----------------------------------------------------------
    body = sh_body.build_skin_mesh(sex, levels=2, name=f"SH_{Sx}_Body")
    sh_body.sculpt_anatomy(body, sex)
    head = sh_head.build_head(sex)
    sh_head.face_features(head, sex)
    sh_head.union_with_body(body, head)
    body.name = f"SH_{Sx}_Body"
    co = sh_body.mesh_arrays(body)
    out["stats"]["min_z"] = float(co[:, 2].min())
    out["stats"]["max_z"] = float(co[:, 2].max())
    out["stats"]["body_tris"] = sh_body.tri_count(body)
    out["stats"]["body_quad_ratio"] = round(sh_body.quad_ratio(body), 4)
    out["stats"]["body_verts"] = len(body.data.vertices)
    log(sex, "body", out["stats"])

    # eyes
    eyes = [sh_head.build_eye(sex, s, f"SH_{Sx}_Eye{n}") for s, n in (("L", "L"), ("R", "R"))]

    # ---------------- PHASE 3: skeleton + skinning ------------------------------------------------
    arm = sh_rig.build_armature(sex, f"SH_{Sx}_Armature")
    names, W = sh_rig.weight_whole_mesh(body, sex, arm)
    sh_rig.bind(body, arm)
    sh_rig.bind_rigid(eyes[0], arm, "LeftEye")
    sh_rig.bind_rigid(eyes[1], arm, "RightEye")
    out["stats"]["deform_bones"] = len([b for b in arm.data.bones if b.use_deform])
    out["stats"]["control_bones"] = len([b for b in arm.data.bones if not b.use_deform])
    out["stats"]["max_influences"] = int(((W > 0.003).sum(1)).max())
    log("rig", out["stats"]["deform_bones"], "deform bones", out["stats"]["control_bones"], "control bones")

    # ---------------- PHASE 4: facial shape keys + skin colours ------------------------------------
    ctx = sh_face.FaceCtx(body, sex)
    shape_names = sh_face.add_shape_keys(body, ctx)
    out["stats"]["shape_keys"] = len(shape_names)
    if male:
        skin, lip, brow, stub = (0.80, 0.60, 0.48), (0.68, 0.40, 0.36), (0.16, 0.09, 0.06), 0.55
        iris = (0.33, 0.20, 0.09)
    else:
        skin, lip, brow, stub = (0.83, 0.63, 0.52), (0.72, 0.30, 0.32), (0.14, 0.08, 0.06), 0.0
        iris = (0.28, 0.18, 0.09)
    sh_face.paint_skin(body, ctx, skin, lip, brow, stubble=stub, blush=0.55 if not male else 0.4)
    body.data.materials.append(skin_material(f"SH_{Sx}_Skin"))
    tex_dir = os.path.join(PACK, "Characters", Sx, "Textures")
    os.makedirs(tex_dir, exist_ok=True)
    eyep = sh_face.make_eye_image(os.path.join(tex_dir, f"{Sx}_Eye_Albedo.png"), iris)
    em = eye_material(f"SH_{Sx}_Eye", eyep)
    for e in eyes:
        e.data.materials.append(em)

    # ---------------- PHASE 5/6: hair, clothing, accessories -------------------------------------
    pieces = []   # (object, category, group)
    hair_defs = ([("Hair_Wavy_Brown", "wavy", (0.12, 0.07, 0.045), 0.55), ("Hair_Short_Black", "short", (0.05, 0.04, 0.04), 0.5)]
                 if male else [("Hair_Bun_DarkBrown", "bun", (0.07, 0.04, 0.03), 0.5)])
    hair_objs = []
    for nm, style, col, rough in hair_defs:
        ob = O.hair(body, sex, style, f"SH_{Sx}_{nm}", O.make_material(f"SH_{Sx}_{nm}", col, rough))
        hair_objs.append(ob)
        pieces.append((ob, "Hair", nm))
    G = []
    if male:
        specs = [
            ("Tee_White", "Casual", lambda: O.top(body, sex, "Tee", 0.985, 0.34, 0.007, 0.004, O.make_material("m_tee", (0.92, 0.92, 0.91), 0.85), neck_r=0.072)),
            ("Hoodie_Grey", "Casual", lambda: O.top(body, sex, "Hoodie", 0.93, 0.70, 0.016, 0.006, O.make_material("m_hood", (0.42, 0.43, 0.46), 0.9), neck_r=0.082)),
            ("Jacket_Leather_Black", "Casual", lambda: O.top(body, sex, "Jacket", 0.90, 0.69, 0.014, 0.005, O.make_material("m_leather", (0.07, 0.07, 0.08), 0.38), open_front=0.05, neck_r=0.090)),
            ("Blazer_Navy", "Formal", lambda: O.top(body, sex, "Blazer", 0.86, 0.70, 0.015, 0.005, O.make_material("m_blazer", (0.10, 0.13, 0.23), 0.7), open_front=0.032, neck_r=0.086)),
            ("Pants_Cargo_Black", "Casual", lambda: O.pants(body, sex, "Cargo", 1.003, 0.100, 0.011, 0.004, O.make_material("m_cargo", (0.13, 0.13, 0.14), 0.8), pockets=True)),
            ("Jeans_Blue", "Casual", lambda: O.pants(body, sex, "Jeans", 1.003, 0.100, 0.008, 0.004, O.make_material("m_jeans", (0.16, 0.25, 0.44), 0.85))),
            ("Shorts_Khaki", "Sport", lambda: O.pants(body, sex, "Shorts", 1.003, 0.56, 0.009, 0.004, O.make_material("m_shorts", (0.62, 0.55, 0.42), 0.85))),
            ("Sneakers_White", "Casual", lambda: O.shoes(body, sex, "Sneakers", 0.118, 0.011, 0.004, O.make_material("m_sneak", (0.93, 0.93, 0.93), 0.5))),
            ("Boots_Black", "Casual", lambda: O.shoes(body, sex, "Boots", 0.27, 0.012, 0.004, O.make_material("m_boots", (0.06, 0.05, 0.05), 0.55))),
        ]
    else:
        zs = 0.944
        specs = [
            ("CropTop_Black", "Casual", lambda: O.crop_top(body, sex, "Crop", 1.095, 1.335, 0.007, 0.004, O.make_material("m_crop", (0.05, 0.05, 0.06), 0.7))),
            ("Blouse_White", "Formal", lambda: O.top(body, sex, "Blouse", 0.95, 0.30, 0.006, 0.004, O.make_material("m_blouse", (0.93, 0.93, 0.92), 0.8), neck_r=0.070)),
            ("Jacket_Beige", "Special", lambda: O.top(body, sex, "JacketB", 0.99, 0.70, 0.017, 0.005, O.make_material("m_jacketb", (0.76, 0.66, 0.54), 0.7), open_front=0.05, neck_r=0.085)),
            ("Pants_Cargo_Black", "Casual", lambda: O.pants(body, sex, "CargoF", 0.97, 0.095, 0.011, 0.004, O.make_material("m_cargof", (0.12, 0.12, 0.13), 0.8), pockets=True)),
            ("Jeans_Blue", "Casual", lambda: O.pants(body, sex, "JeansF", 0.97, 0.095, 0.008, 0.004, O.make_material("m_jeansf", (0.16, 0.25, 0.44), 0.85))),
            ("Skirt_Pleated_Black", "Casual", lambda: O.skirt(sex, "Skirt", 0.99, 0.60, O.make_material("m_skirt", (0.07, 0.07, 0.09), 0.8), waist=(0.178, 0.150), hem_r=(0.30, 0.29), pleats=36, pleat_amp=0.010)),
            ("Sneakers_White", "Casual", lambda: O.shoes(body, sex, "SneakersF", 0.110, 0.010, 0.004, O.make_material("m_sneakf", (0.93, 0.93, 0.93), 0.5))),
            ("Boots_Black", "Casual", lambda: O.shoes(body, sex, "BootsF", 0.40, 0.011, 0.004, O.make_material("m_bootsf", (0.06, 0.05, 0.05), 0.55))),
        ]
        # wedding gown = strapless bodice + long skirt (joined into one piece)

        def gown():
            m = O.make_material("m_gown", (0.95, 0.94, 0.92), 0.45)
            b = O.crop_top(body, sex, "GownBodice", 1.02, 1.345, 0.008, 0.004, m, strap=False)
            s = O.skirt(sex, "GownSkirt", 1.03, 0.03, m, waist=(0.170, 0.135), hem_r=(0.56, 0.56), pleats=0, thick=0.004, rings=20)
            return O.join([b, s], "Gown")
        specs.append(("Gown_Wedding_White", "Wedding", gown))
    for nm, cat, fn in specs:
        ob = fn()
        ob.name = f"SH_{Sx}_{nm}"
        pieces.append((ob, cat, nm))
    # accessories
    silver = O.make_material("m_silver", (0.80, 0.80, 0.82), 0.25, 1.0)
    gold = O.make_material("m_gold", (0.95, 0.74, 0.35), 0.25, 1.0)
    h = S.head_frame(sex)
    acc = []
    zs = 1.0 if male else 0.944
    if male:
        ch = O.torus(f"SH_{Sx}_Chain", (0, 0.012, 1.475), 0.082, 0.0020, "Z", silver, squash=(1.0, 1.12))
        acc.append((ch, "Accessories", "Chain_Silver"))
        wt = O.torus(f"SH_{Sx}_Watch", (0.690, 0.0, 1.452), 0.026, 0.0070, "X", O.make_material("m_watch", (0.25, 0.20, 0.12), 0.35, 0.8), squash=(1.0, 1.0))
        acc.append((wt, "Accessories", "Watch"))
    else:
        ch = O.torus(f"SH_{Sx}_Necklace", (0, 0.010, 1.435), 0.062, 0.0016, "Z", silver, squash=(1.0, 1.15))
        acc.append((ch, "Accessories", "Necklace_Silver"))
        e = []
        for s in (1, -1):
            ex = O.torus(f"er{s}", (s * (S.head_surface_y(sex, 0, h["ear_z"])[1] + 0.012), h["cy"] + 0.022, h["ear_z"] - 0.030), 0.017, 0.0012, "X", gold)
            e.append(ex)
        er = O.join(e, f"SH_{Sx}_Earrings")
        acc.append((er, "Accessories", "Earrings_Hoop_Gold"))
    for ob, cat, nm in acc:
        pieces.append((ob, cat, nm))

    # skin all pieces to the shared skeleton
    for ob, cat, nm in pieces:
        if cat == "Hair":
            sh_rig.bind_rigid(ob, arm, "Head")
        elif cat == "Accessories" and ("Earrings" in nm):
            sh_rig.bind_rigid(ob, arm, "Head")
        elif "Skirt" in nm or "Gown" in nm or cat == "Accessories":
            sh_rig.weight_whole_mesh(ob, sex, arm)
            sh_rig.bind(ob, arm)
        else:
            sh_rig.copy_weights_from(body, ob)
            sh_rig.bind(ob, arm)
        ob.name = ob.name if ob.name.startswith("SH_") else f"SH_{Sx}_{nm}"
        out["stats"][f"tris_{nm}"] = sh_body.tri_count(ob)

    # ---------------- PHASE 7: animation clips ---------------------------------------------------
    sh_anim.bake_all(arm)
    out["stats"]["clips"] = list(sh_anim.CLIPS.keys())

    # ---------------- exports -------------------------------------------------------------------
    char_dir = os.path.join(PACK, "Characters", Sx)
    for d in ("Source", "Model", "Rig", "Textures", "BlendShapes", "Animations"):
        os.makedirs(os.path.join(char_dir, d), exist_ok=True)
    files = out["files"]
    files["body"] = export_glb(os.path.join(char_dir, "Model", f"SocialHub_{Sx}_Body.glb"), [arm, body] + eyes)
    files["animations"] = export_glb(os.path.join(char_dir, "Animations", f"SocialHub_{Sx}_Animations.glb"), [arm], animations=True,
                                     morph=False)
    cat_dir = {"Casual": "Clothing/Casual", "Sport": "Clothing/Sport", "Formal": "Clothing/Formal", "Wedding": "Clothing/Wedding",
               "Special": "Clothing/Special", "Hair": f"Hair/{Sx}", "Accessories": "Accessories"}
    index = []
    for ob, cat, nm in pieces:
        p = os.path.join(PACK, cat_dir[cat], f"{Sx}_{nm}.glb")
        sz = export_glb(p, [arm, ob], morph=False)
        files[nm] = sz
        index.append(dict(name=nm, category=cat, file=os.path.relpath(p, PACK).replace(os.sep, "/"), bytes=sz,
                          triangles=sh_body.tri_count(ob), sex=sex))
    # all-in-one convenience export (everything visible; viewer toggles by node name)
    allobjs = [arm, body] + eyes + [p[0] for p in pieces]
    files["full"] = export_glb(os.path.join(PACK, "Exports", f"SocialHub_{Sx}_Full.glb"), allobjs, animations=True)

    # data files
    with open(os.path.join(char_dir, "Rig", f"SocialHub_{Sx}_skeleton.json"), "w") as f:
        json.dump([dict(name=b.name, parent=b.parent.name if b.parent else None, deform=b.use_deform,
                        head=[round(v, 5) for v in b.head_local], tail=[round(v, 5) for v in b.tail_local])
                   for b in arm.data.bones], f, indent=1)
    with open(os.path.join(char_dir, "BlendShapes", f"SocialHub_{Sx}_blendshapes.json"), "w") as f:
        json.dump(dict(naming="ARKit (subset)", shapes=shape_names, count=len(shape_names)), f, indent=1)
    with open(os.path.join(char_dir, f"{Sx}_catalog.json"), "w") as f:
        json.dump(index, f, indent=1)
    # source
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(char_dir, "Source", f"SocialHub_{Sx}.blend"))
    out["stats"]["seconds"] = round(time.time() - t0, 1)
    with open(os.path.join(char_dir, f"{Sx}_build_report.json"), "w") as f:
        json.dump(out, f, indent=1)
    log("done", sex, json.dumps(out["stats"]))
    return out


if __name__ == "__main__":
    sx = sys.argv[1]
    build(sx, render="--no-render" not in sys.argv)
