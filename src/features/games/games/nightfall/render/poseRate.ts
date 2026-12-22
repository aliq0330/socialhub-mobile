/**
 * How often a soldier's skeleton is worked out: every frame close by, every second or third frame far away, where nobody can tell. A
 * soldier who shoots or was just hit is always up to date up to a middle distance.
 */
export function poseEvery(distance: number, cheap: boolean, busy: boolean): number {
  const k = cheap ? 0.6 : 1;
  if (distance < 14 * k) return 1;
  if (distance < 32 * k) return busy ? 1 : 2;
  return busy ? 2 : 3;
}

/** `waited`: frames since the last pose, this one included. */
export const posedNow = (waited: number, every: number): boolean => waited >= every;
