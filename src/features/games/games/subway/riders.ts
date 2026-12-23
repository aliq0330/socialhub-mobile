import type { RiderId } from './engine/rules.ts';
import type { Suit } from './skins.ts';

/**
 * The five couriers, each named after a wind of Türkiye. They differ in looks only: body, helmet, board and the cloth that streams behind them.
 * Pure data; the shapes are in `rendering/rider.ts`, the names in the language files.
 */
export interface Tail {
  /** Where it is tied, in metres from the middle between the shoulders: right, up, back. */
  at: readonly [number, number, number];
  length: number;
  width: number;
  /** How it lies in the wind: to the side and up at its end. */
  drift: readonly [number, number];
  /** Height, length and pace of its waves. */
  wave: readonly [number, number, number];
  cut: 'silk' | 'cape' | 'rope' | 'blade' | 'kite';
  /** Which colours of the suit it has, from the shoulder to the end. */
  colors: readonly (keyof Suit)[];
}
export interface RiderLook {
  id: RiderId;
  /** The courier's own suit. */
  suit: Suit;
  /** Dark parts, and the light on them (hex). */
  dark: number;
  mid: number;
  light: number;
  /** How tall and how broad. */
  tall: number;
  broad: number;
  /** Colour of the light behind the board while no other was bought. */
  jet: string;
  tails: readonly Tail[];
}

/** Who rides against whom alone. */
export const RIVAL_OF: Readonly<Record<RiderId, RiderId>> = { meltem: 'lodos', poyraz: 'imbat', lodos: 'karayel', karayel: 'meltem', imbat: 'poyraz' };

export const RIDERS: Readonly<Record<RiderId, RiderLook>> = {
  // The mild sea breeze: slim, a clear bubble over the head, two long silk scarves.
  meltem: {
    id: 'meltem', suit: { shell: 0x14c4c0, ember: 0x0a8d9c, gold: 0xff8462, white: 0xf7fffb, wine: 0x0b5560 }, dark: 0x10202c, mid: 0x1f4452, light: 0x35f0ff, tall: 0.97, broad: 0.88, jet: 'aqua',
    tails: [
      { at: [-0.1, 0, 0], length: 2.7, width: 0.115, drift: [-0.5, 0.36], wave: [0.15, 9, 11], cut: 'silk', colors: ['gold', 'gold', 'white', 'gold'] },
      { at: [0.08, 0, 0], length: 2.15, width: 0.09, drift: [0.42, 0.12], wave: [0.13, 10, 12], cut: 'silk', colors: ['shell', 'white', 'shell', 'white'] },
    ],
  },
  // The north-east wind: tall, a hood with fur and a slit of light, a torn cape.
  poyraz: {
    id: 'poyraz', suit: { shell: 0xdcefff, ember: 0x5f9fe0, gold: 0x9fe8ff, white: 0xffffff, wine: 0x2a4f8c }, dark: 0x141c30, mid: 0x31476e, light: 0x8fe4ff, tall: 1.08, broad: 1.04, jet: 'aqua',
    tails: [-2, -1, 0, 1, 2].map((i) => ({
      at: [i * 0.115, -0.02 - Math.abs(i) * 0.03, 0] as const, length: 1.75 - Math.abs(i) * 0.12 + (i % 2 ? 0.22 : 0), width: 0.088, drift: [i * 0.16, 0.16] as const, wave: [0.1, 6.4, 8.5] as const, cut: 'cape' as const,
      colors: ['wine', 'ember', 'ember', 'shell'] as const,
    })),
  },
  // The warm south-west storm: broad, an old diver's helmet, ropes with weights.
  lodos: {
    id: 'lodos', suit: { shell: 0x20407e, ember: 0x14264e, gold: 0xe8a838, white: 0xf2dca8, wine: 0x7a4a14 }, dark: 0x0e1322, mid: 0x2b3450, light: 0xffc04a, tall: 0.98, broad: 1.26, jet: 'solar',
    tails: [
      { at: [-0.2, 0.02, 0.04], length: 1.9, width: 0.036, drift: [-0.42, 0.2], wave: [0.16, 7, 9], cut: 'rope', colors: ['white', 'white', 'white', 'gold'] },
      { at: [0, 0.05, 0.06], length: 2.3, width: 0.04, drift: [0.05, 0.42], wave: [0.18, 6, 8], cut: 'rope', colors: ['gold', 'white', 'white', 'gold'] },
      { at: [0.2, 0.02, 0.04], length: 1.7, width: 0.036, drift: [0.46, 0.12], wave: [0.16, 7.5, 10], cut: 'rope', colors: ['white', 'white', 'white', 'gold'] },
    ],
  },
  // The cold north-west wind: black, a horned mask with red eyes, two very long blades of cloth.
  karayel: {
    id: 'karayel', suit: { shell: 0x23222e, ember: 0xc01430, gold: 0xff3346, white: 0x565468, wine: 0x4a0a18 }, dark: 0x0a0a10, mid: 0x1c1c28, light: 0xff2a44, tall: 1.02, broad: 0.94, jet: 'crimson',
    tails: [
      { at: [-0.05, 0.04, 0], length: 3.5, width: 0.062, drift: [-0.62, 0.52], wave: [0.2, 10, 13], cut: 'blade', colors: ['ember', 'gold', 'ember', 'gold'] },
      { at: [0.05, 0.04, 0], length: 3.1, width: 0.062, drift: [0.58, 0.3], wave: [0.2, 11, 14], cut: 'blade', colors: ['ember', 'ember', 'gold', 'gold'] },
    ],
  },
  // The summer wind of İzmir: a pilot with goggles and a sun on the back, a kite's tail with small flags.
  imbat: {
    id: 'imbat', suit: { shell: 0xff9a1e, ember: 0xe0561a, gold: 0xffd84a, white: 0xfff2d2, wine: 0x7a2f1a }, dark: 0x2a1a18, mid: 0x5a3626, light: 0xffe27a, tall: 0.94, broad: 1.0, jet: 'solar',
    tails: [
      { at: [-0.06, 0, 0], length: 2.9, width: 0.15, drift: [-0.4, 0.5], wave: [0.18, 7.5, 9.5], cut: 'kite', colors: ['gold', 'ember', 'white', 'shell'] },
      { at: [0.1, 0, 0], length: 1.9, width: 0.12, drift: [0.44, 0.16], wave: [0.15, 8.5, 11], cut: 'kite', colors: ['white', 'shell', 'gold', 'ember'] },
    ],
  },
};
