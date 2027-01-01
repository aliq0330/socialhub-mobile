/**
 * The engines rank by "more is better", so 101 and 51, where the lowest points win, hand out their points with the sign turned round (-101 becomes 101).
 * This gives the number the players know from the table. Null: how the match was played is not known (Okey in the history), so no number is shown
 * rather than a wrong one. Pure.
 */
export function shownScore(gameId: string, score: number, settings?: Readonly<Record<string, unknown>>): number | null {
  if (gameId === 'rummy51') return 0 - score;
  if (gameId !== 'okey') return score;
  if (!settings) return null;
  return settings.mode === 'e101' ? 0 - score : score;
}
