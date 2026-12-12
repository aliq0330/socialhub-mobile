import { PHYSICS_HZ } from './config.ts';

/**
 * An online race follows the SERVER's clock (phase 3, docs/RACING-GAME.md §3.2): the phone's simulation is always at the step the
 * room's clock says, whatever the frame rate, and after the app was in the background the missed time is driven at once with the
 * brake held ("away" steps). So an honest tape is never far behind the real time that went by, and the server can refuse a race
 * that was driven in slow motion (`behind_clock`, migration 20261213000000_racing_boards.sql).
 * Pure TS, relative imports only (RULES.md A.4).
 */

/** Steps a frame may take with the player's own controls (8 = still smooth at 8 frames a second). */
export const PLAY_STEPS_PER_FRAME = 8;
/** Further behind than this, the missing time is "away" time: driven with the brake, not with the controls the thumb holds now. */
export const AWAY_AFTER_TICKS = PHYSICS_HZ;
/** Away steps one frame may take (30 s of race; ~4 µs a step, so a few ms); a longer absence is caught up over a few frames. */
export const AWAY_STEPS_PER_FRAME = 30 * PHYSICS_HZ;
/** When the room's clock estimate moves by more than this, the phone jumps to it; smaller changes are ignored (no stutter). */
export const RECLOCK_S = 0.5;

/** The step the race should be at, `raceSec` seconds after the green light (negative in the countdown); never below 0. */
export function targetTick(raceSec: number, goTick: number): number {
  return Math.max(0, Math.floor(raceSec * PHYSICS_HZ) + goTick);
}

export interface StepPlan {
  /** Steps driven with the brake held first (time the player was away), then ... */
  away: number;
  /** ... steps driven with the player's controls. */
  play: number;
}

/** How to get from `tick` to `target` this frame (see the constants above). */
export function stepPlan(tick: number, target: number): StepPlan {
  const behind = target - tick;
  if (!(behind > 0)) return { away: 0, play: 0 };
  if (behind <= AWAY_AFTER_TICKS) return { away: 0, play: Math.min(behind, PLAY_STEPS_PER_FRAME) };
  // Far behind: everything but the last frame's worth is away time.
  const away = Math.min(behind - PLAY_STEPS_PER_FRAME, AWAY_STEPS_PER_FRAME);
  return { away, play: Math.min(behind - away, PLAY_STEPS_PER_FRAME) };
}

/**
 * The race clock as the stage reads it: the room's clock (server time via the clock offset), but smooth. It runs on the phone's
 * own wall clock from an anchor and only jumps to the room's clock when that moved by more than RECLOCK_S (a new offset estimate,
 * a wall clock that was changed).
 */
export class ClockFollower {
  private anchorSec: number | null = null;
  private anchorWall = 0;

  /** Race seconds now, or null while the room's clock is unknown. `wallMs` is Date.now(). */
  read(roomSec: number | null, wallMs: number): number | null {
    if (roomSec === null || !Number.isFinite(roomSec)) return this.anchorSec === null ? null : this.anchorSec + (wallMs - this.anchorWall) / 1000;
    if (this.anchorSec !== null && wallMs >= this.anchorWall) {
      const mine = this.anchorSec + (wallMs - this.anchorWall) / 1000;
      if (Math.abs(mine - roomSec) <= RECLOCK_S) return mine;
    }
    this.anchorSec = roomSec;
    this.anchorWall = wallMs;
    return roomSec;
  }
}
