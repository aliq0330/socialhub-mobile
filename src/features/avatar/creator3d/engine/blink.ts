import type { EyeLid } from './faceLandmarks.ts';

/**
 * When the eyes close (pure). A blink every few seconds, now and then two in a row, quick down and slower up; every avatar has its own
 * rhythm. A blink lasts a fifth of a second and is not a movement of the scene, so "reduce motion" keeps it.
 */
export const BLINK_SECONDS = 0.24;
const CLOSING = 0.3;

/** How far the lids are down `t` seconds after a blink began (0 open, 1 closed). */
export function lidAt(t: number): number {
  if (t <= 0 || t >= BLINK_SECONDS) return 0;
  const p = t / BLINK_SECONDS;
  const q = p < CLOSING ? p / CLOSING : 1 - (p - CLOSING) / (1 - CLOSING);
  return q * q * (3 - 2 * q);
}

/** The lids of one avatar: call it every frame with the seconds passed. */
export function createBlinker(random: () => number = Math.random): (dt: number) => number {
  let wait = 1 + random() * 3;
  let t = 0;
  return (dt) => {
    // a long pause (the app was in the background) is one step, not a queue of blinks
    const step = Math.min(Math.max(dt, 0), 0.1);
    if (wait > 0) {
      wait -= step;
      t = 0;
      return 0;
    }
    t += step;
    if (t >= BLINK_SECONDS) wait = random() < 0.15 ? 0.08 : 2.2 + random() * 3.6;
    return lidAt(t);
  };
}

/** Height of a lid of the open eye at `x` (rest pose, metres); outside the corners: the corner's height. The head's shader works out the same curve. */
export function lidHeight(lid: EyeLid, x: number, which: 'upper' | 'lower'): number {
  const t = Math.min(1, Math.max(0, (x - lid.x[0]) / (lid.x[1] - lid.x[0])));
  const s = t - 0.5;
  const [a, b, c, d] = lid[which];
  return lid.y[0] + (lid.y[1] - lid.y[0]) * t + Math.sin(Math.PI * t) * (a + s * (b + s * (c + s * d)));
}
