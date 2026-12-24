/**
 * How bodies stay soft (docs/ANIMATIONS.md, "Yumuşak hareket"): nothing here knows three.js, so tests run it. Everything is eased by time, not by
 * picture, and starts from where it is now: a movement that is changed half way never jumps.
 */

/** A step from `now` towards `to`; `rate` 10 = most of the way in a tenth of a second or two. */
export const ease = (now: number, to: number, rate: number, dt: number): number => now + (to - now) * (1 - Math.exp(-rate * dt));

/** 0..1 with a soft beginning and a soft end. */
export const soft = (p: number): number => { const t = p < 0 ? 0 : p > 1 ? 1 : p; return t * t * (3 - 2 * t); };

/**
 * The weight a layer needs over another one of weight 1, so that it makes up `share` of what is seen. (A mixer divides by the sum: a fixed big weight
 * would throw the body into the new pose with the first picture.)
 */
export const over = (share: number): number => (share <= 0 ? 0 : share / Math.max(0.02, 1 - Math.min(1, share)));

const wrap = (a: number): number => { let v = a % 6.283185307179586; if (v > 3.141592653589793) v -= 6.283185307179586; if (v < -3.141592653589793) v += 6.283185307179586; return v; };

/** Standing, walking and running as shares of one, from the speed: between them both are seen, there is no switch. */
export function gait(speed: number, walk: number, run: number): { idle: number; walk: number; run: number } {
  const go = soft((speed - 0.08) / (walk * 0.55));
  const fast = soft((speed - walk * 1.15) / Math.max(0.1, run * 0.78 - walk * 1.15));
  return { idle: 1 - go, walk: go * (1 - fast), run: go * fast };
}

/** Where the body looks and how it leans: into a bend, forwards when it starts, back when it stops. */
export class Turner {
  yaw = 0;
  /** Turns round the body's own z axis (order YXZ) and x axis. */
  lean = 0;
  pitch = 0;
  private quick = 0;
  private push = 0;
  private fresh = true;

  /** `r` as the game says it, `rate` how willingly the body follows. */
  step(r: number, speed: number, dt: number, rate = 13): this {
    if (this.fresh) { this.fresh = false; this.yaw = r; this.quick = speed; }
    const d = Math.max(dt, 1e-3);
    const turn = wrap(r - this.yaw) * (1 - Math.exp(-rate * dt));
    this.yaw = wrap(this.yaw + turn);
    this.lean = ease(this.lean, -Math.max(-0.2, Math.min(0.2, (turn / d) * Math.min(5, speed) * 0.011)), 7, dt);
    this.push = ease(this.push, Math.max(-12, Math.min(12, (speed - this.quick) / d)), 9, dt);
    this.quick = speed;
    this.pitch = ease(this.pitch, Math.max(-0.1, Math.min(0.13, this.push * 0.014)) + Math.min(0.05, speed * 0.008), 8, dt);
    return this;
  }

  /** Somebody who appears somewhere else stands there straight. */
  reset(): void { this.fresh = true; this.lean = 0; this.pitch = 0; this.push = 0; }
}
