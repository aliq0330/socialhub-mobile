import type { Color } from '../engine/tiles.ts';

/**
 * Game art colours of the Okey table: tile ivory, the four tile inks, rack wood, table felt. These are illustration colours of the
 * game's own artwork (like the 3D scene colours of the world module), not interface colours: buttons, sheets, lists and text around the
 * table still use the theme (RULES.md C.10).
 */
export const TILE_INK: Record<Color, string> = { 0: '#CE2B26', 1: '#1E1E26', 2: '#1A62BE', 3: '#DE8A00' };
export const TILE = {
  face: '#FDF9F0',
  faceLow: '#EFE6D0',
  edge: '#CFC09B',
  edgeDark: '#BCAA80',
  back: '#1F6A78',
  backLine: '#D6AC60',
  shadow: '#000000',
  select: '#FFD54A',
  /** The real okey is a golden tile. */
  goldA: '#FFF0BE',
  goldB: '#EFC76C',
  goldEdge: '#B98A34',
  islek: '#E5252A',
};
/** The rack: dark oak shelves, brass lips and caps. */
export const RACK_ART = {
  brass: ['#F3CF92', '#C08A45', '#7A4B1C'] as const,
  cap: ['#8A6426', '#F2D28C', '#B98A3E', '#6D4C19'] as const,
  shelf: ['rgba(20,8,2,0.62)', 'rgba(60,30,10,0.12)', 'rgba(255,210,140,0.07)', 'rgba(20,8,2,0.4)'] as const,
  place: 'rgba(18,7,1,0.2)',
  ready: '#6FE0A0',
};
/** The cloth lies in a frame of dark oak; everything over the table is the coffeehouse: walnut, brass edges, ivory text (the okey look, look.ts). */
export const TABLE_ART = {
  rim: '#4A2C10', brass: '#D9A95A', light: '#7ED8DC', stitch: '#CDEDEE',
  field: 'rgba(3,22,32,0.34)', fieldEdge: 'rgba(217,169,90,0.5)', gridLine: 'rgba(217,240,240,0.1)',
  bgA: '#3E2714', bgB: '#22140B', bg: '#22140B',
  plate: 'rgba(24,13,7,0.82)', plateEdge: 'rgba(231,183,102,0.42)',
  turn: '#FFD54A', hurry: '#F0605A', text: '#F8F1E0', textDim: '#E3CDA4', label: '#E4F3F3',
  gold: '#E7B766', goldHi: '#FFDF8F', goldLow: '#E3A83F', goldEdge: '#FFF0C0', onGold: '#2A1606', accent: '#F0CB8A',
  button: ['#4A2F18', '#33200F'] as const, buttonEdge: 'rgba(231,183,102,0.5)',
  fit: '#6FE0A0', fitFill: 'rgba(111,224,160,0.42)', drop: '#FFD97A', dropFill: 'rgba(255,217,122,0.13)', dropText: '#FFE7A8',
  pile: 'rgba(24,13,7,0.88)', bar: 'rgba(24,13,7,0.88)', field101: 'rgba(3,20,30,0.56)',
  /** The points over my rack (fill, edge): collecting, enough to open, what I still hold. */
  points: { collect: ['#1C5E94', '#A9D4F5'], ready: ['#2F7F4A', '#8FE0A8'], held: ['#A92E2A', '#F3B0A8'] } as const,
};
/** Colour of a player's groups on the cloth and of the dot beside the name, by seat. */
export const MELD_OWNER: readonly string[] = ['#58D3B4', '#E9A64A', '#B98AE8', '#6FB0F2'];
/** The score board: a kahvehane score card (ivory paper with ruled lines and pen ink) in a wooden frame, laid over the table. */
export const SCORE_ART = {
  frame: '#7A4A1E',
  frameLight: '#A8743A',
  frameDark: '#4A2C10',
  paper: '#F4ECD8',
  paperNow: '#FBE7A6',
  line: '#D9CBA8',
  ink: '#22324A',
  inkDim: '#7D7461',
  inkRed: '#B3261E',
  title: '#F6E7C6',
  dim: 'rgba(6,4,2,0.55)',
  shadow: '#000000',
};
