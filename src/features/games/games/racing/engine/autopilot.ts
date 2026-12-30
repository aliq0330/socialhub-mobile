import type { CarInput } from './input.ts';
import { clamp, wrapAngle } from './math.ts';
import { pointAt, type Track } from './trackGeometry.ts';
import type { CarState } from './vehiclePhysics.ts';

/**
 * A simple line-following driver used by the tests (to prove every track can be driven lap after lap with the real physics) and by
 * the computer's drivers of a race alone on one phone (`rivals.ts`). It never stands in for a player: an online race only has real drivers.
 */
export function autopilot(c: CarState, track: Track, opts: { speedFactor?: number; lane?: number } = {}): CarInput {
  const ahead = 8 + Math.abs(c.speed) * 0.45;
  const p = pointAt(track, c.s + ahead);
  const lane = opts.lane ?? 0;
  const tx = p.x - p.tz * lane - c.x,
    tz = p.z + p.tx * lane - c.z;
  const want = Math.atan2(tx, tz);
  const err = wrapAngle(want - c.heading); // positive = target is to the left
  const steer = clamp(-err * 2.4, -1, 1);
  // Slow down for what comes: the sharpest curvature over the next stretch sets the target speed.
  let k = 0;
  for (let d = 0; d < 30 + Math.abs(c.speed) * 1.6; d += 6) k = Math.max(k, Math.abs(track.curve[Math.floor((((c.s + d) % track.length) + track.length) % track.length / track.spacing) % track.n]!));
  const target = Math.min(70, Math.sqrt(9.5 / Math.max(1e-4, k))) * (opts.speedFactor ?? 1);
  const throttle = c.speed < target ? 1 : 0;
  const brake = c.speed > target + 4 ? 1 : 0;
  return { steer, throttle, brake, nitro: false, drift: false, respawn: false };
}
