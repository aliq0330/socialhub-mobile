/** Holes and slits: the gaps the layer pass leaves are closed; the garment's real openings (the longest rims) stay open. */
import { boundaryEdges, compact, rims, type Mesh, type Rim } from './mesh.ts';

/** The UV of each boundary edge's corners, from the triangle that owns the edge: [u0, v0, u1, v1] keyed by "a,b". */
function edgeUvs(m: Mesh): Map<string, number[]> {
  const out = new Map<string, number[]>();
  if (!m.uv) return out;
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) for (let k = 0; k < 3; k += 1) {
    const k2 = (k + 1) % 3;
    out.set(`${f[t + k]},${f[t + k2]}`, [m.uv[(t + k) * 2]!, m.uv[(t + k) * 2 + 1]!, m.uv[(t + k2) * 2]!, m.uv[(t + k2) * 2 + 1]!]);
  }
  return out;
}

/** Orders a rim's edges into closed loops of vertices (following u -> v). */
function loopsOf(edges: Array<[number, number]>): number[][] {
  const next = new Map<number, number[]>();
  for (const [u, v] of edges) {
    const l = next.get(u);
    if (l) l.push(v);
    else next.set(u, [v]);
  }
  const used = new Set<string>();
  const loops: number[][] = [];
  for (const [u0, v0] of edges) {
    if (used.has(`${u0},${v0}`)) continue;
    const loop = [u0];
    let u = u0, v = v0;
    used.add(`${u},${v}`);
    for (let guard = 0; guard < 100000 && v !== u0; guard += 1) {
      loop.push(v);
      const cand = (next.get(v) ?? []).find((w) => !used.has(`${v},${w}`));
      if (cand === undefined) break;
      used.add(`${v},${cand}`);
      u = v;
      v = cand;
    }
    void u;
    loops.push(loop);
  }
  return loops;
}

/**
 * Closes every rim but the `openings` longest. A small hole is a fan round its centre; a larger one gets concentric rings first
 * (so its triangles stay about the size of their neighbours and bend like cloth).
 */
export function fillHoles(m: Mesh, keepRim: (r: Rim, all: Rim[]) => boolean): { mesh: Mesh; kept: number[]; closed: number } {
  const all = rims(m);
  const kept = all.filter((r) => keepRim(r, all));
  const toClose = all.filter((r) => !kept.includes(r));
  if (!toClose.length) return { mesh: m, kept: all.map((r) => r.perimeter), closed: 0 };
  const euv = edgeUvs(m);
  const pos: number[] = Array.from(m.pos);
  const faces: number[] = Array.from(m.faces);
  const uv: number[] | null = m.uv ? Array.from(m.uv) : null;
  const P = (v: number) => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!];
  const addV = (x: number[]) => {
    pos.push(x[0]!, x[1]!, x[2]!);
    return pos.length / 3 - 1;
  };
  for (const rim of toClose) {
    for (const loop of loopsOf(rim.edges)) {
      const n = loop.length;
      if (n < 3) continue;
      // the corner uv of each rim vertex, from the edge leaving it along the loop
      const ruv = loop.map((v, i) => {
        const e = euv.get(`${loop[(i + 1) % n]},${v}`) ?? euv.get(`${v},${loop[(i + 1) % n]}`);
        return e ? (euv.has(`${loop[(i + 1) % n]},${v}`) ? [e[2]!, e[3]!] : [e[0]!, e[1]!]) : [0, 0];
      });
      const c = [0, 0, 0];
      let per = 0;
      loop.forEach((v, i) => {
        const p = P(v);
        c[0] += p[0]! / n;
        c[1] += p[1]! / n;
        c[2] += p[2]! / n;
        const q = P(loop[(i + 1) % n]!);
        per += Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
      });
      const cu = [ruv.reduce((a, x) => a + x[0]!, 0) / n, ruv.reduce((a, x) => a + x[1]!, 0) / n];
      const rings = Math.min(4, Math.floor(per / 0.08));
      let prev = loop.slice();
      let prevUv = ruv;
      for (let r = 1; r <= rings; r += 1) {
        const f = r / (rings + 1);
        const ring = loop.map((v) => {
          const p = P(v);
          return addV([p[0]! + (c[0]! - p[0]!) * f, p[1]! + (c[1]! - p[1]!) * f, p[2]! + (c[2]! - p[2]!) * f]);
        });
        const ringUv = ruv.map((x) => [x[0]! + (cu[0]! - x[0]!) * f, x[1]! + (cu[1]! - x[1]!) * f]);
        for (let i = 0; i < n; i += 1) {
          const j = (i + 1) % n;
          // the boundary runs u -> v in its own triangle, so the patch runs the other way: v -> u
          faces.push(prev[j]!, prev[i]!, ring[i]!, prev[j]!, ring[i]!, ring[j]!);
          uv?.push(...prevUv[j]!, ...prevUv[i]!, ...ringUv[i]!, ...prevUv[j]!, ...ringUv[i]!, ...ringUv[j]!);
        }
        prev = ring;
        prevUv = ringUv;
      }
      const ci = addV(c);
      for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n;
        faces.push(prev[j]!, prev[i]!, ci);
        uv?.push(...prevUv[j]!, ...prevUv[i]!, ...cu);
      }
    }
  }
  return {
    mesh: { pos: Float64Array.from(pos), faces: Uint32Array.from(faces), uv: uv ? Float32Array.from(uv) : null },
    kept: kept.map((r) => r.perimeter),
    closed: toClose.length,
  };
}

/**
 * Closes slits running into an opening from its edge: wherever the rim turns back on itself at a sharp point, the two vertices
 * beside the point are joined, again and again, until no such point is left.
 */
export function zipSlits(m: Mesh, maxAngle = 30, maxGap = 0.025): { mesh: Mesh; zipped: number } {
  const pos = m.pos.slice();
  let faces = m.faces.slice();
  let uv = m.uv ? m.uv.slice() : null;
  let zipped = 0;
  const cosMax = Math.cos((maxAngle * Math.PI) / 180);
  for (let round = 0; round < 500; round += 1) {
    const pair = new Map<number, Set<number>>();
    for (const [u, v] of boundaryEdges({ pos, faces, uv: null })) {
      if (!pair.has(u)) pair.set(u, new Set());
      if (!pair.has(v)) pair.set(v, new Set());
      pair.get(u)!.add(v);
      pair.get(v)!.add(u);
    }
    let best: [number, number, number] | null = null;
    for (const [v, ns] of pair) {
      if (ns.size !== 2) continue;
      const [a, b] = [...ns] as [number, number];
      const da = [pos[a * 3]! - pos[v * 3]!, pos[a * 3 + 1]! - pos[v * 3 + 1]!, pos[a * 3 + 2]! - pos[v * 3 + 2]!];
      const db = [pos[b * 3]! - pos[v * 3]!, pos[b * 3 + 1]! - pos[v * 3 + 1]!, pos[b * 3 + 2]! - pos[v * 3 + 2]!];
      const gap = Math.hypot(pos[a * 3]! - pos[b * 3]!, pos[a * 3 + 1]! - pos[b * 3 + 1]!, pos[a * 3 + 2]! - pos[b * 3 + 2]!);
      const cos = (da[0]! * db[0]! + da[1]! * db[1]! + da[2]! * db[2]!) / Math.max(Math.hypot(...da) * Math.hypot(...db), 1e-12);
      if (cos > cosMax && gap < maxGap && (!best || gap < best[0])) best = [gap, a, b];
    }
    if (!best) break;
    const [, a, b] = best;
    for (let k = 0; k < 3; k += 1) pos[a * 3 + k] = (pos[a * 3 + k]! + pos[b * 3 + k]!) / 2;
    for (let i = 0; i < faces.length; i += 1) if (faces[i] === b) faces[i] = a;
    zipped += 1;
    // drop the triangles the join collapsed (with their corner UVs)
    const keep: number[] = [];
    for (let t = 0; t < faces.length; t += 3) if (faces[t] !== faces[t + 1] && faces[t + 1] !== faces[t + 2] && faces[t] !== faces[t + 2]) keep.push(t / 3);
    if (keep.length * 3 !== faces.length) {
      const nf = new Uint32Array(keep.length * 3);
      const nu = uv ? new Float32Array(keep.length * 6) : null;
      keep.forEach((t, i) => {
        nf.set(faces.subarray(t * 3, t * 3 + 3), i * 3);
        if (nu && uv) nu.set(uv.subarray(t * 6, t * 6 + 6), i * 6);
      });
      faces = nf;
      uv = nu;
    }
  }
  if (!zipped) return { mesh: m, zipped };
  return { mesh: compact({ pos, faces, uv }), zipped };
}

/**
 * Which rims are the garment's real openings, by where they are (not by size: a gap left by the layer pass can be longer than a
 * neckline). Top: the lowest middle rim (hem), the highest middle rim (neck) and the outermost rim on each side (cuffs; or the
 * armholes of a sleeveless top). Trousers: the highest middle rim (waist) and the lowest rim on each side (leg ends). A rim shorter
 * than 12 cm is never an opening. Shoes and hair keep every rim.
 */
export function openingPicker(slot: 'top' | 'bottom' | 'shoes' | 'hair'): (r: Rim, all: Rim[]) => boolean {
  if (slot === 'shoes' || slot === 'hair') return () => true;
  let chosen: Set<Rim> | null = null;
  return (r, all) => {
    if (!chosen) {
      chosen = new Set();
      const big = all.filter((x) => x.perimeter >= 0.12);
      const middle = big.filter((x) => Math.abs(x.centre[0]) < 0.12);
      const byY = [...middle].sort((a, b) => a.centre[1] - b.centre[1]);
      if (slot === 'top') {
        if (byY[0]) chosen.add(byY[0]);
        if (byY.length > 1) chosen.add(byY[byY.length - 1]!);
        for (const side of [1, -1]) {
          const out = big.filter((x) => x.centre[0] * side > 0.12).sort((a, b) => b.centre[0] * side - a.centre[0] * side);
          if (out[0]) chosen.add(out[0]);
        }
      } else {
        if (byY.length) chosen.add(byY[byY.length - 1]!);
        for (const side of [1, -1]) {
          const legs = big.filter((x) => x.centre[0] * side > 0.02 && !chosen!.has(x)).sort((a, b) => a.centre[1] - b.centre[1]);
          if (legs[0]) chosen.add(legs[0]);
        }
      }
    }
    return chosen.has(r);
  };
}
