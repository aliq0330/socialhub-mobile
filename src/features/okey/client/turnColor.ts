/**
 * Colour of the turn clock for the fraction of time left (1 = full, 0 = out): green from 100 to 70 %, yellow from 70 to 35 %, red from 35 to 0 %,
 * with a short, smooth blend at each border instead of a jump. Pure, so it is tested.
 */
type Rgb = [number, number, number];
const GREEN: Rgb = [70, 179, 100];
const YELLOW: Rgb = [255, 213, 74];
const RED: Rgb = [240, 96, 90];
const BLEND = 0.08;

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

export function turnRgb(left: number): Rgb {
  const f = Math.max(0, Math.min(1, left));
  // blend centred on 0.70 (green -> yellow) and 0.35 (yellow -> red)
  if (f >= 0.7 + BLEND) return GREEN;
  if (f >= 0.7 - BLEND) return mix(YELLOW, GREEN, smooth((f - (0.7 - BLEND)) / (2 * BLEND)));
  if (f >= 0.35 + BLEND) return YELLOW;
  if (f >= 0.35 - BLEND) return mix(RED, YELLOW, smooth((f - (0.35 - BLEND)) / (2 * BLEND)));
  return RED;
}

export function turnColor(left: number): string {
  const [r, g, b] = turnRgb(left);
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}
