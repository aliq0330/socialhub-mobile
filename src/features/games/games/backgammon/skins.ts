/** Boards and men of backgammon. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const BOARDS: Readonly<Record<string, { floor: string; frame: string; a: string; b: string; pearl: string; tray: string }>> = {
  walnut: { floor: '#C79A66', frame: '#A8673C', a: '#7E2A25', b: '#F0DDB8', pearl: '#F4E9D2', tray: '#5A1E22' },
  sedef: { floor: '#3A2723', frame: '#6E4029', a: '#2F9C92', b: '#E9DDC8', pearl: '#D9F3EC', tray: '#1E4B49' },
  felt: { floor: '#23634A', frame: '#8F5631', a: '#D9B25A', b: '#F1EAD6', pearl: '#F1EAD6', tray: '#173F30' },
  // From the store (docs/GAME-STORE.md).
  lapis: { floor: '#1E3F7A', frame: '#8C6A3A', a: '#E7C15A', b: '#EAF1FB', pearl: '#F6E3A8', tray: '#12284F' },
  rose: { floor: '#F0CDD0', frame: '#9A4F5E', a: '#A8324F', b: '#FFF6F2', pearl: '#FFE9E4', tray: '#6E2438' },
  jade: { floor: '#CFE8D6', frame: '#2F6B4E', a: '#14694A', b: '#FBF6E4', pearl: '#F2E3B0', tray: '#0D3F2D' },
  ebony: { floor: '#2B2622', frame: '#3A322C', a: '#C8432E', b: '#D8CDB8', pearl: '#D9A441', tray: '#15110E' },
  royal: { floor: '#3B1E63', frame: '#C99A3C', a: '#F2C94C', b: '#E9DCFA', pearl: '#FFE9A8', tray: '#220F3D' },
};
/** Men of the first and the second player. */
export const MEN_INKS: Readonly<Record<string, readonly [string, string]>> = {
  ivory: ['#E2CDA0', '#3A2A26'], amber: ['#FFC766', '#8E1F1F'], sea: ['#EFF7F4', '#0F7F7A'],
  // From the store (docs/GAME-STORE.md).
  ruby: ['#FFE6DC', '#C2173C'], jade: ['#F3F6E4', '#157A50'], obsidian: ['#C9CED8', '#17181F'], gold: ['#FFD76A', '#5A2A8C'],
};
