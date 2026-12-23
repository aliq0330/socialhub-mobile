import { clamp, smooth, themeOf } from './terrain.ts';

/** How dark it is on the map at this hour of the day (0..24): 0 = day, 1 = night. The windows light up with it. */
export function nightAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return h < 12 ? 1 - smooth(5.5, 7.5, h) : smooth(18.5, 21, h);
}
/** 0..1: the warm light of early morning and late afternoon. */
export function goldAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const near = (at: number, wide: number) => clamp(1 - Math.abs(h - at) / wide, 0, 1);
  return Math.max(near(7, 1.6), near(18.6, 2));
}

export type Sky = 'clear' | 'rain' | 'snow';
const SPELL = 40 * 60_000;
/** The weather over an island at a moment: a shower now and then, snowfall often on the snowy island. It comes from the clock alone, so everybody has the same. */
export function skyOver(island: number, at: number): Sky {
  let h = Math.imul(Math.floor(at / SPELL) ^ Math.imul(island, 7919), 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  const luck = ((h ^ (h >>> 13)) >>> 0) / 2 ** 32;
  const theme = themeOf(island);
  if (theme === 'snow') return luck < 0.55 ? 'snow' : 'clear';
  return luck < (theme === 'sun' ? 0.04 : 0.13) ? 'rain' : 'clear';
}
