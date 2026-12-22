import * as THREE from 'three';

import type { Hole, P2 } from '../engine/holes';
import { heightAt, inside } from '../engine/physics';

export const WALL = 0.13;
export const WALL_HIGH = 0.15;
/** The lawn around the course lies this much lower. */
export const LAWN = -0.24;

const area = (r: readonly P2[]): number => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]!; return a + p[0] * q[1] - q[0] * p[1]; }, 0);

/** The grass of a hole: a fine net of points that follows the hills, its rim pulled onto the boards, mown in stripes. */
export function grassGeometry(h: Hole, light: THREE.Color, dark: THREE.Color, cell: number): THREE.BufferGeometry {
  const xs = h.out.map((p) => p[0]);
  const zs = h.out.map((p) => p[1]);
  const [x0, z0] = [Math.min(...xs) - cell / 2, Math.min(...zs) - cell / 2];
  const nx = Math.ceil((Math.max(...xs) - x0) / cell) + 1;
  const nz = Math.ceil((Math.max(...zs) - z0) / cell) + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  const on: boolean[] = [];
  const nearest = (x: number, z: number): P2 => {
    let best: P2 = [x, z];
    let far = Infinity;
    h.out.forEach((a, i) => {
      const b = h.out[(i + 1) % h.out.length]!;
      const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)));
      const d = Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z);
      if (d < far) { far = d; best = [a[0] + ex * t, a[1] + ez * t]; }
    });
    return best;
  };
  for (let k = 0; k <= nz; k += 1) for (let i = 0; i <= nx; i += 1) {
    let [x, z] = [x0 + i * cell, z0 + k * cell];
    const ok = inside(h.out, x, z);
    on.push(ok);
    if (!ok) [x, z] = nearest(x, z);
    const y = heightAt(h, x, z);
    pos.push(x, y, z);
    uv.push(x * 0.9, z * 0.9);
    const e = 0.02;
    const n = new THREE.Vector3((heightAt(h, x - e, z) - heightAt(h, x + e, z)) / (2 * e), 1, (heightAt(h, x, z - e) - heightAt(h, x, z + e)) / (2 * e)).normalize();
    nor.push(n.x, n.y, n.z);
    const c = Math.floor((x + 40) / 0.55) % 2 === Math.floor((z + 40) / 0.55) % 2 ? light : dark;
    // The light comes from the far left: slopes towards it are brighter, slopes away from it darker, and tops brighter than dents.
    const s = Math.min(1.5, Math.max(0.5, 1 + y * 0.45 - (n.x / n.y) * 0.5 - (n.z / n.y) * 0.62));
    col.push(c.r * s, c.g * s, c.b * s);
  }
  const w = nx + 1;
  for (let k = 0; k < nz; k += 1) for (let i = 0; i < nx; i += 1) {
    const a = k * w + i;
    if (!(on[a] || on[a + 1] || on[a + w] || on[a + w + 1])) continue;
    index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

/** The boards around a hole, or around an island in it: they climb with the grass and stand on the lawn. */
export function boardGeometry(h: Hole, ring: readonly P2[], paints: readonly THREE.Color[], island: boolean): THREE.BufferGeometry {
  const turn = (area(ring) > 0 ? 1 : -1) * (island ? -1 : 1);
  const n = ring.length;
  const normal = (i: number): P2 => { const [a, b] = [ring[i % n]!, ring[(i + 1) % n]!]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [((b[1] - a[1]) / l) * turn, (-(b[0] - a[0]) / l) * turn]; };
  const corner = (i: number): P2 => { const [p, q] = [normal((i + n - 1) % n), normal(i % n)]; const k = 1 + p[0] * q[0] + p[1] * q[1]; return [(p[0] + q[0]) / k, (p[1] + q[1]) / k]; };
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], paint: THREE.Color, shade: number) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(paint.r * shade, paint.g * shade, paint.b * shade); }
  };
  const thick = island ? 0 : WALL;
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [ring[i]!, ring[(i + 1) % n]!];
    const [ca, cb] = [corner(i), corner(i + 1)];
    const parts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.32));
    for (let j = 0; j < parts; j += 1, k += 1) {
      const at = (t: number) => {
        const p: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const m: P2 = t === 0 ? ca : t === 1 ? cb : normal(i);
        const y = heightAt(h, p[0], p[1]);
        return { in0: [p[0], y - 0.02, p[1]], in1: [p[0], y + WALL_HIGH, p[1]], out1: [p[0] + m[0] * thick, y + WALL_HIGH, p[1] + m[1] * thick], out0: [p[0] + m[0] * thick, LAWN, p[1] + m[1] * thick] };
      };
      const [s, e] = [at(j / parts), at((j + 1) / parts)];
      const paint = paints[k % paints.length]!;
      const flip = turn < 0 !== island;
      const q = (w: number[], x: number[], y: number[], z: number[], shade: number) => (flip ? quad(z, y, x, w, paint, shade) : quad(w, x, y, z, paint, shade));
      if (island) q(e.in0, e.in1, s.in1, s.in0, 0.92);
      else { q(s.in0, s.in1, e.in1, e.in0, 0.8); q(s.in1, s.out1, e.out1, e.in1, 1); q(s.out1, s.out0, e.out0, e.out1, 0.86); }
    }
  }
  if (island) {
    const shape = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
    const y = heightAt(h, ring[0]![0], ring[0]![1]) + WALL_HIGH;
    for (const t of shape) for (const v of [t[0]!, t[2]!, t[1]!]) { const p = ring[v]!; pos.push(p[0], y, p[1]); col.push(paints[0]!.r, paints[0]!.g, paints[0]!.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A flat patch that lies on the grass (sand, arrows): a disc or a rectangle, following the hills. */
export function patchGeometry(h: Hole, x: number, z: number, w: number, d: number, round: boolean, lift: number): THREE.BufferGeometry {
  const g = round ? new THREE.CircleGeometry(1, 40) : new THREE.PlaneGeometry(2, 2, 6, 6);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i += 1) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const wave = round && i > 0 ? 1 + 0.05 * Math.sin(a * 5) + 0.035 * Math.sin(a * 9 + 1) : 1;
    const [px, pz] = [x + p.getX(i) * w * wave, z + p.getZ(i) * d * wave];
    p.setXYZ(i, px, heightAt(h, px, pz) + lift, pz);
  }
  g.computeVertexNormals();
  return g;
}
