import { PIECES } from './generated.ts';
import type { Finish, Item } from './types.ts';

export type Category = 'living' | 'bedroom' | 'kitchen' | 'dining' | 'bath' | 'office' | 'gaming' | 'cinema' | 'kids' | 'tech' | 'light' | 'decor' | 'plants' | 'garden' | 'garage';
export const CATEGORIES: readonly Category[] = ['living', 'bedroom', 'kitchen', 'dining', 'bath', 'office', 'gaming', 'cinema', 'kids', 'tech', 'light', 'decor', 'plants', 'garden', 'garage'];

/** Where a piece belongs: on the floor, on top of furniture (or the floor), on a wall, under the ceiling, anywhere. */
export type Place = 'floor' | 'top' | 'wall' | 'ceiling' | 'any';
/** What happens when somebody taps it. */
export type Act = 'light' | 'tv' | 'music' | 'pc' | 'tap' | 'water' | 'stove' | 'fire' | 'open' | 'run';

export interface Piece {
  cat: Category;
  place: Place;
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  /** Material slots: finish and colour as delivered. */
  slots: Readonly<Record<string, readonly [string, string]>>;
  /** x, height, z, turn in degrees (0 = looks along +z), pose. */
  seats?: readonly (readonly [number, number, number, number, 'sit' | 'lie'])[];
  /** Lamp: x, y, z, radius of the glow, colour, strength. */
  light?: readonly [number, number, number, number, string, number];
  act?: Act;
  /** Height at which it is hung on a wall. */
  mount?: number;
  /** Height of its worktop, where smaller things stand. */
  top?: number;
  /** Picture: width, height, distance in front. */
  screen?: readonly [number, number, number];
  /** Running water: x, y, z, how far it falls. */
  water?: readonly [number, number, number, number];
  /** Flat enough to walk over (rugs). */
  step?: boolean;
  /** Open enough to walk through (pergola): only its corners are solid. */
  walk?: boolean;
  /** Has its own pictures instead of finishes; the folder under assets. */
  pics?: 'venues' | 'homes';
  /** Its picture is this many times too dark for our light. */
  bright?: number;
}

export { PIECES };
export const pieceOf = (k: string): Piece | undefined => PIECES[k];
export const pieceKeys = (cat: Category): string[] => Object.keys(PIECES).filter((k) => PIECES[k]!.cat === cat);

/** Lamps and fires of an outdoor or evening mood start switched on; machines start switched off. */
export const startsOn = (p: Piece): boolean => p.act === 'light' || p.act === 'fire';
export const isOn = (item: Pick<Item, 'k' | 'on'>): boolean => item.on ?? (PIECES[item.k] ? startsOn(PIECES[item.k]!) : false);

export function finishOf(item: Pick<Item, 'k' | 'm'>, slot: string): Finish {
  const own = item.m?.[slot];
  if (own) return own;
  const d = PIECES[item.k]?.slots[slot];
  return d ? { s: d[0], c: d[1] } : { s: 'paint', c: '#ffffff' };
}

/** Width, height, depth as placed. */
export function sizeOf(item: Pick<Item, 'k' | 's'>): [number, number, number] {
  const p = PIECES[item.k];
  if (!p) return [0.5, 0.5, 0.5];
  return [(p.max[0] - p.min[0]) * item.s, (p.max[1] - p.min[1]) * item.s, (p.max[2] - p.min[2]) * item.s];
}
