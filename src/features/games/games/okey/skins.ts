/** Tiles, racks and cloth of the okey table (docs/GAME-STORE.md). Pure data: the flat table, the 3D table and the store's pictures read it. */

/** Tile bodies. The faces stay light: all four inks must be read at a glance. */
export const TILE_LOOKS: Readonly<Record<string, { face: string; faceLow: string; back: string; backLine: string; edgeDark: string }>> = {
  ivory: { face: '#FDF9F0', faceLow: '#EFE6D0', back: '#1F6A78', backLine: '#D6AC60', edgeDark: '#BCAA80' },
  snow: { face: '#FFFFFF', faceLow: '#EDF1F7', back: '#5C7FB8', backLine: '#3E5E92', edgeDark: '#A9B6CC' },
  mint: { face: '#F0FBF4', faceLow: '#D6F0E0', back: '#2E8F6A', backLine: '#1D6A4C', edgeDark: '#8CC4A8' },
  rose: { face: '#FFF5F6', faceLow: '#FBDDE3', back: '#C04A70', backLine: '#8E2C4E', edgeDark: '#DDA0B0' },
  night: { face: '#F1EEFA', faceLow: '#D9D2EE', back: '#2A2350', backLine: '#6A5CC0', edgeDark: '#8F84BC' },
  gold: { face: '#FFF8E0', faceLow: '#F7E3A4', back: '#D9A02B', backLine: '#8E6210', edgeDark: '#CFA146' },
};
/** Colours of the rack: the flat rack lays them over the grain of its wood, in 3D `tint` is the lacquer (white = the bare dark oak). */
export const RACKS: Readonly<Record<string, { woodTop: string; woodMid: string; woodBottom: string; well: string; tint: string }>> = {
  oak: { woodTop: '#7A4420', woodMid: '#5A3016', woodBottom: '#3A1D0C', well: '#2A1407', tint: '#FFFFFF' },
  cherry: { woodTop: '#B4503C', woodMid: '#93382A', woodBottom: '#6A231A', well: '#4A150E', tint: '#9A3524' },
  ebony: { woodTop: '#5A4A42', woodMid: '#3E322C', woodBottom: '#261D19', well: '#17100D', tint: '#3A2C26' },
  turquoise: { woodTop: '#2FB0A8', woodMid: '#1C8A86', woodBottom: '#0F6060', well: '#0A4444', tint: '#1FA39B' },
  violet: { woodTop: '#8C5AD0', woodMid: '#6A3CAE', woodBottom: '#47237E', well: '#2E1458', tint: '#7A48C4' },
  gold: { woodTop: '#FFDF7A', woodMid: '#E8B62C', woodBottom: '#A87A14', well: '#7A560A', tint: '#F0B51E' },
};
/** The cloth. `blue` is the table as it comes, a deep petrol; `b` is the colour of the cloth, `a` its dark edge, `tint` what the store shows of the others. */
export const CLOTHS: Readonly<Record<string, { a: string; b: string; tint: string | null }>> = {
  blue: { a: '#0A2E3C', b: '#17607A', tint: null },
  green: { a: '#0C3A24', b: '#145C38', tint: '#1C7A4A' },
  burgundy: { a: '#3E0C1C', b: '#661630', tint: '#8E2242' },
  violet: { a: '#28124A', b: '#432074', tint: '#5E30A0' },
  black: { a: '#15161B', b: '#24262E', tint: '#33363F' },
  gold: { a: '#5A3E0A', b: '#8A6216', tint: '#B8861F' },
};
export type TileLook = (typeof TILE_LOOKS)[string];
export type RackLook = (typeof RACKS)[string];
