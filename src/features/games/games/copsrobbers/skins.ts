/** Goods of Hırsız Polis: jersey, cap, sack, smoke, whistle and ring. Pure data: scene, store pictures and tests read the same tables (docs/GAME-STORE.md). */
/** The thief's stripes: dark, light. Everybody sees everybody's. */
export const JERSEYS: Readonly<Record<string, readonly [string, string]>> = {
  classic: ['#15151B', '#EDE6D8'], cherry: ['#A5161F', '#FFF1E4'], bee: ['#1C1A17', '#FFC21E'], ocean: ['#123B7A', '#DCF1FF'], mint: ['#0E5C4C', '#D6FFE9'], candy: ['#D81F7A', '#FFE0F0'], royal: ['#3B1673', '#F2B632'],
};
/** The policeman's cap and shirt: cloth, band, metal. */
export const CAPS: Readonly<Record<string, readonly [string, string, string]>> = {
  navy: ['#16264D', '#0D0E14', '#F2B632'], white: ['#F1F1EC', '#16264D', '#F2B632'], forest: ['#1D4632', '#10130F', '#E8C870'], crimson: ['#7E1522', '#140A0C', '#F2C14A'], sky: ['#3D86CF', '#122036', '#FFFFFF'], black: ['#1B1B21', '#3A3A45', '#D5DCE6'],
};
/** The sack: cloth, rope, sign. */
export const SACKS: Readonly<Record<string, readonly [string, string, string]>> = {
  jute: ['#C6A06A', '#5B3A20', '#5B3A20'], velvet: ['#8E1630', '#F2B632', '#F2B632'], night: ['#23264F', '#8FA6FF', '#F4F0FF'], patch: ['#4F8F6B', '#F3E2B8', '#FFE28A'], gold: ['#E2A52A', '#7A4310', '#7A4310'], pink: ['#F18DB4', '#FFFFFF', '#FFFFFF'],
};
/** Smoke of a thief. */
export const SMOKES: Readonly<Record<string, readonly [string, string]>> = {
  grey: ['#B9BEC8', '#F0F2F6'], violet: ['#8A4DFF', '#E3CFFF'], toxic: ['#5BC72C', '#E6FFC4'], rose: ['#FF5D9E', '#FFE0EC'], fire: ['#FF7A1E', '#FFE6A8'], sea: ['#18A8C8', '#CFF8FF'],
};
/** The ring of a policeman's whistle over the ground; two colours that follow each other. */
export const WAVES: Readonly<Record<string, readonly [string, string]>> = {
  siren: ['#3D7BFF', '#FF3B4E'], gold: ['#FFC533', '#FFF3C8'], lime: ['#9CFF2E', '#F2FFD0'], violet: ['#A64CFF', '#FFD0FF'], ice: ['#37D3FF', '#FFFFFF'], sunset: ['#FF7A2A', '#FF3FA0'],
};
/** The ring under my own figure; null = the colour of my side. */
export const RINGS: Readonly<Record<string, string | null>> = { side: null, white: '#FFFFFF', lime: '#B9FF3C', cyan: '#35F0FF', gold: '#FFD23F', rose: '#FF6FB0' };

/** Thieves, police: names, maps, rings, sparks. */
export const SIDES = ['#FF9A2E', '#3D86FF'] as const;
/** Lighter, for words on a dark ground. */
export const SIDE_INK = ['#FFC27A', '#9CC6FF'] as const;
export const pick = <T,>(table: Readonly<Record<string, T>>, key: unknown): T => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key) ? table[key]! : Object.values(table)[0]!);

/** What the other phones must know about my look. */
export const lookOf = (jersey: unknown, cap: unknown, sack: unknown, smoke: unknown, wave: unknown): string => [jersey, cap, sack, smoke, wave].map(String).join(',');
export interface Worn { jersey: readonly [string, string]; cap: readonly [string, string, string]; sack: readonly [string, string, string]; smoke: readonly [string, string]; wave: readonly [string, string] }
export function readLook(look: string | undefined): Worn {
  const [a, b, c, d, e] = (look ?? '').split(',');
  return { jersey: pick(JERSEYS, a), cap: pick(CAPS, b), sack: pick(SACKS, c), smoke: pick(SMOKES, d), wave: pick(WAVES, e) };
}
