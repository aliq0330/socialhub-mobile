"""The chess set of the 3D board: Poly Haven `chess_set` (CC0, assets/games/THIRD_PARTY.md) as one small GLB (geometry only) and JPEG pictures.
Usage: python3 -I tools/games/build_chess.py <folder with chess_set.gltf> assets/games/chess"""
import json
import pathlib
import struct
import sys

import numpy as np
from PIL import Image

SRC, DST = map(pathlib.Path, sys.argv[1:3])
G = json.loads((SRC / 'chess_set.gltf').read_text())
BIN = (SRC / G['buffers'][0]['uri']).read_bytes()
TYPES = {5123: ('<u2', 2), 5125: ('<u4', 4), 5126: ('<f4', 4)}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
# our name: node of the source. Squares are 0.0578880822 m wide; one square becomes 1.
WANT = {'p': 'piece_pawn_white_01', 'r': 'piece_rook_white_01', 'n': 'piece_knight_white_01', 'b': 'piece_bishop_white_01', 'q': 'piece_queen_white', 'k': 'piece_king_white', 'board': 'board'}
UNIT = 1 / 0.0578880822


def read(i):
    a = G['accessors'][i]
    v = G['bufferViews'][a['bufferView']]
    kind, size = TYPES[a['componentType']]
    w = WIDTH[a['type']]
    at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    step = v.get('byteStride', size * w)
    if step == size * w:
        return np.frombuffer(BIN, kind, a['count'] * w, at).reshape(-1, w)
    return np.stack([np.frombuffer(BIN, kind, w, at + k * step) for k in range(a['count'])])


def mesh(node):
    n = next(x for x in G['nodes'] if x['name'] == node)
    pos, nor, uv, idx, base = [], [], [], [], 0
    for p in G['meshes'][n['mesh']]['primitives']:
        a = p['attributes']
        P = read(a['POSITION'])
        pos.append(P * UNIT); nor.append(read(a['NORMAL'])); uv.append(read(a['TEXCOORD_0']))
        idx.append(read(p['indices']).ravel().astype(np.uint32) + base)
        base += len(P)
    return [np.concatenate(x).astype(np.float32) for x in (pos, nor, uv)] + [np.concatenate(idx).astype(np.uint16)]


views, accs, meshes, nodes, blob = [], [], [], [], b''


def put(data, target, typ, comp, extra=None):
    global blob
    blob += b'\0' * (-len(blob) % 4)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': data.nbytes, 'target': target})
    blob += data.tobytes()
    accs.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(data), 'type': typ, **(extra or {})})
    return len(accs) - 1


for name, node in WANT.items():
    P, N, U, I = mesh(node)
    if name == 'board':
        P[:, 1] -= P[:, 1].max()  # the squares lie at height 0
    else:
        P[:, 1] -= P[:, 1].min()
    prim = {'attributes': {'POSITION': put(P, 34962, 'VEC3', 5126, {'min': P.min(0).tolist(), 'max': P.max(0).tolist()}), 'NORMAL': put(N, 34962, 'VEC3', 5126), 'TEXCOORD_0': put(U, 34962, 'VEC2', 5126)}, 'indices': put(I, 34963, 'SCALAR', 5123)}
    meshes.append({'name': name, 'primitives': [prim]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1})
    print(name, len(I) // 3, 'triangles', P.min(0).round(2), P.max(0).round(2))
blob += b'\0' * (-len(blob) % 4)
doc = json.dumps({'asset': {'version': '2.0', 'copyright': 'Poly Haven, CC0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}).encode()
doc += b' ' * (-len(doc) % 4)
DST.mkdir(parents=True, exist_ok=True)
(DST / 'chess.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(doc) + len(blob)) + struct.pack('<I4s', len(doc), b'JSON') + doc + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
for part, size in (('pieces_white', 512), ('pieces_black', 512), ('board', 1024)):
    for kind, out in (('diff', ''), ('nor_gl', '_n')):
        Image.open(SRC / f'textures/chess_set_{part}_{kind}_1k.jpg').convert('RGB').resize((size if not out else min(size, 512),) * 2, Image.LANCZOS).save(DST / f'{part}{out}.jpg', quality=84, optimize=True)
for p in sorted(DST.iterdir()):
    print(p.name, p.stat().st_size // 1024, 'KB')
