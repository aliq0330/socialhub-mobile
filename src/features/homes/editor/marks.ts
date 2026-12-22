import type { Pt } from '../engine/types.ts';

/** What is drawn over the house while it is being edited: lines, a ring to turn with, and measures. Positions in the scene, metres. */
export interface Line {
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  tone: 'main' | 'guide' | 'bad' | 'soft';
}
export interface Label {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Metres (shown as "3,40 m"), square metres or degrees. */
  value: number;
  unit: 'm' | 'm2' | 'deg';
  tone: 'main' | 'soft' | 'name';
  /** A room's use, shown over its area. */
  name?: string;
}
export interface Ring {
  x: number;
  y: number;
  z: number;
  r: number;
}
export interface Marks {
  lines: Line[];
  labels: Label[];
  ring: Ring | null;
}
export const NO_MARKS: Marks = { lines: [], labels: [], ring: null };

export const loop = (pts: readonly Pt[], y: number, tone: Line['tone']): Line[] =>
  pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    return { a: [p[0], y, p[1]], b: [q[0], y, q[1]], tone };
  });

export function measure(id: string, a: Pt, b: Pt, y: number, tone: Label['tone'] = 'main'): Label {
  return { id, x: (a[0] + b[0]) / 2, y, z: (a[1] + b[1]) / 2, value: Math.hypot(b[0] - a[0], b[1] - a[1]), unit: 'm', tone };
}
