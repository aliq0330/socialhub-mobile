// Types of the generated engine.bundle.js (the parts the Edge Function uses). Source: src/features/games/racing/engine/verify.ts.
export type VerifyFailure = 'bad_settings' | 'bad_vehicle' | 'bad_tape' | 'diverged' | 'not_finished' | 'too_long';
export interface VerifiedResult {
  timeMs: number | null;
  bestLapMs: number | null;
  driftScore: number;
  finished: boolean;
}
export type VerifyOutcome = { ok: true; result: VerifiedResult; ticks: number } | { ok: false; reason: VerifyFailure; tick?: number; field?: string };
export function verifySubmission(room: unknown, slot: unknown, car: unknown, tape: unknown): VerifyOutcome;
