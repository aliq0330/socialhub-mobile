/** Finish of the weapon in my own hands and the crosshair (docs/GAME-STORE.md). Pure data. Only a look: the server never hears of it. */

/** Multiplies the model's own colours (linear; above 1 brightens the dark gun metal). */
export const FINISHES: Readonly<Record<string, readonly [number, number, number] | null>> = {
  steel: null,
  desert: [4.2, 3.1, 1.9], forest: [1.1, 2.6, 1.0], arctic: [3.2, 3.5, 3.9], crimson: [3.6, 0.45, 0.5], cobalt: [0.5, 1.2, 4.2], gold: [10.5, 6.6, 1.3],
};
export type CrossShape = 'cross' | 'dot' | 'circle' | 'chevron' | 'corners' | 'diamond';
/** Shape and colour; null = the cross with the colour from the settings. */
export const CROSSHAIRS: Readonly<Record<string, { shape: CrossShape; color: string } | null>> = {
  classic: null,
  dot: { shape: 'dot', color: '#7CFF6B' }, circle: { shape: 'circle', color: '#5CE8FF' }, chevron: { shape: 'chevron', color: '#FFD23F' },
  corners: { shape: 'corners', color: '#FF7AD8' }, diamond: { shape: 'diamond', color: '#FFE08A' },
};
