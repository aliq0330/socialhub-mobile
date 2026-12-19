/** Two taps closer together than this (milliseconds) are one double tap. */
export const DOUBLE_TAP_MS = 280;

export type TapKind = 'first' | 'double';

/** `lastAt` is the time of the previous tap (0 for none). A double tap resets the memory, so a third tap starts over. */
export function classifyTap(lastAt: number, now: number, windowMs: number = DOUBLE_TAP_MS): { kind: TapKind; lastAt: number } {
  if (lastAt > 0 && now - lastAt <= windowMs) return { kind: 'double', lastAt: 0 };
  return { kind: 'first', lastAt: now };
}
