/** Small number helpers of the racing engine (no three.js: the server and the tests load the engine without it). */
export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (a: number, b: number, x: number): number => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Moves `v` toward `target` by at most `rate * dt`. */
export const approach = (v: number, target: number, maxDelta: number): number =>
  v < target ? Math.min(target, v + maxDelta) : Math.max(target, v - maxDelta);
/** Exponential approach, frame-rate independent: after 1/rate seconds ~63% of the way. */
export const damp = (v: number, target: number, rate: number, dt: number): number => mix(v, target, 1 - Math.exp(-rate * dt));
/** Angle in (-π, π]. */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const sign = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);
/** Deterministic hash in [0, 1) (no Math.random anywhere in the engine: a race must replay the same on every device). */
export const hash01 = (n: number): number => {
  const f = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return f - Math.floor(f);
};
