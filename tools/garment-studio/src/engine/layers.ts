/**
 * The outer layer of a garment made as a closed shell with thickness (Meshy makes cloth this way: an outer and an inner surface
 * a few millimetres apart, joined round every opening). Rays go out along the body's normals from points spread over the skin,
 * starting a little inside it (the placed garment can lie partly inside the body); the first garment triangle each ray leaves
 * through (its normal along the ray) is outer. A single-layer garment keeps all of its outward-facing surface the same way.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { Body, Closest } from './body.ts';
import { bounds, faceNormals, filterFaces, type Mesh } from './mesh.ts';

export function garmentBvh(m: Mesh): MeshBVH {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(m.pos), 3));
  g.setIndex(new BufferAttribute(m.faces.slice(), 1));
  // indirect: face indexes of the hits stay those of the mesh
  return new MeshBVH(g, { indirect: true });
}

export function outerLayer(m: Mesh, body: Body, reach = 0.16): { mesh: Mesh; rays: number; seeds: number; kept: number } {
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
  return { mesh, rays, seeds, kept: mesh.faces.length / 3 };
}
