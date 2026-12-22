/** Backs of the tiles and the wall behind them (docs/GAME-STORE.md). Pure data. */
import { GLAZE, type Glaze } from './tiles.ts';

/** The glazes the back is painted with; the motif is the same, so neighbouring tiles still join into one pattern. */
export type BackGlaze = Readonly<Pick<Record<Glaze, string>, 'cobalt' | 'turquoise' | 'white' | 'coral'>>;
export const TILE_BACKS: Readonly<Record<string, BackGlaze>> = {
  iznik: GLAZE,
  rose: { cobalt: '#B8436A', turquoise: '#FF9FB8', white: '#FFF5F7', coral: '#7A1E4A' },
  emerald: { cobalt: '#0F6B4C', turquoise: '#E0B24A', white: '#F2FFF6', coral: '#C8402E' },
  terracotta: { cobalt: '#B5562C', turquoise: '#1C7F86', white: '#FFF3E0', coral: '#5A2414' },
  night: { cobalt: '#141B3C', turquoise: '#5A4AC8', white: '#DCE6FF', coral: '#FFC93A' },
  gold: { cobalt: '#C9962E', turquoise: '#FFF0C0', white: '#FFFBEA', coral: '#8E1B33' },
};
/** The wall the tiles hang on: plaster and its edge; null = the game's own look. */
export const WALLS: Readonly<Record<string, { ground: string; edge: string } | null>> = {
  plain: null,
  sand: { ground: '#E8CFA0', edge: '#B08A4A' },
  brick: { ground: '#A8573E', edge: '#6E3222' },
  garden: { ground: '#4F8A5C', edge: '#2C5A38' },
  marble: { ground: '#EEF1F6', edge: '#A9B4C8' },
  palace: { ground: '#5A2A8C', edge: '#F2C94C' },
};
