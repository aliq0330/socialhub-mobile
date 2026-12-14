"""Writes skinned GLBs on the fitted skeleton: the stylized body and its wardrobe items share one joint list and one set of
inverse bind matrices, so the app binds every part to the same bones."""
import io
import json

import numpy as np

from glbio import GlbWriter


def joint_nodes(sk):
    nodes = []
    for k, name in enumerate(sk.names):
        node = {'name': name, 'translation': [float(x) for x in sk.t[k]], 'rotation': [float(x) for x in sk.q[k]]}
        if not np.allclose(sk.s[k], 1):
            node['scale'] = [float(x) for x in sk.s[k]]
        kids = [int(c) for c in np.nonzero(sk.parent == k)[0]]
        if kids:
            node['children'] = kids
        nodes.append(node)
    return nodes


def write_skinned(path, sk, meshes, generator, extras=None, embed_images=False):
    """meshes: dicts with name, pos, nrm, uv, joints (n x 4), weights (n x 4), tri, material (name), image (PNG bytes,
    only with embed_images, for debugging) and targets [(name, idx, vals)] (sparse position deltas)."""
    doc = {'asset': {'version': '2.0', 'generator': generator}, 'scenes': [{'nodes': []}], 'scene': 0,
           'nodes': joint_nodes(sk), 'meshes': [], 'materials': [], 'skins': []}
    if extras:
        doc['asset']['extras'] = extras
    w = GlbWriter(doc)
    roots = [int(k) for k in np.nonzero(sk.parent < 0)[0]]
    doc['scenes'][0]['nodes'].extend(roots)
    ibm = np.linalg.inv(sk.world()).transpose(0, 2, 1).reshape(-1, 16).astype(np.float32)
    doc['skins'].append({'joints': list(range(len(sk.names))), 'inverseBindMatrices': w.add(ibm, 'MAT4'), 'skeleton': roots[0]})
    if embed_images:
        doc['images'], doc['textures'], doc['samplers'] = [], [], [{}]
    for m in meshes:
        n = len(m['pos'])
        attrs = {
            'POSITION': w.add(m['pos'].astype(np.float32), 'VEC3', 34962, minmax=True),
            'NORMAL': w.add(m['nrm'].astype(np.float32), 'VEC3', 34962),
            'TEXCOORD_0': w.add(m['uv'].astype(np.float32), 'VEC2', 34962),
            'JOINTS_0': w.add(m['joints'].astype(np.uint8 if len(sk.names) < 256 else np.uint16), 'VEC4', 34962),
            'WEIGHTS_0': w.add(m['weights'].astype(np.float32), 'VEC4', 34962),
        }
        mat = {'name': m['material'], 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}}
        if embed_images and m.get('image') is not None:
            v = w.raw_view(m['image'])
            doc['images'].append({'bufferView': v, 'mimeType': 'image/png'})
            doc['textures'].append({'source': len(doc['images']) - 1, 'sampler': 0})
            mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(doc['textures']) - 1}
        doc['materials'].append(mat)
        prim = {'attributes': attrs, 'indices': w.add(m['tri'].ravel().astype(np.uint16 if n < 65536 else np.uint32), 'SCALAR', 34963),
                'material': len(doc['materials']) - 1}
        targets = m.get('targets') or []
        if targets:
            prim['targets'] = [{'POSITION': w.add_sparse(n, idx, vals)} for _, idx, vals in targets]
        mesh = {'name': m['name'], 'primitives': [prim]}
        if targets:
            mesh['extras'] = {'targetNames': [t[0] for t in targets]}
            mesh['weights'] = [0.0] * len(targets)
        doc['meshes'].append(mesh)
        doc['nodes'].append({'name': m['name'], 'mesh': len(doc['meshes']) - 1, 'skin': 0})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    if embed_images and not doc['images']:
        del doc['images'], doc['textures'], doc['samplers']
    w.write(path)


def png_bytes(img):
    b = io.BytesIO()
    img.save(b, 'PNG')
    return b.getvalue()


def dump_json(path, obj):
    with open(path, 'w') as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
        f.write('\n')
