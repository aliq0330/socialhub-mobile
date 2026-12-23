import * as THREE from 'three';

import { dice } from '../engine/terrain.ts';
import type { Flora, Plant } from './flora.ts';

type Level = 0 | 1 | 2;
/** Trees of one kind that stand close together: they are drawn, and drawn finely, together. */
interface Cell {
  kind: Flora;
  snow: boolean;
  x: number;
  y: number;
  z: number;
  r: number;
  matrix: Float32Array;
  color: Float32Array;
  n: number;
  /** How it is drawn now; -1 = not in the picture. */
  level: number;
}
interface Bucket {
  mesh: THREE.InstancedMesh;
  cells: Cell[];
  dirty: boolean;
}
const SIZE = 78;

/**
 * All the trees of all the islands. Every kind at every fineness is one drawing call: the trees of the cells in the picture are copied together, and only when another cell
 * comes into the picture or changes its fineness. Before, every cell was a call of its own.
 */
export class Woods {
  private readonly cells: Cell[] = [];
  private readonly buckets = new Map<string, Bucket>();
  private readonly ball = new THREE.Sphere();

  constructor(
    private readonly shape: (kind: Flora, level: Level) => THREE.BufferGeometry,
    private readonly material: (snow: boolean) => THREE.Material,
    private readonly to: THREE.Object3D,
  ) {}

  /** Plants the trees of an island standing at `x`, `z`; in small steps. */
  *plant(all: readonly Plant[], x: number, z: number, snow: boolean): Generator<void> {
    const cells = new Map<string, Plant[]>();
    for (const p of all) {
      const key = `${p.kind}:${Math.floor(p.x / SIZE)}:${Math.floor(p.z / SIZE)}`;
      const l = cells.get(key);
      if (l) l.push(p);
      else cells.set(key, [p]);
    }
    const c = new THREE.Color();
    const r = dice(9);
    let i = 0;
    for (const l of cells.values()) {
      const matrix = new Float32Array(l.length * 16), color = new Float32Array(l.length * 3);
      let [x0, x1, y0, y1, z0, z1] = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      l.forEach((p, q) => {
        const [co, si] = [Math.cos(p.turn) * p.s, Math.sin(p.turn) * p.s];
        const [px, pz] = [p.x + x, p.z + z];
        matrix.set([co, 0, -si, 0, 0, p.s * (0.88 + r() * 0.3), 0, 0, si, 0, co, 0, px, p.y, pz, 1], q * 16);
        c.set(p.tint).multiplyScalar(0.86 + r() * 0.3).toArray(color, q * 3);
        [x0, x1, y0, y1, z0, z1] = [Math.min(x0, px), Math.max(x1, px), Math.min(y0, p.y), Math.max(y1, p.y), Math.min(z0, pz), Math.max(z1, pz)];
      });
      this.cells.push({ kind: l[0]!.kind, snow, x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 5, matrix, color, n: l.length, level: -1 });
      if (++i % 6 === 0) yield;
    }
    this.sized = false;
  }
  private sized = true;
  private bucket(cell: Cell, level: Level): Bucket {
    const key = `${cell.kind}${level}${cell.snow ? 's' : ''}`;
    let b = this.buckets.get(key);
    if (!b) {
      const room = this.cells.reduce((s, c) => s + (c.kind === cell.kind && c.snow === cell.snow ? c.n : 0), 0);
      const mesh = new THREE.InstancedMesh(this.shape(cell.kind, level), this.material(cell.snow), room);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 1;
      mesh.count = 0;
      this.to.add(mesh);
      this.buckets.set(key, (b = { mesh, cells: [], dirty: false }));
    }
    return b;
  }
  /** Which trees are in the picture, and how fine they are from here. `k`: how far fine ones are seen. */
  choose(eye: ArrayLike<number>, view: THREE.Frustum, k: number): boolean {
    if (!this.sized) {
      // another island: larger meshes
      this.clear();
      for (const c of this.cells) c.level = -1;
      this.sized = true;
    }
    let changed = false;
    for (const c of this.cells) {
      this.ball.center.set(c.x, c.y, c.z);
      // a little more than one sees: their shadows fall into the picture
      this.ball.radius = c.r + 8;
      let level = -1;
      if (view.intersectsSphere(this.ball)) {
        const d = Math.hypot(eye[0]! - c.x, eye[1]! - c.y, eye[2]! - c.z) - c.r * 0.6;
        // a cell that is fine already stays so a little longer: nothing flickers at the line
        const stay = (l: number) => (c.level >= 0 && c.level <= l ? 1.08 : 1);
        level = d < 62 * k * stay(0) ? 0 : d < 250 * k * stay(1) ? 1 : 2;
        if (level === 2 && c.kind === 'bush') level = -1;
      }
      if (level === c.level) continue;
      changed = true;
      if (c.level >= 0) {
        const b = this.bucket(c, c.level as Level);
        b.cells.splice(b.cells.indexOf(c), 1);
        b.dirty = true;
      }
      if (level >= 0) {
        const b = this.bucket(c, level as Level);
        b.cells.push(c);
        b.dirty = true;
      }
      c.level = level;
    }
    if (changed) for (const b of this.buckets.values()) if (b.dirty) this.fill(b);
    return changed;
  }
  private fill(b: Bucket): void {
    b.dirty = false;
    let n = 0;
    const { instanceMatrix: m, instanceColor: c } = b.mesh;
    for (const cell of b.cells) {
      (m.array as Float32Array).set(cell.matrix, n * 16);
      (c!.array as Float32Array).set(cell.color, n * 3);
      n += cell.n;
    }
    b.mesh.count = n;
    b.mesh.visible = n > 0;
    for (const [a, size] of [[m, 16], [c!, 3]] as const) {
      a.clearUpdateRanges();
      // from the start of the buffer, so that a phone that sends all of it does the same
      if (n) a.addUpdateRange(0, n * size);
      a.needsUpdate = n > 0;
    }
  }
  private clear(): void {
    for (const { mesh } of this.buckets.values()) {
      this.to.remove(mesh);
      mesh.dispose();
    }
    this.buckets.clear();
  }
  dispose(): void {
    this.clear();
    this.cells.length = 0;
  }
}
