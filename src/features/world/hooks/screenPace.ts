import type { RenderState } from '../engine/worldEngine';

/**
 * When the screen around the 3D picture (buttons, lists, notices) is worked out again. Working it out costs a phone more than drawing the picture, so it does
 * not follow every step of everybody: the 3D view reads people and camera itself. At once (within `QUICK_MS`) when something one can read or tap changed; while
 * people walk often enough for "sit" and "near" buttons; and now and then for clocks when nothing happens.
 */
export const QUICK_MS = 100;
export const WALKING_MS = 250;
export const RESTING_MS = 1000;

/** What of a moment in the room can be seen in the buttons and lists: no places, only who does what. */
export function readable(f: RenderState): string {
  const who = (p: RenderState['self']) => `${p.userId}:${p.movement}:${p.animation}:${p.seatId ?? ''}:${p.away ? 1 : 0}:${p.reaction ?? ''}`;
  return [who(f.self), ...f.others.map(who), f.nearbySeatId, f.nearbyInteraction?.id, f.connection, f.ended, f.seats.map((s) => s.status[0]).join('')].join('|');
}

/** Is it time? `since`: ms since the last time; `changed`: something readable is different. */
export function screenDue(since: number, changed: boolean, walking: boolean): boolean {
  return since >= (changed ? QUICK_MS : walking ? WALKING_MS : RESTING_MS);
}
