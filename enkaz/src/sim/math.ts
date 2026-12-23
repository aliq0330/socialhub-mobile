/** Small vector maths of the simulation. Pure, no allocation where it is called every step. */
export type V3 = { x: number; y: number; z: number };
export type Q4 = { x: number; y: number; z: number; w: number };

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const clone = (a: V3): V3 => ({ x: a.x, y: a.y, z: a.z });
export const set = (o: V3, x: number, y: number, z: number): V3 => { o.x = x; o.y = y; o.z = z; return o; };
export const add = (a: V3, b: V3): V3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: V3, b: V3): V3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a: V3, k: number): V3 => v3(a.x * k, a.y * k, a.z * k);
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a: V3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const dist = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return v3(a.x / l, a.y / l, a.z / l); };
export const lerp3 = (a: V3, b: V3, t: number): V3 => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Moves towards a goal at a rate that does not depend on the step length. */
export const damp = (a: number, b: number, rate: number, dt: number): number => b + (a - b) * Math.exp(-rate * dt);
export const damp3 = (o: V3, b: V3, rate: number, dt: number): void => {
  const k = Math.exp(-rate * dt); o.x = b.x + (o.x - b.x) * k; o.y = b.y + (o.y - b.y) * k; o.z = b.z + (o.z - b.z) * k;
};
export const wrap = (a: number): number => { let r = a % (Math.PI * 2); if (r > Math.PI) r -= Math.PI * 2; if (r < -Math.PI) r += Math.PI * 2; return r; };
export const ahead = (yaw: number): V3 => v3(Math.sin(yaw), 0, Math.cos(yaw));

export const q4 = (x = 0, y = 0, z = 0, w = 1): Q4 => ({ x, y, z, w });
export const qmul = (a: Q4, b: Q4): Q4 => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
export const qaxis = (ax: V3, angle: number): Q4 => { const s = Math.sin(angle / 2); return q4(ax.x * s, ax.y * s, ax.z * s, Math.cos(angle / 2)); };
export const qrot = (q: Q4, p: V3): V3 => {
  const tx = 2 * (q.y * p.z - q.z * p.y), ty = 2 * (q.z * p.x - q.x * p.z), tz = 2 * (q.x * p.y - q.y * p.x);
  return v3(p.x + q.w * tx + q.y * tz - q.z * ty, p.y + q.w * ty + q.z * tx - q.x * tz, p.z + q.w * tz + q.x * ty - q.y * tx);
};
export const qinv = (q: Q4): Q4 => q4(-q.x, -q.y, -q.z, q.w);
export const qnorm = (q: Q4): Q4 => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return q4(q.x / l, q.y / l, q.z / l, q.w / l); };
/** The shortest turn that takes direction a to direction b (both of length 1). */
export const qbetween = (a: V3, b: V3): Q4 => {
  const d = dot(a, b);
  if (d < -0.9999) return Math.abs(a.x) < 0.8 ? qaxis(norm(cross(a, v3(1, 0, 0))), Math.PI) : qaxis(norm(cross(a, v3(0, 1, 0))), Math.PI);
  const c = cross(a, b); return qnorm(q4(c.x, c.y, c.z, 1 + d));
};
export const qeuler = (x: number, y: number, z: number): Q4 => qmul(qaxis(v3(0, 1, 0), y), qmul(qaxis(v3(1, 0, 0), x), qaxis(v3(0, 0, 1), z)));

/** Repeatable random numbers (mulberry32). */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)); }
  pick<T>(l: readonly T[]): T { return l[Math.floor(this.next() * l.length)] as T; }
}
/** Distance from a point to a line segment, and how far along it the nearest point lies (0..1). */
export const segment = (p: V3, a: V3, b: V3): { d: number; t: number } => {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z; const l = abx * abx + aby * aby + abz * abz || 1;
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l, 0, 1);
  return { d: Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t, p.z - a.z - abz * t), t };
};
