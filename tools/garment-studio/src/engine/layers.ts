/**
 * The outer layer of a garment made as a closed shell with thickness (Meshy makes cloth this way: an outer and an inner surface
 * a few millimetres apart, joined round every opening). Rays go out along the body's normals from points spread over the skin,
 * starting a little inside it (the placed garment can lie partly inside the body); the first garment triangle each ray leaves
 * through (its normal along the ray) is outer. A single-layer garment keeps all of its outward-facing surface the same way.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { Body, Closest } from './body.ts';
import { adjacency, bounds, faceComponents, faceNormals, filterFaces, rims, vertexNormals, type Mesh } from './mesh.ts';

export function garmentBvh(m: Mesh): MeshBVH {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(m.pos), 3));
  g.setIndex(new BufferAttribute(m.faces.slice(), 1));
  // indirect: face indexes of the hits stay those of the mesh
  return new MeshBVH(g, { indirect: true });
}

/**
 * Turns every part whose surface faces the body (a single-layer file exported with its normals inwards) the right way out.
 * A part's facing is its area-weighted mean of (triangle normal . body normal at the nearest skin): about -1 for an inside-out
 * single layer, about 0 for a closed shell with thickness (its outer and inner layers face opposite ways), about +1 for a
 * single layer facing out. Only a clear inward mean flips, so a shell is never turned.
 */
export function orientParts(m: Mesh, body: Body): { mesh: Mesh; flipped: number; turned: Uint8Array } {
  const { label, sizes } = faceComponents(m);
  const fn = faceNormals(m);
  const sum = new Float64Array(sizes.length), area = new Float64Array(sizes.length);
  const c: Closest = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, dist: 0, gap: 0, face: 0 };
  const nt = m.faces.length / 3;
  for (let t = 0; t < nt; t += 1) {
    const a = m.faces[t * 3]! * 3, b = m.faces[t * 3 + 1]! * 3, d = m.faces[t * 3 + 2]! * 3;
    const r = body.closest((m.pos[a]! + m.pos[b]! + m.pos[d]!) / 3, (m.pos[a + 1]! + m.pos[b + 1]! + m.pos[d + 1]!) / 3, (m.pos[a + 2]! + m.pos[b + 2]! + m.pos[d + 2]!) / 3, c, 0.4);
    if (!r) continue;
    const l = Math.hypot(fn[t * 3]!, fn[t * 3 + 1]!, fn[t * 3 + 2]!);
    sum[label[t]!] += fn[t * 3]! * r.nx + fn[t * 3 + 1]! * r.ny + fn[t * 3 + 2]! * r.nz;
    area[label[t]!] += l;
  }
  const flip = Array.from(sum, (s, i) => area[i]! > 0 && s / area[i]! < -0.4);
  const flipped = flip.filter(Boolean).length;
  // the vertices of the turned parts (the bake turns the file's detail with them)
  const turned = new Uint8Array(m.pos.length / 3);
  if (!flipped) return { mesh: m, flipped: 0, turned };
  for (let t = 0; t < nt; t += 1) if (flip[label[t]!]) for (let k = 0; k < 3; k += 1) turned[m.faces[t * 3 + k]!] = 1;
  const faces = m.faces.slice();
  const uv = m.uv ? m.uv.slice() : null;
  for (let t = 0; t < nt; t += 1) {
    if (!flip[label[t]!]) continue;
    const k = faces[t * 3 + 1]!;
    faces[t * 3 + 1] = faces[t * 3 + 2]!;
    faces[t * 3 + 2] = k;
    if (uv) {
      // corner UVs travel with their corners
      const u = uv[(t * 3 + 1) * 2]!, v = uv[(t * 3 + 1) * 2 + 1]!;
      uv[(t * 3 + 1) * 2] = uv[(t * 3 + 2) * 2]!;
      uv[(t * 3 + 1) * 2 + 1] = uv[(t * 3 + 2) * 2 + 1]!;
      uv[(t * 3 + 2) * 2] = u;
      uv[(t * 3 + 2) * 2 + 1] = v;
    }
  }
  return { mesh: { ...m, faces, uv }, flipped, turned };
}

/** `turned`: per vertex of `m0`, 1 in a part that was turned the right way out. */
export function outerLayer(m0: Mesh, body: Body, reach = 0.16): { mesh: Mesh; rays: number; seeds: number; kept: number; flipped: number; turned: Uint8Array } {
  const { mesh: m, flipped, turned } = orientParts(m0, body);
  const bvh = garmentBvh(m);
  const fn = faceNormals(m);
  const bb = bounds(m.pos);
  const lm = body.lm;
  const s = body.samples, sn = body.sampleNormals;
  const hit = new Uint8Array(m.faces.length / 3);
  const ray = new Ray(new Vector3(), new Vector3());
  let rays = 0;
  for (let i = 0; i < s.length; i += 3) {
    const x = s[i]!, y = s[i + 1]!, z = s[i + 2]!;
    if (x < bb.min[0] - 0.03 || x > bb.max[0] + 0.03 || y < bb.min[1] - 0.03 || y > bb.max[1] + 0.03 || z < bb.min[2] - 0.05 || z > bb.max[2] + 0.05) continue;
    // rays start well inside the skin (the placed garment can lie inside the body, e.g. a woman's top on the man's chest), but
    // never past the middle of a limb: the arms, the lower legs and the thighs get shallower starts than the torso
    const arm = Math.abs(x) > lm.armpitX + 0.03 && y > lm.armpitY - 0.12;
    const torso = !arm && y > lm.crotchY + 0.05 && y < lm.shoulderTopY + 0.02;
    const depth = arm ? 0.025 : torso ? 0.07 : y < lm.kneeY ? 0.03 : 0.05;
    const nx = sn[i]!, ny = sn[i + 1]!, nz = sn[i + 2]!;
    ray.origin.set(x - nx * depth, y - ny * depth, z - nz * depth);
    ray.direction.set(nx, ny, nz);
    rays += 1;
    const hits = bvh.raycast(ray, DoubleSide, 1e-5, reach + depth);
    let best = -1, bestD = Infinity;
    for (const h of hits) {
      const f = h.faceIndex!;
      if (fn[f * 3]! * nx + fn[f * 3 + 1]! * ny + fn[f * 3 + 2]! * nz <= 0) continue;
      if (h.distance < bestD) {
        bestD = h.distance;
        best = f;
      }
    }
    if (best >= 0) hit[best] = 1;
  }
  // the rays seed the outer layer; it is then grown across shared edges into every triangle that faces away from the body
  // (the inner layer faces the body; the narrow band round each opening, where the layers meet, turns away and stops the growth)
  const nt = m.faces.length / 3;
  const outward = new Float32Array(nt);
  const c: Closest = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, dist: 0, gap: 0, face: 0 };
  for (let t = 0; t < nt; t += 1) {
    const a = m.faces[t * 3]! * 3, b = m.faces[t * 3 + 1]! * 3, d = m.faces[t * 3 + 2]! * 3;
    const cx = (m.pos[a]! + m.pos[b]! + m.pos[d]!) / 3, cy = (m.pos[a + 1]! + m.pos[b + 1]! + m.pos[d + 1]!) / 3, cz = (m.pos[a + 2]! + m.pos[b + 2]! + m.pos[d + 2]!) / 3;
    const l = Math.hypot(fn[t * 3]!, fn[t * 3 + 1]!, fn[t * 3 + 2]!) || 1;
    const r = body.closest(cx, cy, cz, c, 0.4);
    outward[t] = r ? (fn[t * 3]! * r.nx + fn[t * 3 + 1]! * r.ny + fn[t * 3 + 2]! * r.nz) / l : 0;
  }
  // triangles across each edge
  const nv = m.pos.length / 3;
  const edgeTri = new Map<number, number>();
  const nbr: number[][] = Array.from({ length: nt }, () => []);
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) {
    const u = m.faces[t * 3 + k]!, v = m.faces[t * 3 + ((k + 1) % 3)]!;
    const key = u < v ? u * nv + v : v * nv + u;
    const o = edgeTri.get(key);
    if (o === undefined) edgeTri.set(key, t);
    else {
      nbr[t]!.push(o);
      nbr[o]!.push(t);
    }
  }
  const queue: number[] = [];
  for (let t = 0; t < nt; t += 1) if (hit[t]) queue.push(t);
  const seeds = queue.length;
  while (queue.length) {
    const t = queue.pop()!;
    const lt = Math.hypot(fn[t * 3]!, fn[t * 3 + 1]!, fn[t * 3 + 2]!) || 1;
    for (const o of nbr[t]!) {
      if (hit[o] || outward[o]! < 0.15) continue;
      const lo = Math.hypot(fn[o * 3]!, fn[o * 3 + 1]!, fn[o * 3 + 2]!) || 1;
      // a sharp crease (a seam) may be crossed; the turn round an opening is stopped by the outward test above
      if ((fn[t * 3]! * fn[o * 3]! + fn[t * 3 + 1]! * fn[o * 3 + 1]! + fn[t * 3 + 2]! * fn[o * 3 + 2]!) / (lt * lo) < -0.5) continue;
      hit[o] = 1;
      queue.push(o);
    }
  }
  const mesh = filterFaces(m, (t) => hit[t] === 1);
  return { mesh, rays, seeds, kept: mesh.faces.length / 3, flipped, turned };
}

/** A rim this long or longer is an opening (neck, hem, sleeve or leg end, waist), m. */
export const OPENING = 0.12;

/**
 * The cloth turning under at an opening (the bottom of the hem's fold, a rolled cuff or neck rib) taken off the outer layer, so
 * that its edge runs along the fold's crest. The outer layer keeps the fold's turn as far as it faces away from the body, and the
 * point where it stops jumps from one triangle to the next along the edge: kept fine, that edge curls inward in a zigzag. A
 * triangle goes when it lies within `depth` (along the surface) of an opening, faces more than 60° away from the cloth around it
 * (its vertex normals averaged over a few centimetres), and is joined to the opening through such triangles.
 */
export function trimTurn(m: Mesh, depth = 0.012, minCos = 0.5): { mesh: Mesh; trimmed: number } {
  const nv = m.pos.length / 3, nt = m.faces.length / 3;
  const from: number[] = [];
  for (const r of rims(m)) if (r.perimeter >= OPENING) from.push(...r.verts);
  if (!from.length) return { mesh: m, trimmed: 0 };
  const adj = adjacency(m);
  const P = m.pos;
  // distance from the openings along the edges
  const dist = new Float64Array(nv).fill(Infinity);
  const queue: number[] = [];
  for (const v of from) {
    dist[v] = 0;
    queue.push(v);
  }
  for (let qi = 0; qi < queue.length; qi += 1) {
    const v = queue[qi]!;
    for (let i = adj.start[v]!; i < adj.start[v + 1]!; i += 1) {
      const u = adj.list[i]!;
      const d = dist[v]! + Math.hypot(P[u * 3]! - P[v * 3]!, P[u * 3 + 1]! - P[v * 3 + 1]!, P[u * 3 + 2]! - P[v * 3 + 2]!);
      if (d < dist[u]! && d <= depth * 3) {
        dist[u] = d;
        queue.push(u);
      }
    }
  }
  // the cloth's direction next to the opening: vertex normals averaged a little, then carried from beyond the band into it (the
  // band's own normals lean into the turn)
  let n = vertexNormals(m);
  const band = (v: number) => dist[v]! <= depth;
  for (let r = 0; r < 40; r += 1) {
    const next = new Float32Array(n.length);
    for (let v = 0; v < nv; v += 1) {
      const own = r >= 10 && band(v) ? 0 : 1;
      let x = n[v * 3]! * own, y = n[v * 3 + 1]! * own, z = n[v * 3 + 2]! * own;
      for (let e = adj.start[v]!; e < adj.start[v + 1]!; e += 1) {
        const u = adj.list[e]!;
        if (r >= 10 && band(u) && !band(v)) continue;
        x += n[u * 3]!;
        y += n[u * 3 + 1]!;
        z += n[u * 3 + 2]!;
      }
      const l = Math.hypot(x, y, z);
      next[v * 3] = l > 1e-9 ? x / l : 0;
      next[v * 3 + 1] = l > 1e-9 ? y / l : 0;
      next[v * 3 + 2] = l > 1e-9 ? z / l : 0;
    }
    n = next;
  }
  const fn = faceNormals(m);
  const turn = new Uint8Array(nt);
  for (let t = 0; t < nt; t += 1) {
    const a = m.faces[t * 3]!, b = m.faces[t * 3 + 1]!, c = m.faces[t * 3 + 2]!;
    if (!(dist[a]! <= depth && dist[b]! <= depth && dist[c]! <= depth)) continue;
    const rx = n[a * 3]! + n[b * 3]! + n[c * 3]!, ry = n[a * 3 + 1]! + n[b * 3 + 1]! + n[c * 3 + 1]!, rz = n[a * 3 + 2]! + n[b * 3 + 2]! + n[c * 3 + 2]!;
    const fx = fn[t * 3]!, fy = fn[t * 3 + 1]!, fz = fn[t * 3 + 2]!;
    const cos = (fx * rx + fy * ry + fz * rz) / ((Math.hypot(fx, fy, fz) * Math.hypot(rx, ry, rz)) || 1);
    if (cos < minCos) turn[t] = 1;
  }
  // only the turning triangles joined to an opening: from those with a vertex on it, across shared edges
  const onRim = new Uint8Array(nv);
  for (const v of from) onRim[v] = 1;
  const edgeTri = new Map<number, number[]>();
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) {
    const u = m.faces[t * 3 + k]!, v = m.faces[t * 3 + ((k + 1) % 3)]!;
    const key = u < v ? u * nv + v : v * nv + u;
    const l = edgeTri.get(key);
    if (l) l.push(t);
    else edgeTri.set(key, [t]);
  }
  const gone = new Uint8Array(nt);
  const q: number[] = [];
  for (let t = 0; t < nt; t += 1) if (turn[t] && (onRim[m.faces[t * 3]!] || onRim[m.faces[t * 3 + 1]!] || onRim[m.faces[t * 3 + 2]!])) {
    gone[t] = 1;
    q.push(t);
  }
  for (let qi = 0; qi < q.length; qi += 1) {
    const t = q[qi]!;
    for (let k = 0; k < 3; k += 1) {
      const u = m.faces[t * 3 + k]!, v = m.faces[t * 3 + ((k + 1) % 3)]!;
      for (const o of edgeTri.get(u < v ? u * nv + v : v * nv + u)!) {
        if (gone[o] || !turn[o]) continue;
        gone[o] = 1;
        q.push(o);
      }
    }
  }
  let trimmed = 0;
  for (let t = 0; t < nt; t += 1) trimmed += gone[t]!;
  return { mesh: trimmed ? filterFaces(m, (t) => !gone[t]) : m, trimmed };
}
