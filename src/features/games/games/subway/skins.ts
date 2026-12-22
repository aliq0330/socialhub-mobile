/** Suit of the rider and light of the board (docs/GAME-STORE.md). Pure data. */

/** Main colour, its shade, the trim; light and dark parts of the armour. */
export interface Suit { shell: number; ember: number; gold: number; white: number; wine: number }
export const SUITS: Readonly<Record<string, Suit>> = {
  lark: { shell: 0xff5416, ember: 0xe52a08, gold: 0xffae30, white: 0xfff4de, wine: 0x92231e },
  mint: { shell: 0x2fd6a0, ember: 0x0f9a72, gold: 0xe8ff7a, white: 0xf2fff8, wine: 0x0c5a48 },
  cherry: { shell: 0xff3f7f, ember: 0xc4124f, gold: 0xffd0e0, white: 0xfff2f6, wine: 0x6e0c34 },
  cobalt: { shell: 0x2f6bff, ember: 0x1538b8, gold: 0x7adcff, white: 0xeef4ff, wine: 0x101f66 },
  violet: { shell: 0x9a4cff, ember: 0x5a1fc0, gold: 0xffd23f, white: 0xf6eeff, wine: 0x33107a },
  shadow: { shell: 0x2c3140, ember: 0x14171f, gold: 0xff3a4c, white: 0x8792a8, wine: 0x4a0f18 },
  gold: { shell: 0xf5b82e, ember: 0xb87a10, gold: 0xfff0b0, white: 0xfffaea, wine: 0x6a3d06 },
};
/** Light of the trail behind the board, linear r, g, b (above 1 glows), and the jets' lamp. */
export const JETS: Readonly<Record<string, { trail: readonly [number, number, number]; lamp: number }>> = {
  aqua: { trail: [0.009, 3.9, 5.4], lamp: 0x19eaff },
  lime: { trail: [1.5, 5.0, 0.25], lamp: 0xa6ff2e },
  magenta: { trail: [5.2, 0.35, 3.8], lamp: 0xff3ad0 },
  solar: { trail: [5.6, 2.1, 0.12], lamp: 0xffa52e },
  crimson: { trail: [5.6, 0.3, 0.35], lamp: 0xff3040 },
  royal: { trail: [2.2, 0.7, 5.8], lamp: 0x8a4cff },
};
export interface RiderStyle { suit: string; jet: string }
export const PLAIN_RIDER: RiderStyle = { suit: 'lark', jet: 'aqua' };
