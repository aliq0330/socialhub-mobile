/**
 * Quick match, mirrored from `_game_tolerance` / `_game_skill` / `_game_try_match` in the migration. Matching runs on the
 * server under a per-game lock; the client only joins the queue and asks for its status.
 *
 * 1. If an open quick-match room of the game has a free seat, join it.
 * 2. Otherwise, if enough compatible people wait (at least 2, at most 4 per room), build a room for them, all marked ready.
 * 3. Otherwise wait. Compatibility = skill difference within a tolerance that grows with waiting time, so nobody waits for ever.
 * An entry lasts as long as its phone asks for it, and is over 20 seconds after the last question. One waiting entry per user.
 * The games of the arena server open a hall instead (docs/GAME-HALLS.md): two people open it, up to all seats, and nobody owns it.
 */
export const QUEUE_GONE_SECONDS = 20;
/** Alone for this long: keep waiting, or play the computer? */
export const ALONE_ASK_SECONDS = 120;
/** From here on the screen says that few people are playing now. */
export const FEW_SECONDS = 60;
export const MATCH_ROOM_SIZE = 4;

export function tolerance(waitedSeconds: number): number {
  return Math.min(2000, 150 + 10 * Math.max(0, Math.floor(waitedSeconds)));
}

/** 1000 +/- 25 per win/loss over the last 50 results of that game, clamped to 0..3000. */
export function skillFrom(outcomes: readonly ('win' | 'loss' | 'draw')[]): number {
  const net = outcomes.slice(0, 50).reduce((n, o) => n + (o === 'win' ? 1 : o === 'loss' ? -1 : 0), 0);
  return Math.max(0, Math.min(3000, 1000 + 25 * net));
}

export function compatible(skillA: number, skillB: number, waitedSeconds: number): boolean {
  return Math.abs(skillA - skillB) <= tolerance(waitedSeconds);
}
