// Types of the generated engine.bundle.js (the parts the Edge Function uses). Source: src/features/games/games/subway/engine/race.ts.
export type VerifyError = 'format' | 'mismatch' | 'not_finished';
export interface Verdict {
  ok: boolean;
  error?: VerifyError;
  timeMs?: number;
  attempts?: number;
  sparks?: number;
  won?: boolean;
}
export interface RunSetup { course: string; level: string; seed: number }
export function readSetup(raw: unknown): RunSetup | null;
export function verifyTape(tape: unknown, setup: unknown, options?: { solo?: boolean }): Verdict;
