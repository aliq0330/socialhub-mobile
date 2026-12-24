import { COLS, TILE, nestEdge, nestMid, rowZ, tileX } from './course.ts';

/**
 * The dragons' attacks as pure functions of time, so that server, phone and scene agree without sending more than four numbers per dragon. Every attack
 * first shows where it will hit (`warn` steps), then hits.
 */
export const HZ = 30;
const T = (s: number): number => Math.round(s * HZ);
/** `lane`: one column from the nest to the ledge; `wall`: two rows across; `tail`: a low sweep along the whole bridge, to be jumped; `nest`: one half of the nest. */
export const REST = 0;
export const LANE = 1;
export const WALL = 2;
export const TAIL = 3;
export const EYE = 4;

export interface Drake {
  /** REST or the attack. */
  kind: number;
  /** Column, first row, or side. */
  a: number;
  /** Side the dragon comes from: -1 or 1. */
  side: number;
  /** Steps since the attack was announced; while resting: steps until the next one. */
  t: number;
  /** Steps of warning. */
  warn: number;
}
export const WARN: Readonly<Record<string, number>> = { calm: T(2.1), normal: T(1.6), wild: T(1.25) };
/** Steps of rest between two attacks of one dragon. */
export const WAIT: Readonly<Record<string, number>> = { calm: T(8), normal: T(5.2), wild: T(3.2) };
/** Metres a second of the fire along a column, and of the tail. */
export const FLY = { lane: 11.5, tail: 7.6 } as const;
export const BURN = { lane: T(0.85), wall: T(1.25), nest: T(1.5) } as const;
/** Fire reaches higher than anybody jumps; the tail does not. */
export const TAIL_TOP = 0.3;
const RUN_UP = 1.5;

const span = (rows: number): number => -nestEdge(rows) + RUN_UP * 2;
/** Steps of the hitting part. */
export function lasts(kind: number, rows: number): number {
  return kind === LANE ? Math.ceil((span(rows) / FLY.lane) * HZ) + BURN.lane : kind === TAIL ? Math.ceil((span(rows) / FLY.tail) * HZ) : kind === WALL ? BURN.wall : kind === EYE ? BURN.nest : 0;
}
/** z of the head of the fire, or of the tail, `at` steps after the warning (may be a fraction). */
export const frontZ = (kind: number, at: number, rows: number): number => nestEdge(rows) - RUN_UP + ((kind === TAIL ? FLY.tail : FLY.lane) * at) / HZ;

/** Does this attack's fire burn here now? `at` = steps after the warning. */
export function burns(d: Pick<Drake, 'kind' | 'a'>, at: number, x: number, z: number, rows: number): boolean {
  if (at < 0 || at >= lasts(d.kind, rows)) return false;
  if (d.kind === LANE) {
    if (Math.abs(x - tileX(d.a)) > TILE.w / 2 + 0.2 || z > 0.05 || z < nestEdge(rows)) return false;
    const head = frontZ(LANE, at, rows);
    return z <= head && z >= head - (FLY.lane * BURN.lane) / HZ;
  }
  if (d.kind === WALL) return Math.abs(x) < TILE.stepX + TILE.w / 2 + 0.3 && z < rowZ(d.a) + TILE.d / 2 + 0.2 && z > rowZ(d.a + 1) - TILE.d / 2 - 0.2;
  if (d.kind === EYE) return z < nestEdge(rows) + 0.1 && (d.a < 0 ? x < -0.15 : x > 0.15);
  return false;
}
/** Is this place inside what an attack will hit, whenever that is? For the red marks and for the computer's players. */
export function aims(d: Pick<Drake, 'kind' | 'a'>, x: number, z: number, rows: number): boolean {
  if (d.kind === LANE) return Math.abs(x - tileX(d.a)) <= TILE.w / 2 + 0.25 && z <= 0.05 && z >= nestEdge(rows);
  return d.kind === WALL || d.kind === EYE ? burns(d, 0, x, z, rows) : false;
}
/** Does the glass redden? By number, for the scene. */
export function marks(d: Pick<Drake, 'kind' | 'a'>, tile: number): boolean {
  const row = Math.floor(tile / COLS);
  return d.kind === LANE ? tile % COLS === d.a : d.kind === WALL ? row === d.a || row === d.a + 1 : false;
}
/** The nest's middle, for who has to look there. */
export const eyrieZ = nestMid;
