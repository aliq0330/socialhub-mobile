/** CSS colour of a paint for swatches (paints are data in linear RGB, src/features/games/games/racing/engine/vehicles.ts; the display is sRGB). */
export function paintCss(c: readonly [number, number, number]): string {
  const s = (v: number) => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2) * 255);
  return `rgb(${s(c[0])}, ${s(c[1])}, ${s(c[2])})`;
}
