/**
 * Tile movement on the 3D table (docs/OKEY-3D.md, phase 3D-3). Pure and deterministic: no three.js, time is passed in.
 * Each drawn tile has a key and a target pose; when the target changes the tile flies there from where it is now (an arc for
 * flights, straight for small moves), and a tile that appears comes from a spawn pose (the rack that threw it, the pile, above
 * its slot). The scene asks for the pose to draw at a time and whether anything is still moving.
 */

/** One size for all sides, or one for each (a tile that fills a cell of the 101 cloth is wider than a tile in the rack). */
export type Scale = number | readonly [number, number, number];
export const sides = (s: Scale): readonly [number, number, number] => (typeof s === 'number' ? [s, s, s] : s);

/** Position, rotation (unit quaternion x, y, z, w) and scale. */
export interface Pose {
  p: readonly [number, number, number];
  q: readonly [number, number, number, number];
  s: Scale;
}

export interface Flight {
  from: Pose;
  to: Pose;
  /** Start time (ms); before it the tile waits at `from`. */
  start: number;
  dur: number;
  /** Extra height at the middle of the flight (metres). */
  arc: number;
}

/** A tile thrown, drawn or laid down. */
export const FLY_MS = 320;
/** A tile that moves to another slot of my rack, or a meld that shifts on the felt. */
export const SHIFT_MS = 200;
/** A tile lifted or put back (selection). */
export const LIFT_MS = 110;
/** Dealing: each next tile of a rack starts this much later. */
export const DEAL_STEP_MS = 28;
/** Arc of a flight across the table. */
export const FLY_ARC = 0.07;

/** Ease out (cubic): fast start, soft landing. Clamped to 0..1. */
export function easeOut(u: number): number {
  if (!(u > 0)) return 0;
  if (u >= 1) return 1;
  const k = 1 - u;
  return 1 - k * k * k;
}

/** Normalised linear blend of two rotations along the shorter way (good enough for the short turns of a tile). */
export function blendQuat(a: Pose['q'], b: Pose['q'], u: number): [number, number, number, number] {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sb = dot < 0 ? -1 : 1;
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) out[i] = (a[i] as number) * (1 - u) + (b[i] as number) * sb * u;
  const len = Math.hypot(out[0], out[1], out[2], out[3]) || 1;
  for (let i = 0; i < 4; i++) out[i] = (out[i] as number) / len;
  return out;
}

function blendScale(a: Scale, b: Scale, u: number): Scale {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * u;
  const p = sides(a);
  const q = sides(b);
  return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
}

/** Where a flying tile is at `now`. */
export function flightPose(f: Flight, now: number): Pose {
  const u = easeOut((now - f.start) / Math.max(1, f.dur));
  if (u <= 0) return f.from;
  if (u >= 1) return f.to;
  const lift = f.arc * Math.sin(Math.PI * Math.min(1, (now - f.start) / Math.max(1, f.dur)));
  return {
    p: [
      f.from.p[0] + (f.to.p[0] - f.from.p[0]) * u,
      f.from.p[1] + (f.to.p[1] - f.from.p[1]) * u + lift,
      f.from.p[2] + (f.to.p[2] - f.from.p[2]) * u,
    ],
    q: blendQuat(f.from.q, f.to.q, u),
    s: blendScale(f.from.s, f.to.s, u),
  };
}

/** True when two poses are the same within a tenth of a millimetre and a small turn. */
export function samePose(a: Pose, b: Pose): boolean {
  const d = Math.abs(a.p[0] - b.p[0]) + Math.abs(a.p[1] - b.p[1]) + Math.abs(a.p[2] - b.p[2]);
  const dot = Math.abs(a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3]);
  return d < 1e-4 && dot > 0.99999 && sides(a.s).every((v, i) => Math.abs(v - (sides(b.s)[i] as number)) < 1e-4);
}

/** How a tile gets to a new target. `snap` = no animation. */
export type Move =
  | { kind: 'snap' }
  | { kind: 'fly'; from?: Pose; dur: number; arc: number; delay?: number };

/**
 * The moving tiles of one picture: targets by key, the flights between them, and the last drawn poses.
 * `aim` is called for every tile of a picture (in any order), then `drop` removes the tiles no longer drawn.
 */
export interface Tweens {
  /** Set a tile's target. A new target starts a flight from where the tile is drawn now (or `move.from` for a tile that appears). */
  aim(key: string, target: Pose, now: number, move: Move): void;
  /** The pose to draw at `now` (the target when it is not moving). Remembers it as the tile's current pose. */
  at(key: string, now: number): Pose | undefined;
  /** Forget every tile not in `keep`. */
  drop(keep: ReadonlySet<string>): void;
  /** Some tile is still moving (or waiting to start) at `now`. */
  busy(now: number): boolean;
  /** The tile was already drawn (it has a target). */
  has(key: string): boolean;
  /** Stop every flight: tiles jump to their targets. */
  settle(): void;
}

export function createTweens(): Tweens {
  const targets = new Map<string, Pose>();
  const flights = new Map<string, Flight>();
  const shown = new Map<string, Pose>();
  return {
    aim(key, target, now, move) {
      const old = targets.get(key);
      if (old && samePose(old, target)) return;
      targets.set(key, target);
      if (move.kind === 'snap') { flights.delete(key); shown.set(key, target); return; }
      const from = old ? (shown.get(key) ?? old) : move.from;
      if (!from || samePose(from, target)) { flights.delete(key); shown.set(key, target); return; }
      flights.set(key, { from, to: target, start: now + (move.delay ?? 0), dur: move.dur, arc: move.arc });
      shown.set(key, from);
    },
    at(key, now) {
      const target = targets.get(key);
      if (!target) return undefined;
      const f = flights.get(key);
      if (!f) { shown.set(key, target); return target; }
      const pose = flightPose(f, now);
      if (now >= f.start + f.dur) flights.delete(key);
      shown.set(key, pose);
      return pose;
    },
    drop(keep) {
      for (const k of [...targets.keys()]) if (!keep.has(k)) { targets.delete(k); flights.delete(k); shown.delete(k); }
    },
    busy(now) {
      for (const f of flights.values()) if (now < f.start + f.dur) return true;
      return false;
    },
    has(key) { return targets.has(key); },
    settle() { flights.clear(); for (const [k, v] of targets) shown.set(k, v); },
  };
}
