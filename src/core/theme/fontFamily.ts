/** Font file per weight. React Native does not pick a weight out of a loaded family by itself: each weight is its own family. */
/** Any React Native `fontWeight` value. */
export type FontWeightName = string | number;

export const FONT_REGULAR = 'Sora_400Regular';
export const FONT_SEMIBOLD = 'Sora_600SemiBold';
export const FONT_BOLD = 'Sora_700Bold';
export const FONT_EXTRABOLD = 'Sora_800ExtraBold';

export function fontFamilyFor(weight: FontWeightName | undefined): string {
  const w = String(weight ?? '400');
  if (w === '800' || w === '900') return FONT_EXTRABOLD;
  if (w === '700' || w === 'bold') return FONT_BOLD;
  if (w === '500' || w === '600') return FONT_SEMIBOLD;
  return FONT_REGULAR;
}
