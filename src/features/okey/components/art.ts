import type { Color } from '../engine/tiles.ts';

/**
 * Game art colours of the Okey table: tile ivory, the four tile inks, rack wood, table felt. These are illustration colours of the
 * game's own artwork (like the 3D scene colours of the world module), not interface colours: buttons, sheets, lists and text around the
 * table still use the theme (RULES.md C.10).
 */
export const TILE_INK: Record<Color, string> = { 0: '#C62F2A', 1: '#202026', 2: '#1B5FB4', 3: '#E19A00' };
export const TILE = {
  face: '#F6F0E1',
  faceLow: '#E9DFC6',
  edge: '#CFC09B',
  edgeDark: '#B3A47C',
  back: '#D9C79B',
  backLine: '#B9A678',
  shadow: '#000000',
  select: '#FFD54A',
  wild: '#C62F2A',
};
export const RACK_ART = { woodTop: '#C98E3C', woodMid: '#B07328', woodBottom: '#8A5518', well: '#6B4210', lip: '#E7B766', cap: '#9AA3AD', capDark: '#5E666F' };
/** The felt is blue; everything around and over the table is the coffeehouse: walnut, brass edges, ivory text (the okey look, look.ts). */
export const TABLE_ART = { feltA: '#0F2A45', feltB: '#143658', grid: 'rgba(255,255,255,0.05)', rim: '#4A2C10', bgA: '#3E2714', bgB: '#22140B', plate: 'rgba(34,20,11,0.86)', plateEdge: 'rgba(231,183,102,0.36)', turn: '#FFD54A', hurry: '#F0605A', text: '#F8F1E0', textDim: '#DCC49A', bg: '#22140B', badge: 'rgba(34,20,11,0.78)' };
export const MELD_OWNER: readonly string[] = ['#46B38A', '#E0A23B', '#5B8FE0', '#D96AA7'];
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
