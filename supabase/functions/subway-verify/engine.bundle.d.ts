// Types of the generated engine.bundle.js (the parts the Edge Function uses). Source: src/features/games/solo/subway/engine/race.ts.
export type VerifyError = 'format' | 'too_long' | 'mismatch' | 'not_finished' | 'pilot';
export interface Verdict {
  ok: boolean;
  error?: VerifyError;
  timeMs?: number;
  attempts?: number;
  won?: boolean;
  ticks?: number;
}
export function verifyTape(tape: unknown, options?: { solo?: boolean }): Verdict;
export const MAX_ATTEMPTS: number;
