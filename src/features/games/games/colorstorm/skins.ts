/** Packs, backs and skies of "Renk Fırtınası". Pure data: the table, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

/** The four elements in every pack, in this order: fire, sea, forest, sun. */
export interface PackLook {
  /** Colour of a card, light and deep, per element. */ tone: readonly (readonly [string, string])[];
  /** The number and signs, and their outline. */ ink: string; edge: string;
  /** Rim of the card, and the ground of the storms. */ rim: string; dark: readonly [string, string];
  /** `paper` = pale card with coloured ink. */ paper?: boolean; metal?: boolean;
}
const FULL = [['#FF6A4D', '#D8203A'], ['#3FA9FF', '#1554CE'], ['#4FD27A', '#0C8548'], ['#FFD84A', '#F09A0C']] as const;
export const PACKS: Readonly<Record<string, PackLook>> = {
  bold: { tone: FULL, ink: '#FFFFFF', edge: '#1A1430', rim: '#FFFFFF', dark: ['#3A3560', '#14102C'] },
  paper: { tone: [['#D8203A', '#B01230'], ['#1C62D8', '#1246A6'], ['#0E8A4C', '#086236'], ['#D07E00', '#A85F00']], ink: '#FFFFFF', edge: '#FFFDF6', rim: '#E6DCC6', dark: ['#4A4468', '#2A2448'], paper: true },
  night: { tone: [['#8E1F3C', '#4A0E24'], ['#1C4C9C', '#0C2450'], ['#1A6E4A', '#0A3424'], ['#94690E', '#4E3404']], ink: '#FFFFFF', edge: '#06040E', rim: '#2A2444', dark: ['#2A2444', '#0A0818'] },
  // From the store (docs/GAME-STORE.md).
  candy: { tone: [['#FF9DB8', '#F0527E'], ['#9AD8FF', '#4A9EEC'], ['#A8F0C0', '#3EC084'], ['#FFEFA0', '#F8BE42']], ink: '#FFFFFF', edge: '#7A3A6A', rim: '#FFF4FA', dark: ['#B07CE0', '#7A4AB8'] },
  gems: { tone: [['#FF4A6E', '#7E0626'], ['#48C8FF', '#04338C'], ['#3AF0A0', '#03603E'], ['#FFE16A', '#B06400']], ink: '#FFFFFF', edge: '#0A0618', rim: '#DCE6FF', dark: ['#6A5AC8', '#1A1048'], metal: true },
  neon: { tone: [['#2A0A1C', '#14040E'], ['#06203A', '#030E1C'], ['#06281C', '#03140E'], ['#2C2204', '#161002']], ink: '#FFFFFF', edge: '#000000', rim: '#0A0814', dark: ['#1C1440', '#080414'] },
  gold: { tone: [['#C81E3C', '#7A0A20'], ['#1A56C0', '#0A2A70'], ['#0E8450', '#044A2C'], ['#E8A414', '#9A6200']], ink: '#FFE9A8', edge: '#3A2404', rim: '#F2C64A', dark: ['#3A2A10', '#140E04'], metal: true },
};
/** The light of an element on the table, the same for every pack: signs in the neon pack, the glow, the ring. */
export const GLOW = ['#FF5A4A', '#3FA9FF', '#3FDC84', '#FFCB2E'] as const;

export interface CoverLook { a: string; b: string; c: string; art: 'storm' | 'wave' | 'sun' | 'aurora' | 'dragon' | 'rose' | 'cosmos' }
export const COVERS: Readonly<Record<string, CoverLook>> = {
  storm: { a: '#1B1642', b: '#FFC21F', c: '#6A4AE0', art: 'storm' },
  wave: { a: '#0B4A7A', b: '#BFF0FF', c: '#1C8CC8', art: 'wave' },
  sun: { a: '#C8431E', b: '#FFE08A', c: '#F28A2A', art: 'sun' },
  aurora: { a: '#06182E', b: '#5CF0C0', c: '#8A5CF0', art: 'aurora' },
  rose: { a: '#5A1038', b: '#FFC4DA', c: '#E84A8A', art: 'rose' },
  dragon: { a: '#5E0E14', b: '#FFCB4A', c: '#C8281E', art: 'dragon' },
  cosmos: { a: '#0A0620', b: '#FFFFFF', c: '#A84AF0', art: 'cosmos' },
};

export interface Weather { sky: readonly [string, string, string]; hill: readonly [string, string]; table: readonly [string, string]; rim: string; cloud: string; art: 'hills' | 'lighthouse' | 'towers' | 'aurora' | 'volcano' | 'islands' }
export const WEATHERS: Readonly<Record<string, Weather>> = {
  storm: { sky: ['#0B1430', '#25346E', '#6B5AA8'], hill: ['#16224A', '#0E1734'], table: ['#22346A', '#121D42'], rim: '#6F86D6', cloud: '#8E9CDC', art: 'hills' },
  sea: { sky: ['#06283C', '#12607C', '#5CC0B8'], hill: ['#0C3E54', '#072A3C'], table: ['#125068', '#08303F'], rim: '#6FDCD0', cloud: '#A8ECE4', art: 'lighthouse' },
  city: { sky: ['#1A0B34', '#5A1E62', '#F0785A'], hill: ['#2A1246', '#1A0A30'], table: ['#4A1E5A', '#260F38'], rim: '#FF9C7A', cloud: '#F0A8C0', art: 'towers' },
  aurora: { sky: ['#030F1E', '#0C3A4A', '#3AD8A0'], hill: ['#DCEEF8', '#8FB6D0'], table: ['#1A4A5E', '#0A2838'], rim: '#7CF5CC', cloud: '#8A7CF0', art: 'aurora' },
  volcano: { sky: ['#160606', '#5A1410', '#FF7A2A'], hill: ['#2C0E0C', '#160706'], table: ['#4A1A14', '#240C0A'], rim: '#FF9A4A', cloud: '#A85A4A', art: 'volcano' },
  skyland: { sky: ['#4A8CE8', '#9CD0FF', '#FFE8D0'], hill: ['#5CB86A', '#8A6A4A'], table: ['#3A78C8', '#2450A0'], rim: '#FFFFFF', cloud: '#FFFFFF', art: 'islands' },
};
