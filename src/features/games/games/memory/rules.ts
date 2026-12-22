/** Memory rules, mirrored from `_memory_size` / `_memory_handle` in the migration. */
export const MEMORY_DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'] as const;
export type MemoryDifficulty = (typeof MEMORY_DIFFICULTIES)[number];

export const MEMORY_SECONDS = { min: 10, max: 60, default: 20 } as const;
export const MEMORY_PAIR_POINTS = 100;
/** A missed pair stays face up this long before the turn passes (server: 1.5 s). */
export const MEMORY_MISMATCH_MS = 1500;

const SIZES: Record<MemoryDifficulty, { cols: number; rows: number }> = {
  easy: { cols: 4, rows: 3 },
  medium: { cols: 4, rows: 4 },
  hard: { cols: 4, rows: 5 },
  expert: { cols: 5, rows: 6 },
};

export function boardSize(difficulty: MemoryDifficulty): { cols: number; rows: number; pairs: number } {
  const s = SIZES[difficulty];
  return { ...s, pairs: (s.cols * s.rows) / 2 };
}

/** Solo bonus when the board is cleared: 50 per pair minus 10 per miss, never below 0. */
export function soloBonus(pairs: number, moves: number): number {
  return Math.max(0, 50 * pairs - 10 * (moves - pairs));
}

/** Tile side for the full-screen wall: the largest that fits both the width and the height left for the board (44-96 pt; the board scrolls below 44). */
export function tileSide(width: number, height: number, cols: number, rows: number, gap: number): number {
  const across = Math.floor((width - gap * (cols - 1)) / cols);
  const down = Math.floor((height - gap * (rows - 1)) / rows);
  return Math.max(44, Math.min(96, across, down));
}

/** Card side for a phone screen: fits `cols` cards and the gaps into `width`, within touch-friendly limits. */
export function cardSide(width: number, cols: number, gap: number): number {
  const side = Math.floor((width - gap * (cols - 1)) / cols);
  return Math.max(44, Math.min(96, side));
}
