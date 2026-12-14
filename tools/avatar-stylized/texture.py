"""Texture helpers of the stylized avatar pipeline: a fresh UV atlas for a simplified mesh (xatlas, with more texels for the head)
and baking colours from the original high-detail mesh into it.

Simplifying a mesh moves texture coordinates along the edges of the original texture's charts, which shows as flat blotches;
re-baking into a new atlas avoids that and pads every chart so mipmaps do not bleed.
"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree


def weld(pos, tri, eps=1e-6):
    """Merges vertices at the same position (texture seams) -> (welded positions, triangles, map old->new)."""
    key = np.round(pos / eps).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    return pos[first], inv[tri], inv


def head_weighted(pos, neck_y, chin_y, scale):
    """Positions with the head blown up (only for laying out the atlas): the head gets `scale`^2 times the texel density."""
    c = pos[pos[:, 1] > chin_y].mean(0)
    w = np.clip((pos[:, 1] - neck_y) / max(chin_y - neck_y, 1e-6), 0, 1)
    w = w * w * (3 - 2 * w)
    return pos + (pos - c) * ((scale - 1) * w)[:, None]


def hands_feet_weighted(pos, hand_x, foot_top, hand_scale, foot_scale):
    """Layout-only warp like head_weighted: each hand (beyond |x| = hand_x) and each foot (below foot_top) is blown up about its own
    centre, so the atlas gives it hand_scale^2 / foot_scale^2 times the texel density."""
    out = pos.copy()
    for side in (1, -1):
        for sel, k, ramp, axis in ((side * pos[:, 0] > hand_x, hand_scale, 0.04, 0), (pos[:, 1] < foot_top, foot_scale, 0.02, 1)):
            if axis == 1:
                sel = sel & (side * pos[:, 0] > 0)
            if not sel.any() or k == 1:
                continue
            c = pos[sel].mean(0)
            d = (side * pos[:, 0] - hand_x) if axis == 0 else (foot_top - pos[:, 1])
            w = np.clip(d / ramp, 0, 1)
            w = w * w * (3 - 2 * w)
            if axis == 1:
                w = w * (side * pos[:, 0] > 0)
            out += (pos - c) * ((k - 1) * w)[:, None]
    return out


def atlas(pos, tri, layout_pos, size, padding=4):
    """New UVs for (pos, tri): returns (vertex index into pos, uv in 0..1, triangles)."""
    import xatlas
    a = xatlas.Atlas()
    a.add_mesh(layout_pos.astype(np.float32), tri.astype(np.uint32))
    co = xatlas.ChartOptions()
    co.max_iterations = 4
    po = xatlas.PackOptions()
    po.resolution = size
    po.padding = padding
    po.bilinear = True
    po.bruteForce = False
    a.generate(co, po)
    vmap, idx, uv = a[0]
    return vmap.astype(np.int64), uv.astype(np.float64), idx.astype(np.int64)


def raster(uv, tri, pos, size):
    """Rasterises triangles in texture space: per texel the triangle id and barycentrics (-1 where empty)."""
    tid = -np.ones((size, size), np.int64)
    bary = np.zeros((size, size, 3), np.float32)
    px = uv * size - 0.5
    for t in range(len(tri)):
        a, b, c = px[tri[t]]
        x0 = int(max(np.floor(min(a[0], b[0], c[0])), 0))
        x1 = int(min(np.ceil(max(a[0], b[0], c[0])), size - 1))
        y0 = int(max(np.floor(min(a[1], b[1], c[1])), 0))
        y1 = int(min(np.ceil(max(a[1], b[1], c[1])), size - 1))
        if x1 < x0 or y1 < y0:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-12:
            continue
        l0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        l1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        l2 = 1 - l0 - l1
        inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        tid[ys[inside], xs[inside]] = t
        bary[ys[inside], xs[inside]] = np.stack([l0[inside], l1[inside], l2[inside]], -1)
    return tid, bary


class Surface:
    """The original high-detail mesh: closest point and its texture coordinate."""

    def __init__(self, pos, uv, tri):
        self.pos, self.uv, self.tri = pos, uv, tri
        self.tree = cKDTree(pos)
        n = len(pos)
        # triangles around each vertex (CSR)
        flat = tri.reshape(-1)
        order = np.argsort(flat, kind='stable')
        self.vt_tri = order // 3
        self.vt_start = np.searchsorted(flat[order], np.arange(n + 1))

    def closest(self, q, k=6):
        """Closest point on the surface for each query: (triangle id, barycentrics)."""
        _, near = self.tree.query(q, k=k)
        best_d = np.full(len(q), np.inf)
        best_t = np.zeros(len(q), np.int64)
        best_b = np.zeros((len(q), 3))
        cand = []
        for j in range(k):
            v = near[:, j]
            s, e = self.vt_start[v], self.vt_start[v + 1]
            m = int((e - s).max())
            for o in range(m):
                ok = s + o < e
                t = np.where(ok, self.vt_tri[np.minimum(s + o, len(self.vt_tri) - 1)], 0)
                cand.append((t, ok))
        for t, ok in cand:
            p, b = closest_on_tri(q, self.pos[self.tri[t, 0]], self.pos[self.tri[t, 1]], self.pos[self.tri[t, 2]])
            d = np.einsum('ij,ij->i', p - q, p - q)
            better = ok & (d < best_d)
            best_d[better] = d[better]
            best_t[better] = t[better]
            best_b[better] = b[better]
        return best_t, best_b, np.sqrt(best_d)


def closest_on_tri(p, a, b, c):
    """Vectorised closest point on triangles (Ericson). Returns points and barycentrics."""
    ab, ac, ap = b - a, c - a, p - a
    d1 = np.einsum('ij,ij->i', ab, ap)
    d2 = np.einsum('ij,ij->i', ac, ap)
    bp = p - b
    d3 = np.einsum('ij,ij->i', ab, bp)
    d4 = np.einsum('ij,ij->i', ac, bp)
    cp = p - c
    d5 = np.einsum('ij,ij->i', ab, cp)
    d6 = np.einsum('ij,ij->i', ac, cp)
    va = d3 * d6 - d5 * d4
    vb = d5 * d2 - d1 * d6
    vc = d1 * d4 - d3 * d2
    denom = np.where(np.abs(va + vb + vc) < 1e-30, 1e-30, va + vb + vc)
    v = vb / denom
    w = vc / denom
    bary = np.stack([1 - v - w, v, w], -1)
    # regions (vertex / edge) override the face case
    def setb(mask, b0, b1, b2):
        bary[mask] = np.stack([b0[mask], b1[mask], b2[mask]], -1)
    one = np.ones(len(p))
    zero = np.zeros(len(p))
    m_bc = (va <= 0) & (d4 - d3 >= 0) & (d5 - d6 >= 0)
    t = np.clip((d4 - d3) / np.where((d4 - d3) + (d5 - d6) == 0, 1, (d4 - d3) + (d5 - d6)), 0, 1)
    setb(m_bc, zero, 1 - t, t)
    m_ac = (vb <= 0) & (d2 >= 0) & (d6 <= 0)
    t = np.clip(d2 / np.where(d2 - d6 == 0, 1, d2 - d6), 0, 1)
    setb(m_ac, 1 - t, zero, t)
    m_ab = (vc <= 0) & (d1 >= 0) & (d3 <= 0)
    t = np.clip(d1 / np.where(d1 - d3 == 0, 1, d1 - d3), 0, 1)
    setb(m_ab, 1 - t, t, zero)
    setb((d6 >= 0) & (d5 <= d6), zero, zero, one)
    setb((d3 >= 0) & (d4 <= d3), zero, one, zero)
    setb((d1 <= 0) & (d2 <= 0), one, zero, zero)
    pt = a * bary[:, :1] + b * bary[:, 1:2] + c * bary[:, 2:]
    return pt, bary


def sample(img, uv):
    """Bilinear sample of an (h, w, c) float image at glTF UVs (origin top-left)."""
    h, w = img.shape[:2]
    x = np.clip(uv[:, 0] * w - 0.5, 0, w - 1)
    y = np.clip(uv[:, 1] * h - 0.5, 0, h - 1)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    x1 = np.minimum(x0 + 1, w - 1)
    y1 = np.minimum(y0 + 1, h - 1)
    fx = (x - x0)[:, None]
    fy = (y - y0)[:, None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x1] * fx * (1 - fy) + img[y1, x0] * (1 - fx) * fy + img[y1, x1] * fx * fy)


def dilate(img, filled, rings=16):
    """Grows chart colours into the empty texels around them (no dark seams in mipmaps)."""
    out = img.copy()
    mask = filled.copy()
    for _ in range(rings):
        grown = ndimage.binary_dilation(mask)
        ring = grown & ~mask
        if not ring.any():
            break
        acc = np.zeros(out.shape, np.float64)
        cnt = np.zeros(out.shape[:2], np.float64)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                sm = np.roll(np.roll(mask, dy, 0), dx, 1)
                si = np.roll(np.roll(out, dy, 0), dx, 1)
                acc += si * sm[..., None]
                cnt += sm
        sel = ring & (cnt > 0)
        out[sel] = acc[sel] / cnt[sel][:, None]
        mask = mask | sel
    # anything still empty: mean colour
    out[~mask] = out[mask].mean(0)
    return out


def repair_gray(col, filled, region, max_sat=0.2, dark_sat=0.31, dark_lum=0.66, rings=24):
    """Where the Meshy colour map has grey noise (the inner faces of fingers that touch are baked dark and washed out: mean colour
    0.57 0.50 0.46 against skin 0.93 0.65 0.57), repaints the texels of `region` that are not skin coloured from their skin coloured
    neighbours. Returns the new colour and the number of texels repainted."""
    mx = col.max(2)
    sat = (mx - col.min(2)) / np.maximum(mx, 1e-4)
    lum = col.mean(2)
    bad = region & filled & ((sat < max_sat) | ((sat < dark_sat) & (lum < dark_lum)) | (col[..., 1] > col[..., 0] * 0.97))
    bad = ndimage.binary_dilation(bad, iterations=2) & region & filled
    if not bad.any():
        return col, 0
    fixed = dilate(col, filled & ~bad, rings)
    out = col.copy()
    out[bad] = fixed[bad]
    return out, int(bad.sum())
