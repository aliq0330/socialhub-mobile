/** Papers and pens of name city animal. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

/** Painted paper (picture content, not interface colours). */
export const PAPERS: Readonly<Record<string, { sheet: string; line: string; margin: string; hole: string }>> = {
  lined: { sheet: '#FFFDF5', line: '#9DBBE0', margin: '#E0525E', hole: '#D9CFB4' },
  grid: { sheet: '#FCFEFF', line: '#A9CDE6', margin: '#E0525E', hole: '#D5DEE4' },
  kraft: { sheet: '#EAD6AE', line: '#C2A56F', margin: '#A9583A', hole: '#C9AE7B' },
  // From the store (docs/GAME-STORE.md).
  mint: { sheet: '#EAF9F0', line: '#8CCDB0', margin: '#E0525E', hole: '#BFE0D0' },
  rose: { sheet: '#FFF0F3', line: '#EFAFC2', margin: '#B8406A', hole: '#F0CFD8' },
  sky: { sheet: '#EEF6FF', line: '#8FB8EA', margin: '#E08A2E', hole: '#C8DBF2' },
  parchment: { sheet: '#F3E2BC', line: '#B89358', margin: '#8C2F1E', hole: '#CDB27E' },
  gold: { sheet: '#FFF7DC', line: '#E0BC52', margin: '#B8860B', hole: '#EBD591' },
};
export const INKS: Readonly<Record<string, string>> = { blue: '#1F47B8', black: '#1C1F26', green: '#146B3A', purple: '#6A2BA6', teal: '#0B6464', pink: '#A8175E', orange: '#9A3F00', galaxy: '#3A1E9E', gold: '#6E4E00' };
