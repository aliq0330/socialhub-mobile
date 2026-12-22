/** Papers and easels of the drawing game. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

/** Colour of the sheet and of what is printed on it. */
export const SHEETS: Readonly<Record<string, { sheet: string; print: string }>> = {
  white: { sheet: '#FFFFFF', print: '#FFFFFF' },
  dots: { sheet: '#FFFEFA', print: '#B9B2D9' },
  grid: { sheet: '#FCFDFF', print: '#A9C6EC' },
  kraft: { sheet: '#E9D3AE', print: '#B58F5A' },
  // From the store (docs/GAME-STORE.md).
  stars: { sheet: '#FFFDF6', print: '#F2C24D' },
  music: { sheet: '#FFFEFB', print: '#9AA6C4' },
  comic: { sheet: '#FFFBEA', print: '#F59AB5' },
  hearts: { sheet: '#FFF6F8', print: '#F7A8BE' },
  royal: { sheet: '#FFF9E6', print: '#D9A93C' },
};
/** Wood (or lacquer) of the easel, with its lighter and darker edge. */
export const EASELS: Readonly<Record<string, { wood: string; light: string; dark: string }>> = {
  oak: { wood: '#C98F54', light: '#E0B27A', dark: '#8A5A2C' },
  // From the store (docs/GAME-STORE.md).
  ebony: { wood: '#3A302B', light: '#5C4D45', dark: '#1C1613' },
  mint: { wood: '#5CC4A0', light: '#9BE6CC', dark: '#2C8064' },
  rose: { wood: '#E888A8', light: '#FFC2D4', dark: '#A84A6C' },
  neon: { wood: '#5A3CF0', light: '#35E0F0', dark: '#2A1690' },
  gold: { wood: '#E0B24A', light: '#FFE9A8', dark: '#9A7018' },
};
