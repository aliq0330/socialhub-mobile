/** Tiles, racks and cloth of the okey table (docs/GAME-STORE.md). Pure data: the flat table, the 3D table and the store's pictures read it. */

/** Tile bodies. The faces stay light: all four inks must be read at a glance. */
export const TILE_LOOKS: Readonly<Record<string, { face: string; faceLow: string; back: string; backLine: string; edgeDark: string }>> = {
  ivory: { face: '#F6F0E1', faceLow: '#E9DFC6', back: '#D9C79B', backLine: '#B9A678', edgeDark: '#B3A47C' },
  snow: { face: '#FFFFFF', faceLow: '#EDF1F7', back: '#5C7FB8', backLine: '#3E5E92', edgeDark: '#A9B6CC' },
  mint: { face: '#F0FBF4', faceLow: '#D6F0E0', back: '#2E8F6A', backLine: '#1D6A4C', edgeDark: '#8CC4A8' },
  rose: { face: '#FFF5F6', faceLow: '#FBDDE3', back: '#C04A70', backLine: '#8E2C4E', edgeDark: '#DDA0B0' },
  night: { face: '#F1EEFA', faceLow: '#D9D2EE', back: '#2A2350', backLine: '#6A5CC0', edgeDark: '#8F84BC' },
  gold: { face: '#FFF8E0', faceLow: '#F7E3A4', back: '#D9A02B', backLine: '#8E6210', edgeDark: '#CFA146' },
};
/** Colours of the flat rack and of the lacquer over the wood's grain in 3D (white = the bare wood). */
export const RACKS: Readonly<Record<string, { woodTop: string; woodMid: string; woodBottom: string; well: string; tint: string }>> = {
  oak: { woodTop: '#C98E3C', woodMid: '#B07328', woodBottom: '#8A5518', well: '#6B4210', tint: '#FFFFFF' },
  cherry: { woodTop: '#B4503C', woodMid: '#93382A', woodBottom: '#6A231A', well: '#4A150E', tint: '#9A3524' },
  ebony: { woodTop: '#5A4A42', woodMid: '#3E322C', woodBottom: '#261D19', well: '#17100D', tint: '#3A2C26' },
  turquoise: { woodTop: '#2FB0A8', woodMid: '#1C8A86', woodBottom: '#0F6060', well: '#0A4444', tint: '#1FA39B' },
  violet: { woodTop: '#8C5AD0', woodMid: '#6A3CAE', woodBottom: '#47237E', well: '#2E1458', tint: '#7A48C4' },
  gold: { woodTop: '#FFDF7A', woodMid: '#E8B62C', woodBottom: '#A87A14', well: '#7A560A', tint: '#F0B51E' },
};
/** The cloth; `blue` is the table as it came (its picture), the others colour it. */
export const CLOTHS: Readonly<Record<string, { a: string; b: string; tint: string | null }>> = {
  blue: { a: '#0F2A45', b: '#143658', tint: null },
  green: { a: '#0C3A24', b: '#145C38', tint: '#1C7A4A' },
  burgundy: { a: '#3E0C1C', b: '#661630', tint: '#8E2242' },
  violet: { a: '#28124A', b: '#432074', tint: '#5E30A0' },
  black: { a: '#15161B', b: '#24262E', tint: '#33363F' },
  gold: { a: '#5A3E0A', b: '#8A6216', tint: '#B8861F' },
};
export type TileLook = (typeof TILE_LOOKS)[string];
export type RackLook = (typeof RACKS)[string];
