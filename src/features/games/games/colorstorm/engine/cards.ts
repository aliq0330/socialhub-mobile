/**
 * The 108 cards of "Renk Fırtınası", our own pack: four elements (fire, sea, forest, sun), each with one 0, two each of 1-9, two gusts (the next one
 * waits), two whirls (the direction turns) and two hails (+2); four storms (choose the element) and four hurricanes (choose it, +4). Pure.
 */
export const CARDS = 108;
export const GUST = 10;
export const WHIRL = 11;
export const HAIL = 12;
export const STORM = 13;
export const HURRICANE = 14;

/** 0 fire, 1 sea, 2 forest, 3 sun; -1 = no colour of its own. */
export const colorOf = (card: number): number => (card >= 100 ? -1 : Math.floor(card / 25));
export function valueOf(card: number): number {
  if (card >= 104) return HURRICANE;
  if (card >= 100) return STORM;
  const k = card % 25;
  return k === 0 ? 0 : k <= 18 ? ((k - 1) % 9) + 1 : k <= 20 ? GUST : k <= 22 ? WHIRL : HAIL;
}
/** Points a card costs whoever still holds it. */
export const worth = (card: number): number => { const v = valueOf(card); return v < 10 ? v : v < STORM ? 20 : 50; };
export const isWild = (card: number): boolean => card >= 100;
/** Cards that make the next one draw. */
export const debtOf = (card: number): number => { const v = valueOf(card); return v === HAIL ? 2 : v === HURRICANE ? 4 : 0; };
/** Hand order: by colour, numbers first, wild cards last. */
export const inOrder = (a: number, b: number): number => (isWild(a) ? 9 : colorOf(a)) - (isWild(b) ? 9 : colorOf(b)) || valueOf(a) - valueOf(b) || a - b;
