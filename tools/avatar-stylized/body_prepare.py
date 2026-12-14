"""Step 1 of the stylized avatar pipeline: read a Meshy AI body (one textured mesh, no skeleton), scale it to its fixed height,
stand it on the floor, and simplify it to a phone-sized triangle count while keeping its texture coordinates (texture-aware
quadric simplification, pymeshlab). Writes <work>/<sex>_body.npz (positions, uvs, triangles) and <work>/<sex>_color.png.

Usage: python body_prepare.py --src <meshy.glb> --sex male|female --work <dir> [--tris 22000]
"""
import argparse
import io
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'avatar-creator'))
from glbio import Glb  # noqa: E402

from common import FOOT_TOP, HEAD_FROM, HEIGHT, hand_x  # noqa: E402


def load_meshy(path):
    g = Glb(path)
    prim = g.doc['meshes'][0]['primitives'][0]
    pos = g.accessor(prim['attributes']['POSITION']).astype(np.float64)
    uv = g.accessor(prim['attributes']['TEXCOORD_0']).astype(np.float64)
    tri = g.accessor(prim['indices']).astype(np.int64).reshape(-1, 3)
    mat = g.doc['materials'][prim.get('material', 0)]
    tex = mat['pbrMetallicRoughness']['baseColorTexture']['index']
    raw, _ = g.image_bytes(g.doc['textures'][tex]['source'])
    img = Image.open(io.BytesIO(raw)).convert('RGB')
    return pos, uv, tri, img


def simplify(pos, uv, tri, target, head_y, head_target, hand_target=0, foot_target=0):
    """Texture-aware simplification; the head (above head_y) keeps `head_target` triangles, the two hands `hand_target` together,
    the two feet `foot_target` together, the rest of the body the remainder."""
    import pymeshlab
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(vertex_matrix=pos, face_matrix=tri, v_tex_coords_matrix=uv))
    ms.compute_texcoord_transfer_vertex_to_wedge()
    # Meshy splits vertices along texture seams: weld them so the surface is one piece and seams are only texture seams
    ms.meshing_merge_close_vertices(threshold=pymeshlab.PureValue(1e-6))
    ms.meshing_remove_unreferenced_vertices()
    opts = dict(qualitythr=0.6, extratcoordw=1.0, preserveboundary=True, boundaryweight=2.0, optimalplacement=True,
                preservenormal=True, planarquadric=True, selected=True)
    hx = hand_x(pos)
    cy, cx = '(y0+y1+y2)/3', 'abs(x0+x1+x2)/3'
    # parts first, the body last (targetfacenum counts the selected faces only; the cut between two parts keeps its boundary)
    parts = [(f'{cy} > {head_y}', head_target)]
    if hand_target:
        parts.append((f'{cy} <= {head_y} && {cx} > {hx}', hand_target))
    if foot_target:
        parts.append((f'{cy} < {FOOT_TOP}', foot_target))
    rest = f'{cy} <= {head_y}' + (f' && {cx} <= {hx}' if hand_target else '') + (f' && {cy} >= {FOOT_TOP}' if foot_target else '')
    body_target = int(target - sum(t for _, t in parts))
    ms.compute_selection_by_condition_per_face(condselect=rest)
    ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=body_target, **opts)
    for cond, t in parts:
        ms.compute_selection_by_condition_per_face(condselect=cond)
        ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=int(t), **opts)
    ms.set_selection_none()
    m = ms.current_mesh()
    v = m.vertex_matrix()
    f = m.face_matrix()
    w = m.wedge_tex_coord_matrix().reshape(-1, 3, 2)
    # one output vertex per (vertex, uv) pair: split again along texture seams
    key = {}
    out_p, out_uv, out_src = [], [], []
    out_f = np.empty_like(f)
    for fi in range(len(f)):
        for k in range(3):
            vi = int(f[fi, k])
            u = (round(float(w[fi, k, 0]), 6), round(float(w[fi, k, 1]), 6))
            kk = (vi, u)
            idx = key.get(kk)
            if idx is None:
                idx = len(out_p)
                key[kk] = idx
                out_p.append(v[vi])
                out_uv.append(u)
                out_src.append(vi)
            out_f[fi, k] = idx
    return np.array(out_p), np.array(out_uv), out_f, np.array(out_src), v


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--sex', required=True, choices=['male', 'female'])
    ap.add_argument('--work', required=True)
    ap.add_argument('--tris', type=int, default=31000)
    ap.add_argument('--head-tris', type=int, default=7000)
    ap.add_argument('--hand-tris', type=int, default=5600, help='both hands together')
    ap.add_argument('--foot-tris', type=int, default=2400, help='both feet together')
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    pos, uv, tri, img = load_meshy(a.src)
    # stand on the floor, centred, at the fixed height; Meshy bodies already face +z with y up
    lo, hi = pos.min(0), pos.max(0)
    s = HEIGHT[a.sex] / (hi[1] - lo[1])
    pos = (pos - np.array([(lo[0] + hi[0]) / 2, lo[1], 0.0])) * s
    feet = pos[pos[:, 1] < 0.08]
    pos[:, 2] -= (feet[:, 2].min() + feet[:, 2].max()) / 2 * 0.0  # keep Meshy's own z origin (the body's centre line)
    p, u, f, src, welded = simplify(pos, uv, tri, a.tris, HEIGHT[a.sex] * HEAD_FROM, a.head_tris, a.hand_tris, a.foot_tris)
    np.savez(os.path.join(a.work, f'{a.sex}_body.npz'), pos=p, uv=u, tri=f, weld=src, welded=welded)
    img.save(os.path.join(a.work, f'{a.sex}_color.png'))
    print(f'{a.sex}: {len(tri)} -> {len(f)} triangles, {len(p)} vertices ({len(welded)} welded), height {p[:, 1].max():.3f} m')


if __name__ == '__main__':
    main()
