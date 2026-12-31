import type { Quality } from './options';

/**
 * What the quality means in a game that is drawn with views and has no 3D picture: 2 everything, 1 without the decorations that never stand still and with fewer
 * sparkles, 0 nothing decorative moves at all. `auto` follows the phone.
 */
export type Fine = 0 | 1 | 2;
export const fineOf = (quality: Quality, phone: 'weak' | 'middle' | 'strong' | null): Fine =>
  quality === 'auto' ? (phone === 'weak' ? 1 : 2) : quality === 'verylow' || quality === 'low' ? 0 : quality === 'medium' ? 1 : 2;

let now: Fine = 2;
/** Set by the kit of the game on the screen (`useMatchKit`); 3D games always have all sparkles, their picture has its own levels. */
export const setFine = (f: Fine): void => { now = f; };
/** How many of `n` sparkles are thrown. */
export const sparkles = (n: number): number => (now === 2 ? n : now === 1 ? Math.ceil(n / 2) : Math.min(n, 3));
