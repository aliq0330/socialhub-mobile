import * as THREE from 'three';

import { dice } from '../engine/terrain.ts';
import type { Ground } from '../engine/ground.ts';
import { carSolid, personSolid } from './islandModel.ts';
import type { Solid } from './kit.ts';
import { along, roadsOf, type Road } from './roads.ts';

interface Walker {
  road: Road;
  /** The island's own place, and the middle and the reach of the road. */
  x: number;
  z: number;
  mx: number;
  mz: number;
  reach: number;
  o: number;
  speed: number;
  side: number;
  look: number;
}
const LOOKS = 4;
/** Cars are seen from this distance of the camera on, people only from near. */
const FAR = { car: 330, person: 105 };

/** Everybody who moves along the streets: every look is one drawing call for all who have it. */
export class Walkers {
  private readonly all: { cars: Walker[]; people: Walker[] } = { cars: [], people: [] };
  private readonly meshes: { cars: THREE.InstancedMesh[]; people: THREE.InstancedMesh[] } = { cars: [], people: [] };

  constructor(
    private readonly make: (s: Solid, many: number) => THREE.InstancedMesh,
    private readonly remove: (m: THREE.InstancedMesh) => void,
  ) {}

  /** The traffic of an island standing at `x`, `z`; `share`: how much of it. */
  add(g: Ground, x: number, z: number, share: number): void {
    const r = dice(g.n * 5 + 3);
    for (const road of roadsOf(g)) {
      const { long, street: s, p } = road;
      const mid = p[p.length >> 1]!;
      const at = { road, x, z, mx: x + mid[0], mz: z + mid[1], reach: p.reduce((m, q) => Math.max(m, Math.hypot(q[0] - mid[0], q[1] - mid[1])), 0) };
      const put = (to: Walker[], many: number, speed: () => number, side: number) => {
        for (let q = 0; q < many; q++) {
          const w = { ...at, o: r() * long, speed: speed(), side, look: to.length % LOOKS };
          if (r() < share) to.push(w);
        }
      };
      let q = 0;
      if (long > 40) put(this.all.cars, s.busy ? 3 : 1, () => (q++ % 2 ? -1 : 1) * (4.2 + r() * 1.6), s.wide * 0.22);
      if (long > 30) put(this.all.people, g.n <= 1 ? 2 : 3, () => (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.25), s.wide / 2 + 0.5);
    }
    for (const [kind, solid] of [['cars', carSolid], ['people', personSolid]] as const) {
      for (const m of this.meshes[kind]) this.remove(m);
      const n = this.all[kind].length;
      this.meshes[kind] = n ? Array.from({ length: LOOKS }, (_, i) => this.make(solid(i), Math.ceil(n / LOOKS) + 1)) : [];
    }
  }
  /** Puts everybody where they are at the time `t`. */
  move(cam: { x: number; z: number; d: number }, t: number, near: number): void {
    this.put('cars', cam.d < FAR.car * near, cam, t);
    this.put('people', cam.d < FAR.person * near, cam, t);
  }
  private put(kind: 'cars' | 'people', on: boolean, cam: { x: number; z: number; d: number }, t: number): void {
    const meshes = this.meshes[kind];
    for (const m of meshes) {
      m.visible = on;
      m.count = 0;
    }
    if (!on || !meshes.length) return;
    const wide = cam.d * 1.1 + 24;
    for (const w of this.all[kind]) {
      if (Math.abs(w.mx - cam.x) > w.reach + wide || Math.abs(w.mz - cam.z) > w.reach + wide) continue;
      let way = (w.o + t * w.speed) % w.road.long;
      if (way < 0) way += w.road.long;
      const s = w.speed < 0 ? -1 : 1;
      // everybody keeps to the right
      const q = along(w.road, way, w.side * s);
      const x = q.x + w.x, z = q.z + w.z;
      if (Math.abs(x - cam.x) > wide || Math.abs(z - cam.z) > wide) continue;
      const m = meshes[w.look]!;
      const a = m.instanceMatrix.array as Float32Array;
      const i = m.count++ * 16;
      a[i] = a[i + 10] = q.dx * s;
      a[i + 2] = q.dz * s;
      a[i + 8] = -q.dz * s;
      a[i + 5] = a[i + 15] = 1;
      a[i + 12] = x;
      a[i + 13] = q.y + (kind === 'people' ? 0.03 + Math.abs(Math.sin(t * 7 + w.o)) * 0.05 : 0.06);
      a[i + 14] = z;
    }
    for (const m of meshes) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = m.visible;
    }
  }
}
