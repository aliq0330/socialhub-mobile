"""Sorts the pieces of every model of a passage from the largest to the smallest (same file, same size), so that an old phone can leave out the smallest ones by
drawing only the first triangles (`FEW` in view/bake.ts). Prints how many triangles are left above some sizes in metres.
   python3 tools/games/dragon/worlds/order.py assets/games/dragonclock/{near,far}.glb ...
"""
import json, struct, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

KIND = {5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
for path in sys.argv[1:]:
    raw = bytearray(open(path, 'rb').read()); n = struct.unpack_from('<I', raw, 12)[0]; doc = json.loads(raw[20:20 + n]); base = 20 + n + 8
    def view(a):
        acc = doc['accessors'][a]; bv = doc['bufferViews'][acc['bufferView']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[acc['type']]; t = np.dtype(KIND[acc['componentType']]); step = bv.get('byteStride', t.itemsize * w)
        return np.ndarray((acc['count'], w), t, raw, base + bv.get('byteOffset', 0) + acc.get('byteOffset', 0), (step, t.itemsize))
    for node in doc['nodes']:
        if 'mesh' not in node: continue
        for p in doc['meshes'][node['mesh']]['primitives']:
            pos = view(p['attributes']['POSITION']); idx = view(p['indices']); tri = idx.reshape(-1, 3).astype(np.int64)
            real = pos.astype(float) * np.array(node.get('scale', [1, 1, 1])); _, same = np.unique(np.round(real, 4), axis=0, return_inverse=True); same = same.reshape(-1); t = same[tri]
            m = same.max() + 1; _, who = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (m, m)), directed=False); piece = who[t[:, 0]]
            lo = np.full((piece.max() + 1, 3), 1e9); hi = -lo; c = real[tri]; np.minimum.at(lo, piece, c.min(1)); np.maximum.at(hi, piece, c.max(1)); size = np.linalg.norm(hi - lo, axis=1)
            order = np.argsort(-size[piece], kind='stable'); idx[:] = tri[order].reshape(-1, 1); s = np.sort(size[piece])[::-1]
            print(path.split('/')[-2], node.get('name'), len(tri), {k: int((s > k).sum()) for k in (.1, .2, .3, .5, .8, 1.2, 2, 3)})
    open(path, 'wb').write(raw)
