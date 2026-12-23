import * as T from 'three';

import { dice } from '../engine/layout.ts';

/** Colour of a piece: one colour, or from the bottom to the top of the piece. */
export type Paint = number | readonly [number, number];
export interface PieceOptions {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: number | readonly [number, number, number];
  /** 0 = only lit from outside, 1 = shines in its own colour, above = brighter. */
  glow?: number;
  /** Bumps: metres (before `size`), and how many of them. */
  rough?: number;
  bumps?: number;
  /** Bends the finished piece. */
  bend?: (p: T.Vector3) => void;
}

const q = new T.Quaternion();
const e = new T.Euler();
const v = new T.Vector3();
const s = new T.Vector3();

/** Smooth noise in space, -1..1, for shapes that are made once. */
export function lumps(x: number, y: number, z: number): number {
  return Math.sin(x * 1.7 + Math.sin(y * 2.3 + 1.1) * 1.3) * 0.5 + Math.sin(y * 2.9 + Math.sin(z * 1.9 + 2.7) * 1.2) * 0.3 + Math.sin(z * 3.7 + Math.sin(x * 3.1) * 1.4) * 0.2;
}

/** Puts simple bodies together to one drawing with colours in its corners. */
export class Shape {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly tint: number[] = [];
  private readonly orbit: number[] = [];

  add(g: T.BufferGeometry, paint: Paint, o: PieceOptions = {}, orbit?: readonly [number, number, number, number]): this {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    const p = geo.getAttribute('position') as T.BufferAttribute;
    if (o.rough) {
      const k = o.bumps ?? 1.6;
      const had = geo.getAttribute('normal') as T.BufferAttribute;
      for (let i = 0; i < p.count; i += 1) {
        const n = lumps(p.getX(i) * k + 3, p.getY(i) * k, p.getZ(i) * k) * o.rough;
        v.set(had.getX(i), had.getY(i), had.getZ(i));
        const w = v.set(p.getX(i), p.getY(i), p.getZ(i)).length() || 1;
        p.setXYZ(i, p.getX(i) * (1 + n / w), p.getY(i) * (1 + (n * 0.6) / w), p.getZ(i) * (1 + n / w));
      }
    }
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const low = new T.Color(Array.isArray(paint) ? paint[0] : (paint as number));
    const high = new T.Color(Array.isArray(paint) ? paint[1] : (paint as number));
    const mix = new T.Color();
    const heights: number[] = [];
    for (let i = 0; i < p.count; i += 1) heights.push((p.getY(i) - box.min.y) / Math.max(1e-6, box.max.y - box.min.y));
    s.set(1, 1, 1);
    if (typeof o.size === 'number') s.setScalar(o.size);
    else if (o.size) s.set(...o.size);
    geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...(o.at ?? [0, 0, 0])), q.setFromEuler(e.set(...(o.turn ?? [0, 0, 0]))), s));
    if (o.bend) for (let i = 0; i < p.count; i += 1) { o.bend(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
    if (o.rough || o.bend) {
      // Corners that lie together get one normal, so a bumpy ball stays smooth.
      const sums = new Map<string, T.Vector3>();
      const keys: string[] = [];
      const a = new T.Vector3();
      const b = new T.Vector3();
      const c = new T.Vector3();
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i);
        b.fromBufferAttribute(p, i + 1);
        c.fromBufferAttribute(p, i + 2);
        const n = b.clone().sub(a).cross(c.clone().sub(a));
        for (const x of [a, b, c]) {
          const key = `${Math.round(x.x * 500)},${Math.round(x.y * 500)},${Math.round(x.z * 500)}`;
          keys.push(key);
          const sum = sums.get(key);
          if (sum) sum.add(n);
          else sums.set(key, n.clone());
        }
      }
      const n = geo.getAttribute('normal') as T.BufferAttribute;
      keys.forEach((key, i) => { v.copy(sums.get(key)!).normalize(); n.setXYZ(i, v.x, v.y, v.z); });
    }
    const n = geo.getAttribute('normal') as T.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      mix.copy(low).lerp(high, heights[i]!);
      this.tint.push(mix.r, mix.g, mix.b, o.glow ?? 0);
      if (orbit) this.orbit.push(...orbit);
    }
    return this;
  }

  build(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('tint', new T.Float32BufferAttribute(this.tint, 4));
    if (this.orbit.length) g.setAttribute('orbit', new T.Float32BufferAttribute(this.orbit, 4));
    return g;
  }
}

/* Short names for the bodies everything is made of. */
export const ball = (detail = 1): T.BufferGeometry => new T.IcosahedronGeometry(1, detail);
export const globe = (w = 12, h = 8): T.BufferGeometry => new T.SphereGeometry(1, w, h);
export const dome = (w = 14, h = 6): T.BufferGeometry => new T.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI / 2);
export const rod = (top = 1, bottom = 1, sides = 8, rings = 1, open = false): T.BufferGeometry => new T.CylinderGeometry(top, bottom, 1, sides, rings, open);
export const spike = (sides = 6, rings = 1): T.BufferGeometry => new T.ConeGeometry(1, 1, sides, rings);
export const box = (): T.BufferGeometry => new T.BoxGeometry(1, 1, 1);
export const ring = (tube = 0.1, sides = 6, arc = 24, angle = Math.PI * 2): T.BufferGeometry => new T.TorusGeometry(1, tube, sides, arc, angle);
/** A tube along points. */
export const tube = (points: readonly (readonly [number, number, number])[], radius: number, steps = 24, sides = 7): T.BufferGeometry =>
  new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), steps, radius, sides);
/** Turned like on a lathe: radius and height pairs. */
export const turned = (rows: readonly (readonly [number, number])[], sides = 14): T.BufferGeometry => new T.LatheGeometry(rows.map(([x, y]) => new T.Vector2(x, y)), sides);

export { dice };
