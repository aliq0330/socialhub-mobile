/**
 * Colour data of the creator. Labels are translated by id (`avatarCreator.color.<id>`). Skin and hair colours multiply a
 * picture: skin pictures are photos (a tint can only darken them), hair, beard and brow pictures are neutral grey masks
 * (the colour becomes the visible colour).
 */
export interface Swatch {
  id: string;
  hex: string;
}

export const SKIN_TINTS: readonly Swatch[] = [
  { id: 'porcelain', hex: '#FFFFFF' },
  { id: 'fair', hex: '#F6E2D3' },
  { id: 'light', hex: '#EBCBB2' },
  { id: 'wheat', hex: '#DDB08C' },
  { id: 'tan', hex: '#C8956B' },
  { id: 'olive', hex: '#B7926A' },
  { id: 'brown', hex: '#A3714C' },
  { id: 'dark', hex: '#7E5236' },
  { id: 'deep', hex: '#5C3A27' },
];

export const HAIR_COLORS: readonly Swatch[] = [
  { id: 'black', hex: '#2B2523' },
  { id: 'darkBrown', hex: '#5A3E2B' },
  { id: 'brown', hex: '#7D5537' },
  { id: 'lightBrown', hex: '#A57B54' },
  { id: 'blonde', hex: '#E0BE76' },
  { id: 'platinum', hex: '#EFE6D2' },
  { id: 'red', hex: '#B4432A' },
  { id: 'copper', hex: '#C26A33' },
  { id: 'grey', hex: '#9C9C9C' },
  { id: 'white', hex: '#EDEDED' },
];

/** Eye colours are real iris pictures (one per id, `manifest.variants.eyes`). */
export const EYE_COLORS: readonly Swatch[] = [
  { id: 'brown', hex: '#6B4226' },
  { id: 'brownlight', hex: '#9A6B3F' },
  { id: 'darkbrown', hex: '#4A2C1A' },
  { id: 'blackbrown', hex: '#2C1C14' },
  { id: 'blue', hex: '#4D7BB5' },
  { id: 'lightblue', hex: '#7FA8D6' },
  { id: 'deepblue', hex: '#2F4F8F' },
  { id: 'bluegreen', hex: '#4F8A86' },
  { id: 'green', hex: '#4E8A4E' },
  { id: 'grey', hex: '#8A9098' },
  { id: 'ice', hex: '#B9D3E3' },
  // derived from the MakeHuman pictures by tools/avatar-creator/derive_eyes.py
  { id: 'hazel', hex: '#7A7040' },
  { id: 'amber', hex: '#B07A2A' },
];

export const CLOTHING_COLORS: readonly Swatch[] = [
  { id: 'asMade', hex: '#FFFFFF' },
  { id: 'black', hex: '#3A3A3E' },
  { id: 'navy', hex: '#34477A' },
  { id: 'blue', hex: '#4A7BE0' },
  { id: 'red', hex: '#D9534F' },
  { id: 'green', hex: '#4FA56A' },
  { id: 'yellow', hex: '#E8C547' },
  { id: 'purple', hex: '#8D5CD6' },
  { id: 'pink', hex: '#E58FB5' },
  { id: 'beige', hex: '#D8C3A0' },
  { id: 'grey', hex: '#9EA2A8' },
];

const HEX = /^#[0-9A-Fa-f]{6}$/;
export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

/** #RRGGBB -> [r, g, b] in 0..1. */
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
