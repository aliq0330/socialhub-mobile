import type { Finish } from '../types.ts';
import { f, type Spot } from './builder.ts';

/** Groups of furniture that belong together. The front of a group looks along +z. */
export const bedGroup = (bed: string, wide: number, lamp: string, rug?: Finish): Spot[] => [
  [bed, 0, 0],
  ['nightstand', -(wide / 2 + 0.28), -0.82],
  ['nightstand', wide / 2 + 0.28, -0.82],
  [lamp, -(wide / 2 + 0.28), -0.82],
  [lamp, wide / 2 + 0.28, -0.82],
  ...(rug ? ([['rug-rect', 0, 0.75, 0, { m: { pile: rug } }]] as Spot[]) : []),
];
export const loungeGroup = (sofa: string, table: string, chair: string | null, rug: string, pile?: Finish): Spot[] => [
  [rug, 0, 0.1, 0, pile ? { m: { pile } } : {}],
  [sofa, 0, -1.35],
  [table, 0, 0.05],
  ...(chair ? ([[chair, -1.95, 0.35, 75], [chair, 1.95, 0.35, -75]] as Spot[]) : []),
];
export const diningGroup = (table: string, chair: string, along: number, deep: number, n: number): Spot[] => [
  [table, 0, 0],
  ...Array.from({ length: n }, (_, i): Spot[] => {
    const x = n === 1 ? 0 : -along / 2 + (along * i) / (n - 1);
    return [[chair, x, deep, 180], [chair, x, -deep, 0]];
  }).flat(),
];
export const deskGroup = (desk: string, chair: string, tech: string): Spot[] => [[desk, 0, 0], [chair, 0, 0.85, 180], [tech, 0, -0.05]];
export const hedges = f('hedge');
