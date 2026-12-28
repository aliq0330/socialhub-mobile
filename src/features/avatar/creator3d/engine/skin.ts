/**
 * The colour of the skin (pure). The bodies and heads are painted in one light peach; a tone multiplies that paint, so freckles, blood tones and soft
 * shade stay. Each tone is the colour an evenly lit cheek should have; `PAINTED` is that cheek as painted.
 */
export const SKIN_TONES = {
  porcelain: '#f3d3c1',
  fair: '#ebc0a4',
  peach: '#e3b08e',
  beige: '#d6a07a',
  honey: '#c68c62',
  olive: '#b0815a',
  tan: '#a06c46',
  caramel: '#8a5836',
  brown: '#6d4229',
  espresso: '#4c2d1e',
} as const;
export type SkinToneId = keyof typeof SKIN_TONES;
export const SKIN_TONE_IDS = Object.keys(SKIN_TONES) as SkinToneId[];
/** What the models are painted in. */
export const PAINTED = '#e3ad8a';

export function isSkinTone(v: unknown): v is SkinToneId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(SKIN_TONES, v);
}

const linear = (hex: string, at: number): number => {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
/** What the painted skin is multiplied by (linear light): 1, 1, 1 for the skin as painted. */
export function skinFactor(id: SkinToneId | undefined): [number, number, number] {
  if (!id) return [1, 1, 1];
  const at = (i: number) => linear(SKIN_TONES[id], i) / linear(PAINTED, i);
  return [at(1), at(3), at(5)];
}
