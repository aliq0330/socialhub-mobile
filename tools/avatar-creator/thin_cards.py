"""Thin out a hair-card item (beard, hair) by keeping a fraction of its cards, to fit the mobile triangle budget.

A card is one connected piece of the mesh (the full beard is 7976 cards of 6 triangles). Whole cards are kept or dropped
(deterministic: a fixed random seed), unused vertices are removed and every vertex attribute is rewritten with its original
encoding (KHR_mesh_quantization, the _BINDIDX/_BINDW binding), so the runtime loads the result like any other item.
The skin under beards is shaded with the beard colour at runtime (engine/skinDetails.ts), which hides the thinner coverage.

Run from the repository root, once per item and sex:
  python3 tools/avatar-creator/thin_cards.py male beard_full 0.5
Updates the item's triangle count in manifest.json. Licence unchanged (same CC0 source).
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from glbio import COMP, NCOMP, Glb, GlbWriter  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'avatar-creator')


def components(tris, nv):
    parent = np.arange(nv)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b, c in tris:
        ra = find(a)
        parent[find(b)] = ra
        parent[find(c)] = ra
    return np.array([find(i) for i in range(nv)])


def vertex_bytes(g, acc_index, keep):
    """Raw bytes of the kept vertices of one accessor, with its stride (None = tightly packed)."""
    a = g.doc['accessors'][acc_index]
    raw, stride = g.view(a['bufferView'])
    item = np.dtype(COMP[a['componentType']]).itemsize * NCOMP[a['type']]
    step = stride or item
    base = a.get('byteOffset', 0)
    buf = np.frombuffer(raw, dtype=np.uint8)
    rows = np.stack([buf[base + k * step: base + k * step + step] if base + k * step + step <= len(buf) else
                     np.pad(buf[base + k * step:], (0, step - len(buf[base + k * step:]))) for k in keep])
    return rows.tobytes(), stride


def thin(sex, item_id, fraction):
    path = os.path.join(ROOT, sex, 'items', f'{item_id}.glb')
    g = Glb(path)
    mesh = g.doc['meshes'][0]
    if len(g.doc['meshes']) != 1 or len(mesh['primitives']) != 1:
        raise SystemExit('only single-primitive items are supported')
    prim = mesh['primitives'][0]
    tris = g.accessor(prim['indices']).reshape(-1, 3).astype(np.int64)
    nv = g.doc['accessors'][prim['attributes']['POSITION']]['count']
    root = components(tris, nv)
    cards = np.unique(root[tris[:, 0]])
    rng = np.random.default_rng(7)
    kept_cards = set(cards[rng.random(len(cards)) < fraction].tolist())
    keep_tri = np.array([root[t[0]] in kept_cards for t in tris])
    new_tris = tris[keep_tri]
    used = np.unique(new_tris.reshape(-1))
    remap = np.full(nv, -1, dtype=np.int64)
    remap[used] = np.arange(len(used))
    new_index = remap[new_tris].reshape(-1)

    old = g
    doc = json.loads(json.dumps(old.doc))
    w = GlbWriter(doc)
    new_attrs = {}
    for name, acc_i in prim['attributes'].items():
        a = old.doc['accessors'][acc_i]
        data, stride = vertex_bytes(old, acc_i, used)
        view = w._view(data, 34962, stride=stride)
        acc = {k: v for k, v in a.items() if k not in ('bufferView', 'byteOffset', 'count', 'sparse')}
        acc.update({'bufferView': view, 'count': int(len(used))})
        w.doc['accessors'].append(acc)
        new_attrs[name] = len(w.doc['accessors']) - 1
    idx_type = np.uint16 if len(used) <= 65535 else np.uint32
    new_indices = w.add(new_index.astype(idx_type), 'SCALAR', target=34963)
    # everything else that lives in the binary chunk (skin inverse bind matrices) is copied as is
    for skin in w.doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            mats = old.accessor(skin['inverseBindMatrices']).astype(np.float32)
            skin['inverseBindMatrices'] = w.add(mats, 'MAT4')
    w.doc['meshes'][0]['primitives'][0]['attributes'] = new_attrs
    w.doc['meshes'][0]['primitives'][0]['indices'] = new_indices
    if w.doc.get('images'):
        raise SystemExit('items with embedded pictures are not supported')
    w.write(path)

    mpath = os.path.join(ROOT, sex, 'manifest.json')
    with open(mpath) as f:
        manifest = json.load(f)
    manifest['items'][item_id]['triangles'] = int(len(new_tris))
    with open(mpath, 'w') as f:
        json.dump(manifest, f, separators=(',', ':'))
    print(f'{sex} {item_id}: {len(tris)} -> {len(new_tris)} triangles, {nv} -> {len(used)} vertices, {len(kept_cards)}/{len(cards)} cards')


if __name__ == '__main__':
    thin(sys.argv[1], sys.argv[2], float(sys.argv[3]))
