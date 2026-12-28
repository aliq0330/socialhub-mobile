import { normalizeAngle, shortestAngleDelta } from './movement.ts';

export interface Snapshot {
  /** Local receive time in ms. */
  at: number;
  x: number;
  z: number;
  rot: number;
  /** Was the player walking/running at this snapshot? Only moving players are extrapolated; a stopped one stays put. */
  moving?: boolean;
}

export interface InterpolationOptions {
  /** Render this far in the past so there are two snapshots to blend between (default 100 ms ≈ 1.5 packets at 15 Hz). */
  delayMs: number;
  /** After the newest snapshot, keep moving along the last velocity for at most this long. */
  maxExtrapolationMs: number;
  /** Gaps larger than this (metres) snap instead of gliding. */
  snapDistance: number;
  /** Follow how often packets really come: the delay grows and shrinks between these two (ms), so four a second glide like twelve. */
  adapt?: readonly [least: number, most: number];
  /** Snapshots older than this are dropped. */
  keepMs: number;
}

export const DEFAULT_INTERPOLATION: InterpolationOptions = { delayMs: 100, maxExtrapolationMs: 200, snapDistance: 4, keepMs: 1500 };
/** For people in a room: packets come about every 250 ms from a player, every 500 ms to a spectator. */
export const ROOM_INTERPOLATION: InterpolationOptions = { delayMs: 320, maxExtrapolationMs: 250, snapDistance: 4, keepMs: 3000, adapt: [120, 700] };
const ADAPT_RATE = 0.15;
const ADAPT_ROOM = 1.25;

/** Per-remote-player buffer: smooth rendering of ~10–15 Hz updates at 30–60 fps. */
export class SnapshotBuffer {
  private readonly snaps: Snapshot[] = [];
  private readonly opts: InterpolationOptions;
  private delay: number;

  constructor(opts: Partial<InterpolationOptions> = {}) {
    this.opts = { ...DEFAULT_INTERPOLATION, ...opts };
    this.delay = this.opts.delayMs;
  }

  get size(): number {
    return this.snaps.length;
  }

  get latest(): Snapshot | null {
    return this.snaps[this.snaps.length - 1] ?? null;
  }

  push(s: Snapshot): void {
    const last = this.latest;
    if (last && s.at < last.at) return;
    if (this.opts.adapt && last?.moving && s.moving) {
      const [least, most] = this.opts.adapt;
      this.delay += (Math.min(most, Math.max(least, (s.at - last.at) * ADAPT_ROOM)) - this.delay) * ADAPT_RATE;
    }
    this.snaps.push(s);
    const cutoff = s.at - this.opts.keepMs;
    while (this.snaps.length > 2 && this.snaps[0]!.at < cutoff) this.snaps.shift();
  }

  clear(): void {
    this.snaps.length = 0;
  }

  /** Starts anew from a place that is on the screen now: what comes next glides away from it instead of jumping. */
  restart(at: number, x: number, z: number, rot: number): void {
    this.clear();
    this.snaps.push({ at: at - this.delay, x, z, rot, moving: true });
  }

  /** Position at render time `now` (ms, same clock as `Snapshot.at`). */
  sample(now: number): { x: number; z: number; rot: number } | null {
    const n = this.snaps.length;
    if (n === 0) return null;
    const t = now - this.delay;
    const first = this.snaps[0]!;
    if (n === 1 || t <= first.at) return { x: first.x, z: first.z, rot: first.rot };
    const last = this.snaps[n - 1]!;
    if (t >= last.at) {
      const prev = this.snaps[n - 2]!;
      const span = last.at - prev.at;
      const over = Math.min(t - last.at, this.opts.maxExtrapolationMs);
      if (last.moving === false || span <= 0 || Math.hypot(last.x - prev.x, last.z - prev.z) > this.opts.snapDistance) return { x: last.x, z: last.z, rot: last.rot };
      const k = over / span;
      return { x: last.x + (last.x - prev.x) * k, z: last.z + (last.z - prev.z) * k, rot: last.rot };
    }
    for (let i = n - 1; i > 0; i -= 1) {
      const a = this.snaps[i - 1]!;
      const b = this.snaps[i]!;
      if (t >= a.at && t <= b.at) {
        if (Math.hypot(b.x - a.x, b.z - a.z) > this.opts.snapDistance) return { x: b.x, z: b.z, rot: b.rot };
        const k = b.at === a.at ? 1 : (t - a.at) / (b.at - a.at);
        return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, rot: normalizeAngle(a.rot + shortestAngleDelta(a.rot, b.rot) * k) };
      }
    }
    return { x: last.x, z: last.z, rot: last.rot };
  }
}

/**
 * Local-player correction smoothing: when the displayed position differs from the true one (e.g. after a
 * collision correction), close the gap exponentially instead of jumping.
 */
export function smoothToward(current: number, target: number, dtSeconds: number, rate = 12): number {
  const k = 1 - Math.exp(-rate * dtSeconds);
  return current + (target - current) * k;
}
