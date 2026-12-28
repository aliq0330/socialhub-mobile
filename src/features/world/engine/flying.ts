/**
 * Emotes of spectators fly over the screen (docs/PLACES.md). A room full of them must not become a storm: only a few fly at once, more of the same are
 * counted on the one that is already there. Pure.
 */
export interface Flying {
  key: number;
  userId: string;
  emoteId: string;
  /** How many of it: "x12". */
  times: number;
  /** 0..1 across the lane. */
  lane: number;
  until: number;
}

export const FLYING_MOST = 6;
export const FLIGHT_MS = 3200;

export const stillFlying = (list: readonly Flying[], now: number): Flying[] => list.filter((f) => f.until > now);

export function addFlying(list: readonly Flying[], e: { userId: string; emoteId: string }, now: number): Flying[] {
  const up = stillFlying(list, now);
  // the same emote that has only just started, or no room for another one: the newest of its kind counts it
  const same = up.findLast((f) => f.emoteId === e.emoteId);
  if (same && (same.userId !== e.userId || up.length >= FLYING_MOST) && (up.length >= FLYING_MOST || same.until - now > FLIGHT_MS * 0.6)) return up.map((f) => (f === same ? { ...f, times: f.times + 1 } : f));
  if (up.length >= FLYING_MOST) return up;
  const key = (list.at(-1)?.key ?? 0) + 1;
  // the golden ratio spreads them: two in a row never fly in the same lane
  return [...up, { key, userId: e.userId, emoteId: e.emoteId, times: 1, lane: (key * 0.618) % 1, until: now + FLIGHT_MS }];
}
