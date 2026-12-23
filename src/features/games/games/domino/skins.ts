import type { Finish } from '../../kit/stage/finish.ts';

/** Tiles of Domino: face, back, pips (one colour, or one for each number 1..6). Pure data (docs/GAME-STORE.md). */
export interface TileLook { face: Finish; back: string; pips: readonly string[]; line: string; ink: string }
export const TILE_LOOKS: Readonly<Record<string, TileLook>> = {
  ivory: { face: { color: '#FFF6E4', rough: 0.2 }, back: '#3A2018', pips: ['#1D1714'], line: '#C08A2E', ink: '#E2B04A' },
  colors: { face: { color: '#FFFFFF', rough: 0.18 }, back: '#24407A', pips: ['#1E88E5', '#2E9E4F', '#E53935', '#8E44AD', '#EF8A17', '#1C2B4A'], line: '#9AA6BC', ink: '#C9D8F5' },
  night: { face: { color: '#1E2230', rough: 0.16 }, back: '#0D1018', pips: ['#F4F6FB'], line: '#C9A24A', ink: '#C9A24A' },
  // From the store (docs/GAME-STORE.md).
  tulip: { face: { color: '#FFF0E2', rough: 0.18 }, back: '#A2283A', pips: ['#B3202F'], line: '#C08A2E', ink: '#F2C661' },
  jade: { face: { color: '#2A9E72', rough: 0.08, glass: 0.55 }, back: '#0E5A40', pips: ['#FFF3C8'], line: '#F2D27A', ink: '#F2D27A' },
  marble: { face: { color: '#FFFFFF', rough: 0.1, grain: true }, back: '#8A939E', pips: ['#B8872E'], line: '#B8872E', ink: '#FFFFFF' },
  gold: { face: { color: '#FFCB5C', rough: 0.18, metal: 1 }, back: '#8A5A10', pips: ['#4A1408'], line: '#7A3A08', ink: '#FFE9A8' },
  neon: { face: { color: '#12122A', rough: 0.14 }, back: '#2A1458', pips: ['#25F0FF', '#FF3DB8', '#FFE03D', '#5CFF7A', '#FF7A2E', '#A06BFF'], line: '#6A5CFF', ink: '#25F0FF' },
  candy: { face: { color: '#FFE4F0', rough: 0.14 }, back: '#E0569A', pips: ['#E8407E', '#7A4BE0', '#12A8B8', '#F08A1C', '#3AA655', '#D8325A'], line: '#F0A0C4', ink: '#FFF3FA' },
};
/** Pips glow by themselves in these looks. */
export const GLOWING: ReadonlySet<string> = new Set(['neon']);
