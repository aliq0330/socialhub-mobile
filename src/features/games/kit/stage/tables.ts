/** The table under a 3D board game (`table`): which picture it wears and its tint. Pure data (docs/GAME-STORE.md). */
/** `felt` has no picture, only the weave: the velvet's own red would turn a green or blue tint black. */
export type TableBase = 'darkwood' | 'velvet' | 'oak' | 'felt' | 'marble' | 'leather';
export const TABLE_LOOKS: Readonly<Record<string, { base: TableBase; tint: string; rough: number }>> = {
  walnut: { base: 'darkwood', tint: '#C9A78C', rough: 0.62 },
  velvet: { base: 'velvet', tint: '#7A1E2C', rough: 0.95 },
  oak: { base: 'oak', tint: '#E8D2B0', rough: 0.6 },
  felt: { base: 'felt', tint: '#1F6B45', rough: 0.95 },
  // From the store.
  ebony: { base: 'darkwood', tint: '#6E625C', rough: 0.42 },
  midnight: { base: 'felt', tint: '#1D3C86', rough: 0.95 },
  emerald: { base: 'felt', tint: '#125C3C', rough: 0.95 },
  marble: { base: 'marble', tint: '#E9E4DC', rough: 0.24 },
  nero: { base: 'marble', tint: '#4A4852', rough: 0.2 },
  leather: { base: 'leather', tint: '#C98A5E', rough: 0.6 },
};
