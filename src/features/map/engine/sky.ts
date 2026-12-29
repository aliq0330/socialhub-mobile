/**
 * The sky over the street on the Home tab (docs/HOME-STREET.md). The theme decides between day and night, the clock what kind of day or night: the light
 * theme is never dark, the dark one never bright, so what stands on the sky can always be read. Pure.
 */
export type SkyHour = 'morning' | 'noon' | 'golden' | 'dusk' | 'night';

export function skyHour(dark: boolean, hour: number): SkyHour {
  if (dark) return (hour >= 17 && hour < 21) || (hour >= 5 && hour < 8) ? 'dusk' : 'night';
  if (hour >= 5 && hour < 10) return 'morning';
  return hour >= 10 && hour < 16 ? 'noon' : 'golden';
}
export const isDay = (s: SkyHour): boolean => s !== 'dusk' && s !== 'night';
/** Catpa sleeps at night, when it is late. */
export const isLate = (s: SkyHour, hour: number): boolean => s === 'night' && (hour >= 23 || hour < 6);

/** Where smoke comes out of a house with a chimney: shares of its square picture, from the left and from below (the camera of `tools/street/render.py`). */
const TOPS: Readonly<Record<string, readonly [x: number, y: number, z: number]>> = { cottage: [1.35, 4.33, -1.6], tower: [2.3, 3.48, -1.2], lighthouse: [2.2, 3.23, -1.1] };
export function chimneyOf(picture: string): { x: number; y: number } | null {
  const t = TOPS[picture.split('_')[0]!];
  if (!t) return null;
  const k = 22 / (26 - t[2]) / 8.7;
  return { x: 0.5 + t[0] * k, y: 3.52 / 8.7 + (t[1] - 2.9) * k };
}
