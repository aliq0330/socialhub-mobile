/**
 * NIGHTFALL shared math. Pure TypeScript (no three.js), loaded by the phone, the web build, the authoritative server and `node --test`.
 *
 * World axes: +Y up, metres. Yaw turns around +Y, 0 looks down -Z ("north"), positive yaw turns left (three.js camera convention).
 * Pitch: positive looks up. A player's position is the middle of the feet.
 */
export interface V3 {
  x: number;
  y: number;
  z: number;
}

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function dist(a: V3, b: V3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

/** Unit view direction for a yaw/pitch pair. */
export function viewDir(yaw: number, pitch: number): V3 {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

/** Shortest signed difference between two angles (radians), in -PI..PI. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function wrapAngle(a: number): number {
  return angleDiff(a, 0);
}

export function lerpAngle(a: number, b: number, t: number): number {
  return a + angleDiff(b, a) * t;
}

/**
 * Small deterministic random generator (mulberry32). The server draws spread, spawn picks and the bomb carrier from it; tests can seed it.
 */
export interface Rng {
  next(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0 || 0x9e3779b9;
  return {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Rounds for the wire: positions to cm, angles to 1/1000 rad. Keeps snapshots small and stable. */
export const q2 = (v: number): number => Math.round(v * 100) / 100;
export const q3 = (v: number): number => Math.round(v * 1000) / 1000;
