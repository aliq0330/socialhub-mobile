/** The colours of the hair (pure): what it is at the root and at the tips. All hair shares one grey picture of strands (`tools/avatars/hair/`), so every style takes every colour. */
export const HAIR_COLORS = {
  black: ['#17130f', '#2a221d'],
  espresso: ['#251812', '#46301f'],
  brown: ['#37261b', '#664930'],
  chestnut: ['#3e241a', '#784a35'],
  caramel: ['#4d3522', '#a27c50'],
  honey: ['#6c5030', '#c39f66'],
  blonde: ['#a37c44', '#ecd08f'],
  platinum: ['#b9a98a', '#f3ead6'],
  copper: ['#66321f', '#b56a42'],
  red: ['#4a1214', '#96302f'],
  silver: ['#6f7278', '#cfd3d8'],
  rose: ['#8a4552', '#eaa3ae'],
  lilac: ['#5b4a86', '#b8a0e0'],
  blue: ['#17305e', '#4a86cf'],
  ombre: ['#35211a', '#d99a78'],
} as const satisfies Readonly<Record<string, readonly [root: string, tip: string]>>;
export type HairColorId = keyof typeof HAIR_COLORS;
export const HAIR_COLOR_IDS = Object.keys(HAIR_COLORS) as HairColorId[];

export function isHairColor(v: unknown): v is HairColorId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(HAIR_COLORS, v);
}

/** The brows go with the hair unless they have a colour of their own: a little darker and duller than its root. */
export const HAIR_BROWS: Readonly<Record<HairColorId, string>> = {
  black: '#1c1714',
  espresso: '#2c1f17',
  brown: '#4a3122',
  chestnut: '#56301f',
  caramel: '#6a4a2e',
  honey: '#8a6a42',
  blonde: '#a98a5c',
  platinum: '#b3a284',
  copper: '#8a4322',
  red: '#6e2320',
  silver: '#77777a',
  rose: '#8f5a58',
  lilac: '#6c5a80',
  blue: '#33415f',
  ombre: '#3b2a20',
};
