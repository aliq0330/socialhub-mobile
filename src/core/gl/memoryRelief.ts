/**
 * What a running game gives up when the phone keeps saying that its memory runs short: first its 3D view, then what moves for beauty. A softer
 * table is better than a match that is closed by the phone. Pure: `node --test` loads it; the phone's part is `useMemoryRelief.ts`.
 */
export type Relief = 0 | 1 | 2;

/** One warning alone may be another app's doing. So many of them, since the match began, for the first step and again for the second. */
export const WARNINGS_PER_STEP = 2;

/** 0: nothing, 1: without the 3D view, 2: without the effects too. */
export function reliefOf(warnings: number): Relief {
  const steps = Math.floor(warnings / WARNINGS_PER_STEP);
  return steps >= 2 ? 2 : steps === 1 ? 1 : 0;
}
