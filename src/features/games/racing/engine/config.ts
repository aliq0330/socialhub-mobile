/**
 * SocialHub Racing: fixed numbers shared by the simulation, the renderer and (later) the race server.
 * Pure TS, relative imports only, no enums (RULES.md A.4), so `node --test`, an Edge Function and a WebSocket server can load it.
 */

/** Physics runs at a fixed rate, independent of the display: the render loop interpolates between the last two steps. */
export const PHYSICS_HZ = 60;
export const STEP = 1 / PHYSICS_HZ;
/** A frame never advances the simulation by more than this many steps (a hitch must not turn into a burst of physics). */
export const MAX_STEPS_PER_FRAME = 5;

/**
 * Multiplayer is a ghost race (owner's decision, docs/RACING-GAME.md §3): every phone drives its own car, the others are drawn
 * from their ghost messages (pose only, never results) at this rate, and a finished race is verified by replaying its input tape.
 */
export const GHOST_HZ = 5;
/** The tape carries a full car state every this many steps (4 s), so the replay checks the run piece by piece (engine/verify.ts). */
export const SNAPSHOT_EVERY_TICKS = 240;
/** No race lasts longer than this from the green light (the server's cap is the same: racing_race migration). */
export const RACE_LIMIT_SECONDS = 600;

/** Room size: 8 by default; the room may choose fewer. */
export const DEFAULT_MAX_PLAYERS = 8;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export const LAP_OPTIONS = [1, 2, 3, 5] as const;
export const DEFAULT_LAPS = 3;

/** Countdown of a race: 3, 2, 1, GO (seconds before the green light). */
export const COUNTDOWN_SECONDS = 3;

/** Gravity in m/s². */
export const GRAVITY = 24;

/** A car off the road surface (on the run-off) for this long is put back on the road at its last checkpoint. */
export const OFF_ROAD_RESPAWN_S = 4;
/** A car facing the wrong way (and moving) for this long is put back too. */
export const WRONG_WAY_RESPAWN_S = 5;
/** A car that falls this far below the road is put back at once. */
export const FALL_LIMIT_M = 12;

/** Converts metres per second to km/h for the speedometer. */
export function kmh(metersPerSecond: number): number {
  return Math.round(Math.abs(metersPerSecond) * 3.6);
}
