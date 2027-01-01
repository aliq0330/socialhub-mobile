/** Tiles, racks and themes of the okey table (docs/GAME-STORE.md). Pure data: the table and the store's pictures read it. */
import { CLOTHS, themeOf, type OkeyTheme, type RackLook } from './themes.ts';

export { CLOTHS, themeOf };
export type { OkeyTheme, RackLook };

/** Tile bodies. The faces stay light: all four inks must be read at a glance. `back` null = the colour of the theme. */
export interface TileLook { face: string; faceMid: string; faceLow: string; back: readonly [string, string] | null; backLine: string; edgeDark: string }
export const TILE_LOOKS: Readonly<Record<string, TileLook>> = {
  ivory: { face: '#FFFFFF', faceMid: '#FBF7EC', faceLow: '#EFE7D4', back: null, backLine: '#D9B36C', edgeDark: '#C9B88F' },
  snow: { face: '#FFFFFF', faceMid: '#F6F9FF', faceLow: '#DFE8F6', back: ['#8FB3E8', '#3E5E92'], backLine: '#E6EFFF', edgeDark: '#A9B6CC' },
  mint: { face: '#F8FFFB', faceMid: '#E8F9EF', faceLow: '#CDEBD9', back: ['#3FAE84', '#1D6A4C'], backLine: '#CFF5E2', edgeDark: '#8CC4A8' },
  rose: { face: '#FFFAFB', faceMid: '#FFEDF0', faceLow: '#F9D2DA', back: ['#DB6189', '#8E2C4E'], backLine: '#FFD6E2', edgeDark: '#DDA0B0' },
  night: { face: '#F7F5FD', faceMid: '#E9E4F7', faceLow: '#D0C7EA', back: ['#3D3470', '#1B1638'], backLine: '#9C8FE0', edgeDark: '#8F84BC' },
  gold: { face: '#FFFCEF', faceMid: '#FFF3CC', faceLow: '#F2DA90', back: ['#F0BE4A', '#9C6C12'], backLine: '#FFF0C0', edgeDark: '#CFA146' },
};
const rack = (body: RackLook['body'], ring: string, well: RackLook['well'], lip: RackLook['lip']): RackLook => ({ body, ring, shine: 'rgba(255,255,255,0.4)', well, lip });
/** Racks worn instead of the one that comes with the theme. */
export const RACKS: Readonly<Record<string, RackLook>> = {
  cherry: rack(['#E0485C', '#A92340', '#6B1027'], '#FFC2C8', ['#2C0610', '#54101F'], ['#FFE3E4', '#F08C98', '#A83A4A']),
  ebony: rack(['#4A4C55', '#24262C', '#0C0D10'], '#B9BECB', ['#050506', '#1A1B20'], ['#FFFFFF', '#B9BECB', '#6B7080']),
  turquoise: rack(['#5FE0D6', '#1FA39C', '#0B6460'], '#D8FFF9', ['#053532', '#0E5A55'], ['#F0FFFD', '#8EEBE2', '#2E9C94']),
  violet: rack(['#C9A3FF', '#8A55DE', '#5427A0'], '#F0E2FF', ['#200A44', '#3E1A78'], ['#FFFFFF', '#D9C0FF', '#9468D8']),
  gold: rack(['#FFF0B0', '#F0BE3A', '#A87A14'], '#FFF8DC', ['#4A3406', '#7A560A'], ['#FFFFFF', '#FFE48C', '#C79320']),
};
