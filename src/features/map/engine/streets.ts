/** The streets of the islands as lines on the ground. Pure numbers on the island's own coordinates; plots stand beside them (`plotData.ts`, made by `tools/map/plots.mjs`). */
import { lobe } from './terrain.ts';

export type P2 = readonly [x: number, z: number];
export interface Street {
  /** Points it runs through; two points are a straight street. */
  line: readonly P2[];
  /** Width of the carriageway. */
  wide: number;
  loop?: boolean;
  /** `path`: sand, for walking. */
  path?: boolean;
  /** Cars drive here. */
  busy?: boolean;
  /** Which neighbourhood has its plots on the left and on the right side of it (only read by the tool that lays them out). */
  plots?: { left?: string; right?: string; from?: number; to?: number };
}

const across = (x: number, z: number, w: number): readonly P2[] => [[x - w / 2, z], [x + w / 2, z]];
const down = (x: number, z: number, d: number): readonly P2[] => [[x, z - d / 2], [x, z + d / 2]];

export const MAIN_STREETS: readonly Street[] = [
  // the city: a grid as cities by the sea have it
  { line: across(-3, 0, 158), wide: 4, busy: true },
  { line: across(-26.5, 25, 111), wide: 3.2 },
  { line: across(28, 25, 6), wide: 3 },
  { line: across(44, 25, 40), wide: 3.2 },
  { line: across(0.5, 43, 119), wide: 3, busy: true },
  { line: across(0.5, 64.5, 119), wide: 2.6 },
  { line: across(0, -24.5, 104), wide: 3 },
  { line: across(50, -41, 46), wide: 3 },
  { line: down(0, 20, 89), wide: 3, busy: true },
  { line: down(-51.5, 0, 50), wide: 3 },
  { line: down(49, 0, 50), wide: 3 },
  { line: down(26, -44, 40), wide: 2.8 },
  { line: down(-26.5, 0, 50), wide: 3 },
  { line: down(24.5, 0, 50), wide: 3 },
  { line: down(-59, 45, 41), wide: 3 },
  { line: down(59, 45, 41), wide: 3 },
  // the garden quarter in the west
  { line: [[-59, 27.5], [-82, 29], [-95, 34], [-107, 38]], wide: 3 },
  { line: [[-108, -36], [-103, -14], [-103, 8], [-108, 32], [-110, 44]], wide: 2.8, plots: { left: 'h', right: 'h' } },
  { line: [[-108, -36], [-122, -41], [-134, -34], [-131, -14], [-130, 8], [-134, 28], [-128, 42], [-110, 44]], wide: 2.8, plots: { left: 'h', right: 'h', from: 24, to: 88 } },
  // the peninsula in the south
  { line: [[-46, 64.5], [-46, 74], [-46, 82]], wide: 2.8 },
  { line: [[-68, 82], [-67, 104], [-64, 126], [-60, 144]], wide: 2.8, plots: { left: 'd', right: 'd' } },
  { line: [[-68, 82], [-46, 82], [-24, 82]], wide: 2.8 },
  { line: [[-24, 82], [-25, 104], [-28, 126], [-32, 144]], wide: 2.8, plots: { left: 'd', right: 'd' } },
  { line: [[-60, 144], [-46, 146], [-32, 144]], wide: 2.8 },
  { line: [[-68, 82], [-82, 84], [-89, 96], [-88, 118], [-83, 142], [-72, 160], [-54, 168], [-36, 167], [-20, 158], [-9, 140], [-4, 118], [-3, 98], [-10, 85], [-24, 82]], wide: 2.8, plots: { right: 'e', from: 22, to: 236 } },
  // the lake
  { line: [[26, -63], [6, -65], [-16, -65], [-38, -68], [-54, -66]], wide: 2.6, plots: { left: 'g', right: 'g' } },
  { line: [[26, -63], [30, -80], [28, -98], [16, -114], [-2, -120], [-14, -120]], wide: 2.6, plots: { left: 'g', right: 'g', from: 10 } },
  // the road up the hill of the villas
  { line: [[26, -63], [44, -66], [66, -72], [90, -82], [101, -100], [102, -122], [92, -142], [74, -152], [56, -146], [46, -130], [48, -112], [62, -100], [78, -106], [82, -122], [72, -130]], wide: 2.6, plots: { left: 'f', right: 'f', from: 14 } },
];

/** A closed street around the middle, pulled in and out with the coast. */
function ring(plan: number, r: number, n: number): P2[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const q = r * lobe(plan, a);
    return [Math.cos(a) * q, Math.sin(a) * q] as const;
  });
}
/** Rings of an island of homes, from the middle outwards. */
export const RINGS = [32, 64, 96] as const;
export const SPOKES: readonly (readonly number[])[] = [[0.5, 2.5, 4.4], [0.2, 1.9, 3.5, 5], [1.1, 3, 5.2]];
export function homesStreets(plan: number): Street[] {
  const at = (r: number, a: number): P2 => {
    const q = r * lobe(plan, a);
    return [Math.cos(a) * q, Math.sin(a) * q];
  };
  return [
    { line: ring(plan, RINGS[0], 20), wide: 2.6, loop: true, plots: { left: 'g', right: 'g' } },
    { line: ring(plan, RINGS[1], 30), wide: 2.8, loop: true, busy: true, plots: { left: 'town', right: 'town' } },
    { line: ring(plan, RINGS[2], 40), wide: 2.8, loop: true, busy: true, plots: { left: 'sea', right: 'town' } },
    ...SPOKES[plan]!.map((a): Street => ({ line: [at(RINGS[0], a), at((RINGS[0] + RINGS[1]) / 2, a + 0.06), at(RINGS[1], a + 0.03), at((RINGS[1] + RINGS[2]) / 2, a - 0.04), at(RINGS[2], a), at(112, a)], wide: 2.6 })),
  ];
}
const homes = [0, 1, 2].map(homesStreets);
export const streetsOf = (n: number): readonly Street[] => (n <= 1 ? MAIN_STREETS : homes[(n - 2) % 3]!);

/** A smooth line through the points of a street, a point about every `step`. */
export function trace(s: Street, step = 1.5): P2[] {
  const p = s.line;
  const n = p.length;
  const out: P2[] = [];
  const at = (i: number): P2 => (s.loop ? p[((i % n) + n) % n]! : p[Math.max(0, Math.min(n - 1, i))]!);
  const spans = s.loop ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const parts = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < parts; j++) {
      const t = j / parts, u = t * t, w = u * t;
      const mix = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * w);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push(s.loop ? out[0]! : p[n - 1]!);
  return out;
}
