/**
 * Trivia rules, mirrored from `_trivia_points` / `_trivia_handle` in the migration (the server computes the real points; this
 * copy exists for the rules screen and for a test that keeps both in step).
 */
export const TRIVIA_CATEGORIES = ['general', 'science', 'technology', 'history', 'geography', 'sports', 'cinema', 'music', 'art', 'entertainment'] as const;
export type TriviaCategory = (typeof TRIVIA_CATEGORIES)[number];

export const TRIVIA_ROUNDS = [5, 10, 15] as const;
export const TRIVIA_SECONDS = { min: 10, max: 30, default: 15 } as const;
export const TRIVIA_BASE_POINTS = 100;
export const TRIVIA_MAX_BONUS = 50;
/** Pause after each question while everyone sees the correct answer (server: 4 s). */
export const TRIVIA_REVEAL_MS = 4000;

/** Correct: 100 + 0..50 speed bonus, linear in the time left (server clock). Wrong or no answer: 0. */
export function triviaPoints(correct: boolean, elapsedMs: number, seconds: number): number {
  if (!correct) return 0;
  const total = seconds * 1000;
  const left = Math.max(0, total - Math.max(0, elapsedMs));
  return TRIVIA_BASE_POINTS + Math.floor((TRIVIA_MAX_BONUS * left) / total);
}
