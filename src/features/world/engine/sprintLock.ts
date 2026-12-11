/**
 * Sprint lock, like auto-sprint in a shooter: drag the joystick thumb upward and a run target appears above the stick; while the thumb is on it the character already runs,
 * and letting go there keeps running on until the run button is tapped. Pure geometry, so it is tested without a phone. Distances are screen points measured
 * from where the thumb first touched the stick (the stick's centre).
 */

/** Pulled up at least this far (and more up than sideways): the run target shows. */
export const SPRINT_SHOW_PULL = 24;
/** Pulled up at least this far, and not more than `SPRINT_LOCK_SIDE` sideways: the thumb is on the target, letting go locks running. */
export const SPRINT_LOCK_PULL = 112;
export const SPRINT_LOCK_SIDE = 40;

export type SprintZone = 'none' | 'show' | 'armed';

/** `translationX/Y`: the thumb's raw movement since touch-down (y grows downward, so up is negative), not clamped to the stick's ring. */
export function sprintZone(translationX: number, translationY: number): SprintZone {
  const up = -translationY;
  if (up >= SPRINT_LOCK_PULL && Math.abs(translationX) <= SPRINT_LOCK_SIDE) return 'armed';
  if (up >= SPRINT_SHOW_PULL && up > Math.abs(translationX)) return 'show';
  return 'none';
}
