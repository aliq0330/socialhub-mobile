import * as T from 'three';

import { dice } from '../engine/layout.ts';
import { Glows, makeShafts, solid, type Env, type Feature } from './material.ts';
import { BEFORE, AFTER, frame, type Frame, type Road } from './path.ts';

/*
 * How a world is put together: the ground around the road (one height for every place), things scattered along it, and big pieces set by hand.
 * Everything is cut into stretches of the course, so only what is near is drawn.
 */
export interface Item { s: number; matrix: T.Matrix4; tint?: number }
export interface Spot { s: number; side: -1 | 1; d: number; p: T.Vector3; frame: Frame }

/** Metres of course in one stretch, and how far ahead and behind stretches are drawn. */
const STRETCH = 240;
const AHEAD = 860;
const BEHIND = 170;

const key = (x: number, z: number): number => {
  const h = Math.imul(x * 374761393 + z * 668265263, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
/** Smooth noise on the ground, 0..1; `k` = size of its hills in metres. */
export function hills(x: number, z: number, k: number): number {
  const fx = x / k;
  const fz = z / k;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const u = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
  const v = (fz - iz) ** 2 * (3 - 2 * (fz - iz));
  return (key(ix, iz) * (1 - u) + key(ix + 1, iz) * u) * (1 - v) + (key(ix, iz + 1) * (1 - u) + key(ix + 1, iz + 1) * u) * v;
}
export const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The ground at one place: height, colour and what the fourth number of `tint` means there (water, lava). */
export interface Ground { y: number; color: number; mark?: number }
export type GroundRule = (g: number, d: number, x: number, z: number, s: number) => Ground;

export class Land {
  readonly group = new T.Group();
  readonly glows = new Glows();
  /** Left out when the phone has to work less. */
  readonly extras: T.Object3D[] = [];
  readonly roll: () => number;
  private readonly parts: { from: number; to: number; mesh: T.Object3D }[] = [];

  constructor(readonly env: Env, readonly road: Road, private readonly rule: GroundRule | null, seed: number) {
    this.roll = dice(seed);
  }
  between(a: number, b: number): number {
    return a + this.roll() * (b - a);
  }

  height(x: number, z: number, near: number): number {
    if (!this.rule) return 0;
    const n = this.road.nearest(x, z, near, 260);
    return this.rule(this.road.ground(n.s), n.d, x, z, n.s).y;
  }

  /** The ground: square tiles wherever the road is near. */
  terrain(features: readonly Feature[], reach = 230, cell = 9): void {
    const { road, rule } = this;
    if (!rule) return;
    const N = 11;
    const size = N * cell;
    const tiles = new Map<string, number>();
    const fr = frame();
    for (let s = -BEFORE; s < road.length + AFTER; s += size * 0.4) {
      road.at(s, fr);
      const n = Math.ceil(reach / size);
      for (let i = -n; i <= n; i += 1) for (let j = -n; j <= n; j += 1) {
        const tx = Math.floor(fr.p.x / size) + i;
        const tz = Math.floor(fr.p.z / size) + j;
        const id = `${tx},${tz}`;
        if (tiles.has(id)) continue;
        const near = road.nearest((tx + 0.5) * size, (tz + 0.5) * size, s, 400);
        if (near.d < reach + size * 0.5) tiles.set(id, near.s);
      }
    }
    const material = solid(this.env, features);
    const color = new T.Color();
    const index: number[] = [];
    const W = N + 1;
    for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) {
      const a = (j + 1) * (W + 2) + i + 1;
      void a;
      const o = j * W + i;
      index.push(o, o + W, o + 1, o + 1, o + W, o + W + 1);
    }
    const shared = new T.BufferAttribute(new Uint16Array(index), 1);
    // Neighbours share their corners' heights, so tiles meet without a seam; normals come from the height next to a corner.
    const known = new Map<number, Ground>();
    const groundAt = (ix: number, iz: number, near: number): Ground => {
      const id = (ix + 4000) * 10000 + (iz + 6000);
      let g = known.get(id);
      if (!g) {
        const x = ix * cell;
        const z = iz * cell;
        const n = road.nearest(x, z, near, 200);
        g = rule(road.ground(n.s), n.d, x, z, n.s);
        known.set(id, g);
      }
      return g;
    };
    for (const [id, s] of tiles) {
      const [tx, tz] = id.split(',').map(Number) as [number, number];
      const pos: number[] = [];
      const nor: number[] = [];
      const tint: number[] = [];
      const n = new T.Vector3();
      for (let j = 0; j <= N; j += 1) for (let i = 0; i <= N; i += 1) {
        const ix = tx * N + i;
        const iz = tz * N + j;
        const g = groundAt(ix, iz, s);
        pos.push(ix * cell, g.y, iz * cell);
        n.set(groundAt(ix - 1, iz, s).y - groundAt(ix + 1, iz, s).y, 2 * cell, groundAt(ix, iz - 1, s).y - groundAt(ix, iz + 1, s).y).normalize();
        nor.push(n.x, n.y, n.z);
        color.set(g.color);
        tint.push(color.r, color.g, color.b, g.mark ?? 0);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('tint', new T.Float32BufferAttribute(tint, 4));
      geo.setIndex(shared);
      const mesh = new T.Mesh(geo, material);
      this.show(mesh, s - size, s + size);
    }
  }

  /** Draws an object only while the rider is near `from`..`to`. */
  show(mesh: T.Object3D, from: number, to: number): void {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    this.parts.push({ from, to, mesh });
  }

  /** Many copies of one shape. */
  spread(geo: T.BufferGeometry, material: T.Material, items: readonly Item[], extra = false): void {
    const groups = new Map<number, Item[]>();
    for (const x of items) {
      const k = Math.floor(x.s / STRETCH);
      const list = groups.get(k);
      if (list) list.push(x);
      else groups.set(k, [x]);
    }
    for (const [k, list] of groups) {
      const mesh = new T.InstancedMesh(geo, material, list.length);
      const color = new T.Color();
      list.forEach((x, i) => {
        mesh.setMatrixAt(i, x.matrix);
        mesh.setColorAt(i, color.set(x.tint ?? 0xffffff));
      });
      mesh.computeBoundingSphere();
      if (extra) this.extras.push(mesh);
      this.show(mesh, k * STRETCH, (k + 1) * STRETCH);
    }
  }

  /** Places beside the road, `dMin`..`dMax` metres from its middle, on the ground; never where the road comes back near. */
  spots(count: number, dMin: number, dMax: number, from = -60, to = this.road.length + 160): Spot[] {
    const out: Spot[] = [];
    for (let i = 0; i < count; i += 1) {
      const s = from + ((i + this.roll()) / count) * (to - from);
      const side = this.roll() < 0.5 ? -1 : 1;
      const d = dMin + this.roll() ** 1.4 * (dMax - dMin);
      const f = this.road.at(s, frame());
      const flat = Math.hypot(f.r.x, f.r.z) || 1;
      const x = f.p.x + (f.r.x / flat) * side * d;
      const z = f.p.z + (f.r.z / flat) * side * d;
      if (this.road.nearest(x, z, s, 320).d < dMin * 0.86) continue;
      out.push({ s, side, d, p: new T.Vector3(x, this.height(x, z, s), z), frame: f });
    }
    return out;
  }

  /** A copy at a spot, turned at random and as big as asked. */
  item(spot: Spot, size: number | readonly [number, number, number], o: { turn?: number; lean?: number; sink?: number; tint?: number; y?: number } = {}): Item {
    const k = typeof size === 'number' ? new T.Vector3(size, size, size) : new T.Vector3(...size);
    const m = new T.Matrix4().compose(
      new T.Vector3(spot.p.x, (o.y ?? spot.p.y) - (o.sink ?? 0), spot.p.z),
      new T.Quaternion().setFromEuler(new T.Euler((o.lean ?? 0) * (this.roll() - 0.5), o.turn ?? this.roll() * 6.283, (o.lean ?? 0) * (this.roll() - 0.5))),
      k,
    );
    return { s: spot.s, matrix: m, tint: o.tint };
  }

  /** Something that stands on or spans the road at `s`, upright like the road; x, y, z are to its right, up and forward. */
  on(s: number, size: number | readonly [number, number, number] = 1, x = 0, y = 0, turn = 0, level = false): Item {
    const f = this.road.at(s, frame());
    if (level) {
      f.u.set(0, 1, 0);
      f.r.set(f.r.x, 0, f.r.z).normalize();
      f.f.copy(f.u).cross(f.r);
    }
    const m = new T.Matrix4().makeBasis(f.r, f.u, f.f.clone().negate());
    m.setPosition(f.p.clone().addScaledVector(f.r, x).addScaledVector(f.u, y));
    m.multiply(new T.Matrix4().makeRotationY(turn));
    const k = typeof size === 'number' ? new T.Vector3(size, size, size) : new T.Vector3(...size);
    return { s, matrix: m.scale(k) };
  }

  shafts(count: number, dMin: number, dMax: number, high: number, width: number, hex: number, gain: number, slant = 0.3): void {
    const beams = this.spots(count, dMin, dMax).map((x) => {
      const at = x.p.clone();
      at.y = x.frame.p.y - 30;
      return { at, top: at.clone().add(new T.Vector3(high * slant * (this.roll() - 0.2), high, -high * slant)), width: width * this.between(0.6, 1.4) };
    });
    const mesh = makeShafts(this.env, beams, hex, gain);
    this.extras.push(mesh);
    this.group.add(mesh);
  }

  finish(): void {
    this.group.add(this.glows.mesh(this.env));
  }

  update(s: number): void {
    for (const x of this.parts) x.mesh.visible = x.to > s - BEHIND && x.from < s + AHEAD;
  }
}
