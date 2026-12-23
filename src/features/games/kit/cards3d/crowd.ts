/** Names at the chairs of a small phone. Pure. */
export interface Plate { x: number; y: number; wide: number; side: 'over' | 'under' }
const HIGH = 46;

/** True when the full plates would lie over each other: then everybody gets the small one (face, badge, name). */
export function crowded(plates: readonly Plate[], width: number): boolean {
  if (width < 360) return true;
  return plates.some((a, i) => plates.slice(i + 1).some((b) => a.side === b.side && Math.abs(a.y - b.y) < HIGH * 0.6 && Math.abs(a.x - b.x) < (a.wide + b.wide) * 0.42));
}
/** Room kept free under the title bar for the names of the far side: a tall phone has it anyway. */
export const headroom = (height: number): number => (height > 0 && height < 700 ? 40 : 0);
