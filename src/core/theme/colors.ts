/**
 * Semantic colour roles. Components must only use these names (never raw hex),
 * so a new theme is just another `ColorPalette` object.
 */
export interface ColorPalette {
  background: string;
  surface: string;
  surfaceSecondary: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  /** Text/icon colour used on top of `primary`. */
  onPrimary: string;
  /** Low-opacity tint of the primary colour for chips and highlights. */
  primarySoft: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  overlay: string;
  /** Text/icon colour on top of the categorical `accents` (covers, avatars). */
  onAccent: string;
  /** Categorical accents for cards, tags and avatars. */
  accents: readonly [string, string, string, string, string];
}

export const darkColors: ColorPalette = {
  background: '#0B0F14',
  surface: '#141B23',
  surfaceSecondary: '#1B2530',
  border: '#263241',
  text: '#F5F7FA',
  textSecondary: '#91A0AE',
  textMuted: '#62707E',
  primary: '#39D6A0',
  onPrimary: '#04130D',
  primarySoft: 'rgba(57, 214, 160, 0.14)',
  success: '#39D6A0',
  warning: '#F5B544',
  danger: '#FF6B6B',
  info: '#5CA9FF',
  overlay: 'rgba(0, 0, 0, 0.6)',
  onAccent: '#FFFFFF',
  accents: ['#7C6CFF', '#5CA9FF', '#FF7AB6', '#F5B544', '#FF8A5C'],
};

/** Preview palette. Proves the system can be re-themed without touching components. */
export const lightColors: ColorPalette = {
  background: '#F4F6F9',
  surface: '#FFFFFF',
  surfaceSecondary: '#EAEEF3',
  border: '#DAE0E7',
  text: '#0B0F14',
  textSecondary: '#546373',
  textMuted: '#8795A3',
  primary: '#0E9F75',
  onPrimary: '#FFFFFF',
  primarySoft: 'rgba(14, 159, 117, 0.12)',
  success: '#0E9F75',
  warning: '#C98A12',
  danger: '#D94848',
  info: '#2F7FD8',
  overlay: 'rgba(11, 15, 20, 0.45)',
  onAccent: '#FFFFFF',
  accents: ['#6254E8', '#2F7FD8', '#D9528D', '#C98A12', '#D9632F'],
};
