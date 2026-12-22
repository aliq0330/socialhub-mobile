/**
 * Pace of a 3D view that draws all the time (Racing, NIGHTFALL): how often it draws and how many pixels the phone can carry. Pure numbers;
 * `frameCost.ts` takes the measurement.
 */

/**
 * True when this frame comes too early for the wanted rate. The screen may call 120 times a second (iPhone Pro): without this a game does
 * its whole work twice as often as it needs to. A little early is fine: waiting for the next refresh would halve the rate.
 */
export const tooEarly = (now: number, last: number, fps: number): boolean => fps > 0 && last > 0 && now - last < 1000 / fps - 3;

/** What one picture may cost (ms), so that 60 a second leave room for the game itself. */
export const PICTURE_BUDGET_MS = 12;
/** The picture is never drawn with less than this share of the chosen sharpness. */
export const LEAST_FIT = 0.6;

/** Share of the chosen sharpness (each side) that brings a picture costing `ms` back into the budget: the cost goes with the number of pixels. */
export function fitScale(ms: number, budget = PICTURE_BUDGET_MS): number {
  if (!(ms > budget)) return 1;
  return Math.max(LEAST_FIT, Math.floor(Math.sqrt(budget / ms) * 20) / 20);
}
