import { Matrix4, Quaternion, Vector3 } from 'three';

import { COURSES, type CourseId } from '../engine/rules.ts';

/*
 * The road of every course in space. The simulation only knows metres along, across and above the road; this file says where that is.
 * A course is written as sections one after another: how long, how far it turns (degrees, right is positive), how steep it is at its end (degrees),
 * and now and then a loop or a barrel roll. The road leans into its bends by itself.
 */
export interface Section {
  len: number;
  turn?: number;
  /** Steepness at the end of the section; it stays until another section changes it. */
  climb?: number;
  /** A full loop: the road goes over itself and comes down beside its own beginning. */
  loop?: -1 | 1;
  /** The road turns once around its own axis. */
  roll?: -1 | 1;
}

const S = (len: number, turn = 0, climb?: number): Section => ({ len, turn, climb });

/** The height every course starts at; the ground of a world follows the road (`ground`). */
const START = 26;
export const SECTIONS: Readonly<Record<CourseId, readonly Section[]>> = {
  reef: [
    S(140, 0, -3), S(170, 48, 0), S(170, -72, 3), S(160, 22, 4), S(180, 66, -2), S(170, -52, -4), S(150, -28, 1), S(190, 62, 4), S(190, -44, 0), S(200, 10, -1),
  ],
  canyon: [
    S(130, 0, 2), S(170, -46, 5), S(190, 74, -3), S(180, -66, -5), S(190, 28, 0), { len: 200, loop: 1 }, S(180, -58, 3), S(190, 84, 4), S(180, -52, -5), S(180, 34, -2), S(170, 0, 0),
  ],
  bosphorus: [
    S(150, 0, 3), S(180, 40, 4), S(170, -66, -2), S(200, 72, -4), S(190, -40, 1), S(180, -30, 4), S(170, 44, 0), { len: 240, roll: 1 }, S(180, -70, -3), S(190, 60, 3), S(170, 30, 2), S(140, -42, -2),
  ],
  glacier: [
    S(120, 0, -4), S(180, 56, -5), S(160, -76, 0), S(160, 26, 3), { len: 240, roll: -1 }, S(190, -64, 5), S(200, 90, 2), S(190, -58, -4), S(220, 40, 0), { len: 200, loop: -1 }, S(180, 60, -3), S(160, -54, 2), S(120, 0, 0),
  ],
  volcano: [
    S(130, 0, 3), S(190, -60, 5), S(190, 82, -4), S(190, -56, -3), { len: 220, loop: 1 }, S(200, 70, 4), S(200, -92, 3), S(190, 58, -5), S(210, 34, 0), { len: 240, roll: 1 }, S(190, -80, 4), S(170, 66, -3), S(160, -22, 0),
  ],
};

export interface Frame { p: Vector3; f: Vector3; r: Vector3; u: Vector3 }
export const frame = (): Frame => ({ p: new Vector3(), f: new Vector3(), r: new Vector3(), u: new Vector3() });

/** Metres between two stored places, and road drawn before the start and after the finish. */
const STEP = 2;
export const BEFORE = 80;
export const AFTER = 240;
const RAD = Math.PI / 180;
const FIELDS = 12;

export interface Road {
  length: number;
  /** Place and directions at `s` metres. */
  at(s: number, out: Frame): Frame;
  /** Height of the course at `s` without its loops, softened: what the ground of a world follows. */
  ground(s: number): number;
  /** Nearest place of the course to a point seen from above: metres along it and the distance; looks `reach` metres around `near`. */
  nearest(x: number, z: number, near: number, reach: number): { s: number; d: number };
}

export function buildRoad(course: CourseId): Road {
  const rules = COURSES[course];
  const count = Math.round((rules.length + BEFORE + AFTER) / STEP) + 1;
  const data = new Float32Array(count * FIELDS);
  const base = new Float32Array(count);
  const p = new Vector3(0, START, BEFORE);
  const f = new Vector3();
  const r = new Vector3();
  const u = new Vector3();
  let yaw = 0;
  let pitch = 0;
  let level = START;
  const lean = new Float32Array(count);
  let i = 0;
  const put = (roll: number, bend: number, flat: boolean, side: number): void => {
    const cp = Math.cos(pitch);
    f.set(Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    r.set(Math.cos(yaw), 0, Math.sin(yaw));
    if (side) f.addScaledVector(r, side).normalize();
    u.copy(r).cross(f).normalize();
    r.copy(f).cross(u);
    const o = i * FIELDS;
    data.set([p.x, p.y, p.z, f.x, f.y, f.z, r.x, r.y, r.z, u.x, u.y, u.z], o);
    lean[i] = roll * 1000 + bend;
    if (!flat) level = p.y;
    base[i] = level;
    p.addScaledVector(f, STEP);
    i += 1;
  };
  for (let k = 0; k < BEFORE / STEP; k += 1) put(0, 0, false, 0);
  let steep = 0;
  for (const x of SECTIONS[course]) {
    const n = Math.round(x.len / STEP);
    const from = pitch;
    if (x.climb !== undefined) steep = x.climb * RAD;
    for (let k = 0; k < n; k += 1) {
      const t = (k + 0.5) / n;
      // The bend swells and fades, so the board never meets a corner.
      const swell = 1 - Math.cos(2 * Math.PI * t);
      if (x.loop) {
        // Flat in and out, a drop-shaped loop between, moved to the side by a road and a half.
        const q = Math.min(1, Math.max(0, (t - 0.1) / 0.8));
        pitch = from + 2 * Math.PI * q;
        if (q === 0) pitch = from * (1 - t * 10);
        if (q >= 1) pitch = 2 * Math.PI;
        put(0, 0, true, (q > 0 && q < 1 ? 0.2 : 0) * x.loop * Math.sin(Math.PI * q));
        if (k === n - 1) { pitch = 0; steep = 0; }
        continue;
      }
      yaw += ((x.turn ?? 0) * RAD * swell) / n;
      pitch = from + (steep - from) * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const spin = x.roll ? x.roll * 2 * Math.PI * (t < 0.08 ? 0 : t > 0.92 ? 1 : smooth((t - 0.08) / 0.84)) : 0;
      put(spin, (((x.turn ?? 0) * RAD * swell) / x.len) * 62, false, 0);
    }
  }
  while (i < count) { pitch *= 0.96; put(0, 0, false, 0); }

  // Roll the road into its bends, a little before they come.
  for (let k = 0; k < count; k += 1) {
    let bend = 0;
    let n = 0;
    for (let j = -4; j <= 8; j += 1) {
      const v = lean[Math.min(count - 1, Math.max(0, k + j))]!;
      const spin = Math.round(v / 1000);
      bend += Math.abs(v) < 500 ? v : v - spin * 1000;
      n += 1;
    }
    const v = lean[k]!;
    let roll = Math.max(-0.68, Math.min(0.68, (bend / n) * 0.85));
    if (Math.abs(v) > 1.5) roll = v / 1000;
    const o = k * FIELDS;
    f.fromArray(data, o + 3);
    r.fromArray(data, o + 6).applyAxisAngle(f, roll);
    u.fromArray(data, o + 9).applyAxisAngle(f, roll);
    r.toArray(data, o + 6);
    u.toArray(data, o + 9);
  }
  // The ground does not know small hills of the road.
  const soft = new Float32Array(count);
  const W = 30;
  for (let k = 0; k < count; k += 1) {
    let sum = 0;
    for (let j = -W; j <= W; j += 1) sum += base[Math.min(count - 1, Math.max(0, k + j))]!;
    soft[k] = sum / (2 * W + 1);
  }
  const place = (s: number): [number, number] => {
    const at = Math.min(count - 1.001, Math.max(0, (s + BEFORE) / STEP));
    const k = Math.floor(at);
    return [k, at - k];
  };
  const read = (out: Vector3, o: number, t: number, a = 1 - t): void => {
    out.set(data[o]! * a + data[o + FIELDS]! * t, data[o + 1]! * a + data[o + FIELDS + 1]! * t, data[o + 2]! * a + data[o + FIELDS + 2]! * t);
  };
  return {
    length: rules.length,
    at(s, out) {
      const [k, t] = place(s);
      const o = k * FIELDS;
      read(out.p, o, t);
      read(out.f, o + 3, t);
      read(out.r, o + 6, t);
      read(out.u, o + 9, t);
      out.f.normalize();
      out.r.normalize();
      out.u.normalize();
      return out;
    },
    ground(s) {
      const [k, t] = place(s);
      return soft[k]! * (1 - t) + soft[Math.min(count - 1, k + 1)]! * t;
    },
    nearest(x, z, near, reach) {
      const lo = Math.max(0, Math.floor((near - reach + BEFORE) / STEP));
      const hi = Math.min(count - 1, Math.ceil((near + reach + BEFORE) / STEP));
      let best = Infinity;
      let at = lo;
      for (let k = lo; k <= hi; k += 2) {
        const dx = data[k * FIELDS]! - x;
        const dz = data[k * FIELDS + 2]! - z;
        const d = dx * dx + dz * dz;
        if (d < best) { best = d; at = k; }
      }
      return { s: at * STEP - BEFORE, d: Math.sqrt(best) };
    },
  };
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const basis = new Matrix4();
const back = new Vector3();
/** Orientation of something that looks along `f` with its head towards `u` (the board looks down its own -Z). */
export function facing(fr: Frame, out: Quaternion): Quaternion {
  return out.setFromRotationMatrix(basis.makeBasis(fr.r, fr.u, back.copy(fr.f).negate()));
}
