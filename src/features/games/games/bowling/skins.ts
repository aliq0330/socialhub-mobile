/** Halls, balls and pins of the bowling game. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export interface Hall {
  /** Dark of the room above and at the far end. */ top: string; low: string;
  /** Boards of the lane, light and dark. */ wood: readonly [string, string];
  /** Light strips beside the lane, under the ceiling, and the second colour of the signs. */ neon: string; neon2: string; sign: string;
  gutter: string; approach: string; light: string; power: number; glow: number;
  /** Picture on the panel over the pins. */ art: 'sun' | 'stars' | 'stripes' | 'candy' | 'crown';
}
export const HALLS: Readonly<Record<string, Hall>> = {
  neon: { top: '#070314', low: '#1C0B3E', wood: ['#E2A566', '#C98848'], neon: '#19E3FF', neon2: '#FF2FA8', sign: '#7A3DFF', gutter: '#1A1430', approach: '#B9783E', light: '#EDE4FF', power: 1.7, glow: 0.5, art: 'sun' },
  retro: { top: '#1C0E08', low: '#5A2A16', wood: ['#EFC183', '#D9A05C'], neon: '#FFB43A', neon2: '#2FC4B0', sign: '#D8452E', gutter: '#3A2418', approach: '#C98E52', light: '#FFE9C8', power: 2.1, glow: 0.5, art: 'stripes' },
  arena: { top: '#050A14', low: '#12305A', wood: ['#E8C79A', '#D2AA76'], neon: '#FFFFFF', neon2: '#3A8CFF', sign: '#1B57C8', gutter: '#15202F', approach: '#C79C68', light: '#F2F7FF', power: 2.2, glow: 0.55, art: 'stars' },
  // From the store (docs/GAME-STORE.md).
  candy: { top: '#4A1A4E', low: '#FF9CC8', wood: ['#FFE3C4', '#F7C6A4'], neon: '#FF5FA8', neon2: '#5CE0D0', sign: '#FFB4DC', gutter: '#A84A86', approach: '#F2B090', light: '#FFF2F8', power: 2.1, glow: 0.55, art: 'candy' },
  galaxy: { top: '#02010A', low: '#2A1070', wood: ['#5A3FA8', '#3E2A84'], neon: '#B07CFF', neon2: '#3AF0D0', sign: '#4A1FA8', gutter: '#0E0830', approach: '#33226E', light: '#D8CCFF', power: 1.6, glow: 0.6, art: 'stars' },
  royal: { top: '#0E0508', low: '#5A1428', wood: ['#8C4A2A', '#6E3418'], neon: '#FFD25A', neon2: '#FF8A5C', sign: '#7A1530', gutter: '#2A0A14', approach: '#6A2E1A', light: '#FFE8C0', power: 2, glow: 0.6, art: 'crown' },
};

export interface BallSkin { a: string; b: string; c: string; art: 'swirl' | 'plain' | 'planet' | 'melon' | 'lava' | 'stars'; metal?: number; glow?: string }
export const BALLS: Readonly<Record<string, BallSkin>> = {
  ocean: { a: '#0C3FA8', b: '#1FB8FF', c: '#BFF2FF', art: 'swirl' },
  ruby: { a: '#7A0A1E', b: '#FF2F4E', c: '#FFB0A8', art: 'swirl' },
  onyx: { a: '#101018', b: '#2C2C3C', c: '#6A6A86', art: 'swirl' },
  planet: { a: '#D98A4A', b: '#F6D9A4', c: '#8C4A2E', art: 'planet' },
  watermelon: { a: '#2E8C3A', b: '#0F4A22', c: '#8FE07A', art: 'melon' },
  lava: { a: '#1A0B0A', b: '#FF6A14', c: '#FFD23F', art: 'lava', glow: '#6A1C04' },
  galaxy: { a: '#1A0C4E', b: '#8A3FE8', c: '#FF9BE8', art: 'stars', glow: '#1C0A50' },
  gold: { a: '#E0A21E', b: '#FFE28A', c: '#FFF6D0', art: 'plain', metal: 0.85 },
};

export interface PinSkin { body: string; band: string; neck: string; metal?: number; glow?: string }
export const PINS: Readonly<Record<string, PinSkin>> = {
  classic: { body: '#FBF8F1', band: '#E0202E', neck: '#FBF8F1' },
  blue: { body: '#FBF8F1', band: '#1E5BE0', neck: '#FBF8F1' },
  mint: { body: '#F4FFF9', band: '#12B886', neck: '#D2F7E6' },
  wood: { body: '#D9A56A', band: '#7A3E1A', neck: '#E8BC84' },
  candy: { body: '#FFD9EC', band: '#FF4FA3', neck: '#FFF4FA' },
  neon: { body: '#2A1B5E', band: '#2BF0E0', neck: '#3D2A80', glow: '#160A4A' },
  gold: { body: '#F2BE3A', band: '#9C1A2E', neck: '#FFE08A', metal: 0.85 },
};

export const SHOES = ['#2BE0F5', '#FF5FA8', '#FFD04A', '#5CF0A8', '#B48CFF', '#FF8A4A'] as const; // i18n-ignore: colours
