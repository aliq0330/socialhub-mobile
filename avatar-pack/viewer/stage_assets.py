import base64, json, os, shutil, sys
pack, out = sys.argv[1], sys.argv[2]
cat = {}


def put(src, dst):
    # the artifact host does not serve .glb: ship base64 text, the viewer decodes it
    open(dst + '.txt', 'w').write(base64.b64encode(open(src, 'rb').read()).decode())

for sex, Sx in (("male", "Male"), ("female", "Female")):
    d = os.path.join(out, sex); os.makedirs(os.path.join(d, "pieces"), exist_ok=True)
    put(f"{pack}/Characters/{Sx}/Model/SocialHub_{Sx}_Body.glb", f"{d}/body.glb")
    put(f"{pack}/Characters/{Sx}/Animations/SocialHub_{Sx}_Animations.glb", f"{d}/anim.glb")
    items = json.load(open(f"{pack}/Characters/{Sx}/{Sx}_catalog.json"))
    cat[sex] = [dict(name=i["name"], category=i["category"]) for i in items]
    for i in items:
        put(f"{pack}/{i['file']}", f"{d}/pieces/{i['name']}.glb")
json.dump(cat, open(f"{out}/catalog.json", "w"))
