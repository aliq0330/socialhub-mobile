import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';

/*
 * The track of the "Subway Game" hoverboard time trial (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md).
 * Pure maths, no rendering: the simulation, the tests and the 3D view all read the same numbers.
 */
export const V = (x = 0, y = 0, z = 0): Vector3 => new Vector3(x, y, z);
export const Y = V(0, 1, 0);
export const PI = Math.PI;
export const sin = Math.sin;
export const cos = Math.cos;
export const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(x, b));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const s = clamp((x - a) / (b - a));
  return s * s * (3 - 2 * s);
};
export const cps: number[][] = [
  [116, 0, 87],
  [103, -1.8, 87],
  [85, -8, 87],
  [61, -14, 87],
  [37, -14, 87], // 0-4
  [-5, -14, 87],
  [-38, -14, 87],
  [-66, -14, 87],
  [-99, -9, 79],
  [-125, 7, 55], //5-9
  [-135, 31, 16],
  [-132, 49, -21],
  [-118, 54, -47],
  [-91, 50, -60],
  [-68, 39, -62], //10-14
  [-53, 27, -80],
  [-48, 24, -96],
  [-32, 24, -100],
  [-18, 24, -100],
  [-5, 24, -100], //15-19
  [9, 24, -100],
  [19, 22, -108],
  [16, 16, -119],
  [4, 4, -122],
  [-8, -5, -115], //20-24
  [-12, -9, -100],
  [-8, -6, -86],
  [2, 5, -78],
  [9, 17, -81],
  [11, 26, -91], //25-29
  [10, 30, -101],
  [6, 29, -111],
  [6, 20, -117],
  [14, 4, -115],
  [24, -11, -107], //30-34
  [37, -19, -100],
  [54, -21, -100],
  [76, -20, -99],
  [108, -12, -90],
  [138, -9, -70], //35-39
  [166, -5, -39],
  [169, 1, -4],
  [161, 6, 31],
  [149, 4, 67],
  [136, 1, 84], //40-44
];
const spline = new CatmullRomCurve3(
  cps.map((a) => V(a[0], a[1], a[2])),
  true,
  'catmullrom',
  0.48,
);
const N = cps.length * 160;
spline.arcLengthDivisions = N;
const lengths = spline.getLengths(),
  pts = lengths.map((_, i) => spline.getPoint(i / N));
export const L: number = lengths[N]!;
export const C: number[] = cps.map((_p, i) => lengths[i * 160]!);
export const cruise = L / 20;
export function phase(x: number): number {
  return ((x % L) + L) % L;
}
function curve(at: number): Vector3 {
  const x = phase(at);
  let l = 0,
    h = N;
  while (l + 1 < h) {
    const m = (l + h) >> 1;
    if (lengths[m]! <= x) l = m;
    else h = m;
  }
  return pts[l]!.clone().lerp(pts[h]!, (x - lengths[l]!) / (lengths[h]! - lengths[l]!));
}
/** A right-handed frame: forward `f`, right `r`, up `u` and the matching orientation `q` (the board looks down its -Z). */
export interface Axes {
  f: Vector3;
  r: Vector3;
  u: Vector3;
  q: Quaternion;
}
export function axes(f: Vector3, n: Vector3 = Y): Axes {
  let r = f.clone().cross(n).normalize(),
    u = r.clone().cross(f);
  return {
    f,
    r,
    u,
    q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(r, u, f.clone().negate())),
  };
}
export interface RoadPoint extends Axes {
  p: Vector3;
  bank: number;
  /** Half width of the deck. */
  w: number;
}
export function road(at: number): RoadPoint {
  const s = phase(at);
  const p = curve(s),
    f = curve(s + 0.45)
      .sub(curve(s - 0.45))
      .normalize();
  const wave = (i: number, j: number, k: number, l: number): number => smooth(C[i]!, C[j]!, s) * (1 - smooth(C[k]!, C[l]!, s));
  const bank =
    1.53 * wave(6, 9, 12, 14) -
    0.86 * wave(13, 15, 15, 17) +
    0.95 * wave(19, 21, 24, 26) +
    0.78 * wave(25, 27, 30, 32) -
    0.63 * wave(32, 34, 34, 36) +
    1.14 * wave(37, 40, 41, 43);
  const n = axes(f).u.applyAxisAngle(f, bank);
  return { p, ...axes(f, n), bank, w: 5.1 - 2.48 * wave(16, 19, 34, 37) };
}
/** Stretches of the deck that are missing on lap one (distance along the track): jump them. */
export const gaps: [number, number][] = [
  [C[4]! + 4, C[6]! - 6],
  [C[37]! + 3, C[38]! + 15],
];
// Outboard rams on lap one. side is the safe side in road coordinates.
export type Jaw = [s: number, side: number, x: number];
export const jaws: Jaw[] = [
  [10, 1, -0.84],
  [55, -1, 1.03],
  [173, 1, 1.21],
  [265, -1, 1.18],
  [342, 1, 1.1],
  [417, -1, 1.15],
  [870, 1, 1.07],
  [926, -1, 1.05],
  [995, 1, 1.18],
];
export function jawEdge([s, , x]: Jaw, t: number): number {
  return x + 0.43 * sin(s * 4.5 + t * 4.4);
}
// Sweeping cutters rotate in the plane normal to the rail.
// Angle 0 points along local up. Negative means port.
export type Cut = [s: number, angle: number];
export const cuts: Cut[] = [
  [102, 0.29],
  [212, 0],
  [304, 0],
  [391, 0],
  [458, 0],
  [840, 0],
  [905, 0],
  [978, PI],
  [1040, 0],
];
export function cutterAngle([s, a]: Cut, t: number): number {
  return a + 0.44 * sin(t * 5 + s * 0.8);
}
