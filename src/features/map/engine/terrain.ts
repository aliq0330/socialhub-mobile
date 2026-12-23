/** The shape of the islands: height of the ground at a point, on the island's own coordinates. Pure. */
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Even numbers from 0 to 1, the same for everybody. */
export function dice(seed: number): () => number {
  let s = (seed % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
export const ripple = (x: number, z: number): number => Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.13 - 0.6) + 0.5 * Math.sin(x * 0.27 - z * 0.21);

const rim = (x: number, z: number, rx: number, rz: number, w: number): number => ((Math.abs(x) / rx) ** 2.6 + (Math.abs(z) / rz) ** 2.6) ** (1 / 2.6) / w;
/** 0 in the middle, 1 at the water's edge. */
export function coastMain(x: number, z: number): number {
  const a = Math.atan2(z, x);
  return rim(x, z, 104, 80, 1 + 0.035 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 9 + 2) + 0.012 * Math.sin(a * 17));
}
export function hillMain(x: number, z: number): number {
  const top = (px: number, pz: number, wide: number, high: number) => Math.exp(-((x + px) ** 2 + (z + pz) ** 2) / wide) * high;
  const h = top(58, 50, 260, 17) + top(78, 38, 110, 8) + top(40, 58, 90, 7);
  return h < 0.5 ? 0 : (h - 0.5) * (1 + 0.16 * ripple(x * 3, z * 3));
}
/** Every island of homes has its own coast. */
export function coastHomes(x: number, z: number, n: number): number {
  const a = Math.atan2(z, x);
  return rim(x, z, 68, 57, 1 + 0.03 * Math.sin(a * 4 + n * 1.7) + 0.022 * Math.sin(a * 7 + n * 2.9));
}
const under = (coast: number): number => lerp(0, -5, smooth(0.955, 1.13, coast));
export function heightMain(x: number, z: number): number {
  const c = coastMain(x, z);
  return c < 0.955 ? hillMain(x, z) : under(c);
}
export const heightHomes = (x: number, z: number, n: number): number => under(coastHomes(x, z, n));
