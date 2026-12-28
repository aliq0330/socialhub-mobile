import type { Vec2 } from './types.ts';

/**
 * A walk that is announced once instead of sent step by step (docs/REALTIME-SYNC.md): "I go this way now". Every phone draws the same walk by itself at
 * the same speed, and hears again only when it ends or changes. Pure.
 */
export const MAX_ROUTE_POINTS = 40;

const q2 = (n: number): number => Math.round(n * 100) / 100;

export const packRoute = (path: readonly Vec2[]): number[] => path.flatMap((p) => [q2(p.x), q2(p.z)]);

/** The waypoints of a packet; null when it carries none. */
export function readRoute(raw: readonly number[] | undefined): Vec2[] | null {
  if (!raw || raw.length < 2) return null;
  const out: Vec2[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) out.push({ x: raw[i]!, z: raw[i + 1]! });
  return out;
}

export const isRoute = (raw: unknown): raw is number[] =>
  Array.isArray(raw) && raw.length >= 2 && raw.length <= MAX_ROUTE_POINTS * 2 && raw.length % 2 === 0 && raw.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000);

export const routeLength = (points: readonly Vec2[]): number => points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - points[i - 1]!.x, p.z - points[i - 1]!.z)), 0);

/** Where somebody is who has walked `distance` metres along the points (the first one is where they began), and which way they look. */
export function alongRoute(points: readonly Vec2[], distance: number): { x: number; z: number; rot: number; done: boolean } {
  let left = Math.max(0, distance);
  let rot = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 1e-6) continue;
    rot = Math.atan2(b.x - a.x, b.z - a.z);
    if (left < d) return { x: a.x + ((b.x - a.x) * left) / d, z: a.z + ((b.z - a.z) * left) / d, rot, done: false };
    left -= d;
  }
  const end = points[points.length - 1] ?? { x: 0, z: 0 };
  return { x: end.x, z: end.z, rot, done: true };
}

/** How far a spot is from the way. */
export function offRoute(points: readonly Vec2[], at: Vec2): number {
  let best = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const b = points[i]!;
    const a = points[i - 1] ?? b;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const len = dx * dx + dz * dz;
    const t = len > 0 ? Math.min(1, Math.max(0, ((at.x - a.x) * dx + (at.z - a.z) * dz) / len)) : 0;
    best = Math.min(best, Math.hypot(at.x - a.x - dx * t, at.z - a.z - dz * t));
  }
  return best;
}
