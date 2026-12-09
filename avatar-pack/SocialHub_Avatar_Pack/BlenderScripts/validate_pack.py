"""Static GLB validation (no Blender needed): python validate_pack.py  -> Documentation/QC/validation.json
Checks every GLB in the pack: skins/joints, morph targets, animations, materials, textures, bone-name compatibility
of every modular piece with the body skeleton of its sex, model height from POSITION accessor bounds."""
import json, os, struct, glob, sys

PACK = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))


def read_glb(p):
    with open(p, "rb") as f:
        magic, ver, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and ver == 2, p
        clen, ctype = struct.unpack("<I4s", f.read(8))
        assert ctype == b"JSON"
        return json.loads(f.read(clen))


def joints(j):
    out = []
    for s in j.get("skins", []):
        out.append([j["nodes"][i]["name"] for i in s["joints"]])
    return out


def main():
    res, errors = {}, []
    body = {}
    for Sx in ("Male", "Female"):
        j = read_glb(f"{PACK}/Characters/{Sx}/Model/SocialHub_{Sx}_Body.glb")
        names = joints(j)[0]
        body[Sx] = set(names)
        pos_h = None
        for m in j["meshes"]:
            if "Body" in m["name"]:
                acc = j["accessors"][m["primitives"][0]["attributes"]["POSITION"]]
                pos_h = round(acc["max"][1] - acc["min"][1], 4)
                targets = len(m["primitives"][0].get("targets", []))
                tnames = m.get("extras", {}).get("targetNames", [])
        res[f"{Sx}_Body"] = dict(joints=len(names), morph_targets=targets, target_names=len(tnames), height_m=pos_h,
                                 materials=len(j.get("materials", [])), images=len(j.get("images", [])),
                                 has_COLOR_0="COLOR_0" in j["meshes"][0]["primitives"][0]["attributes"] or any(
                                     "COLOR_0" in m["primitives"][0]["attributes"] for m in j["meshes"]))
        if len(names) < 50: errors.append(f"{Sx} body has only {len(names)} joints")
        if targets < 30: errors.append(f"{Sx} body has only {targets} morph targets")
        a = read_glb(f"{PACK}/Characters/{Sx}/Animations/SocialHub_{Sx}_Animations.glb")
        res[f"{Sx}_Animations"] = dict(clips=[x["name"] for x in a["animations"]], joints=len(joints(a)[0]))
        # animation channel targets must exist in the body skeleton
        tn = {a["nodes"][c["target"]["node"]]["name"] for x in a["animations"] for c in x["channels"]}
        miss = tn - body[Sx]
        if miss: errors.append(f"{Sx} animation targets missing from body skeleton: {sorted(miss)[:5]}")
        if len(a["animations"]) < 9: errors.append(f"{Sx} animation count {len(a['animations'])}")
    pieces = []
    for p in sorted(glob.glob(f"{PACK}/Clothing/*/*.glb") + glob.glob(f"{PACK}/Hair/*/*.glb") + glob.glob(f"{PACK}/Accessories/*.glb")):
        j = read_glb(p)
        Sx = os.path.basename(p).split("_")[0]
        js = joints(j)[0]
        ok = set(js) <= body[Sx]
        tris = 0
        for m in j["meshes"]:
            for pr in m["primitives"]:
                tris += j["accessors"][pr["indices"]]["count"] // 3
        pieces.append(dict(file=os.path.relpath(p, PACK), joints=len(js), compatible_with_body_skeleton=ok, triangles=tris,
                           bytes=os.path.getsize(p)))
        if not ok: errors.append(f"{p}: joints not in body skeleton")
    res["pieces"] = pieces
    res["errors"] = errors
    os.makedirs(f"{PACK}/Documentation/QC", exist_ok=True)
    json.dump(res, open(f"{PACK}/Documentation/QC/validation.json", "w"), indent=1)
    print(json.dumps({k: v for k, v in res.items() if k != "pieces"}, indent=1))
    print(len(pieces), "pieces checked;", "ERRORS:" if errors else "no errors", errors)
    sys.exit(1 if errors else 0)


main()
