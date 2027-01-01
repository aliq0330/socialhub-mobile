import type { Color } from '../engine/tiles.ts';

/**
 * Game art colours of the Okey table that are the same in every theme (`themes.ts` has the rest): the four tile inks, the golden okey, the signs "here" and "out".
 * These are illustration colours of the game's own artwork, not interface colours: sheets and settings use the theme of the look (RULES.md C.10).
 */
export const TILE_INK: Record<Color, string> = { 0: '#CE2B26', 1: '#1E1E26', 2: '#1A62BE', 3: '#DE8A00' };
export const TILE = {
  shadow: '#000000',
  select: '#FFD54A',
  /** The real okey is a golden tile, its back too. */
  gold: ['#FFF6D6', '#FBD97F', '#EDBE58'] as const, goldEdge: '#B98A34',
  goldBack: ['#FFF1BC', '#EFBE50'] as const, goldLine: '#C08A2A', goldPaw: '#A9741A', goldGlow: '#FFD54A',
  islek: '#E5252A', white: '#FFFFFF',
};
/** Places where a tile may go, where it is thrown, and time that runs out. */
export const SIGN = {
  ready: '#6FE0A0', fit: '#6FE0A0', fitFill: 'rgba(111,224,160,0.42)', fitWide: 'rgba(111,224,160,0.2)',
  drop: '#FFD97A', dropFill: 'rgba(255,217,122,0.16)', dropOver: 'rgba(255,217,122,0.34)', back: '#6FE0A0', backFill: 'rgba(111,224,160,0.16)', backOver: 'rgba(111,224,160,0.34)', onSign: '#241503',
  hurry: '#F0605A', bubble: '#FFF9EC', bubbleText: '#2A1606', shade: 'rgba(8,3,18,0.5)', fire: ['#FFD54A', '#FF8A2B', '#F0443A'] as const, fireInk: '#3A1020', fireIn: '#FFE27A', shout: '#1F0B38', lead: '#B3261E',
  /** The points over my rack (fill, edge): collecting, enough to open, what I still hold. */
  points: { collect: ['#1C5E94', '#A9D4F5'], ready: ['#2F7F4A', '#8FE0A8'], held: ['#A92E2A', '#F3B0A8'] } as const, pointsText: '#FFFFFF',
};
/** Colour of a player's groups on the cloth and of the ring round their picture, by seat. */
export const MELD_OWNER: readonly string[] = ['#58D3B4', '#E9A64A', '#B98AE8', '#6FB0F2'];
