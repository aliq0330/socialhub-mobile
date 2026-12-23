/**
 * Numbers that come out the same on every machine. The referee (V8) and the phone (Hermes, JavaScriptCore) run the same physics; + - * / and
 * Math.sqrt are exact everywhere, Math.sin and friends are not (their last digit may differ, and billiards magnifies it). Physics code uses
 * only these.
 */
export const TAU = 6.283185307179586;
const HALF = 1.5707963267948966;

/** Sine by a polynomial after folding into -90..90 degrees; error below 1e-9. */
export function sin(a: number): number {
  let x = a - Math.floor(a / TAU + 0.5) * TAU;
  if (x > HALF) x = TAU / 2 - x;
  else if (x < -HALF) x = -TAU / 2 - x;
  const q = x * x;
  return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q / 6227020800))))));
}
export const cos = (a: number): number => sin(a + HALF);
export const length = (x: number, y: number): number => Math.sqrt(x * x + y * y);
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Direction of a vector in turns 0..1 (not exact everywhere: for aiming and computer players, never inside a simulation). */
export const turnOf = (x: number, y: number): number => { const t = Math.atan2(y, x) / TAU; return t < 0 ? t + 1 : t; };

/** Direction of a vector, without `atan2` (its last digit differs between machines); good to a hundredth of a degree is not needed for a body's turn. */
export function heading(x: number, z: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax + az < 1e-9) return 0;
  const lo = Math.min(ax, az) / Math.max(ax, az);
  const a = lo * (0.9998660 + lo * lo * (-0.3302995 + lo * lo * (0.1801410 + lo * lo * (-0.0851330 + lo * lo * 0.0208351))));
  const b = ax > az ? 1.5707963267948966 - a : a;
  const c = z < 0 ? 3.141592653589793 - b : b;
  return x < 0 ? -c : c;
}
