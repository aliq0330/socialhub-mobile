import { clamp, smooth } from './terrain.ts';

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
