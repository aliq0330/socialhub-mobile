/** The table under a 3D board game (`table`): which picture it wears and its tint. Pure data (docs/GAME-STORE.md). */
export type TableBase = 'darkwood' | 'velvet' | 'oak';
export const TABLE_LOOKS: Readonly<Record<string, { base: TableBase; tint: string; rough: number }>> = {
  walnut: { base: 'darkwood', tint: '#C9A78C', rough: 0.62 },
  velvet: { base: 'velvet', tint: '#7A1E2C', rough: 0.95 },
  oak: { base: 'oak', tint: '#E8D2B0', rough: 0.6 },
  // From the store.
  ebony: { base: 'darkwood', tint: '#6E625C', rough: 0.42 },
  midnight: { base: 'velvet', tint: '#1E3A7A', rough: 0.95 },
  emerald: { base: 'velvet', tint: '#14603E', rough: 0.95 },
};
