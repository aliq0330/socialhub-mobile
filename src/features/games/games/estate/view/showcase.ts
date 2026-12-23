import type { Owned } from '../engine/engine.ts';

/** The land in the fitting room: a town in full bloom, so that a new board, sea or figure is seen in the middle of a real match. */
export function showcase(players: readonly string[]): Record<number, Owned> {
  const n = players.length;
  const row: [tile: number, seat: number, level: number][] = [
    [1, 0, 4], [2, 0, 4], [3, 0, 0], [4, 1, 3], [6, 1, 4], [7, 1, 4], [9, 2, 4], [10, 2, 4], [11, 2, 4], [12, 2, 0], [13, 3, 4], [15, 3, 3], [17, 0, 3], [18, 0, 4], [19, 3, 0], [20, 1, 4], [21, 1, 4], [23, 1, 4], [25, 2, 2], [26, 2, 4], [27, 0, 0],
    [28, 3, 4], [30, 0, 4], [31, 0, 4],
  ];
  return Object.fromEntries(row.map(([tile, seat, level]) => [tile, { by: players[seat % n]!, level }]));
}
