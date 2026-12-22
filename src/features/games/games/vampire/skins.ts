/** Moons, places and card backs of the vampire village. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const MOONS: Readonly<Record<string, readonly [face: string, spots: string, glow?: string]>> = {
  silver: ['#F4F1E4', '#C9CFE8'], blood: ['#FF8A78', '#C2283C'],
  honey: ['#FFE9A8', '#F0A94A'],
  // From the store (docs/GAME-STORE.md).
  emerald: ['#B8FFD2', '#2FA86A'], violet: ['#E6CCFF', '#8C4CD8'], eclipse: ['#2A2036', '#4A3A5E', '#FFB05C'], crystal: ['#D6FBFF', '#8FD8F0', '#FF9BE0'],
};

/** What lies far behind the houses. */
export const PLACES = ['village', 'castle', 'forest', 'harbor', 'graveyard', 'mountain'] as const;

export type SealArt = 'moon' | 'bat' | 'rose' | 'arch' | 'crown';
/** Back of the role cards; null = the colours of the game's own look. */
export const SEALS: Readonly<Record<string, { edge: string; ground: string; ink: string; second: string; art: SealArt } | null>> = {
  moon: null,
  bats: { edge: '#8C7AE0', ground: '#1B1440', ink: '#C9BCFF', second: '#FFD23F', art: 'bat' },
  roses: { edge: '#E0486A', ground: '#3A0A1C', ink: '#FF6A8A', second: '#5CB87A', art: 'rose' },
  gothic: { edge: '#6FD0C0', ground: '#0C2A30', ink: '#BFF2E6', second: '#FF9A4C', art: 'arch' },
  gold: { edge: '#E8BC4A', ground: '#4A1230', ink: '#FFE08A', second: '#FF5C7A', art: 'crown' },
};
