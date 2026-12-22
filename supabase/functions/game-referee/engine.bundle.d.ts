// Types of the generated engine.bundle.js (src/features/games/referee/judge.ts).
export interface JudgedStep {
  state: Record<string, unknown>;
  phase: string;
  round: number;
  deadline: number | null;
  done: boolean;
  event: string;
  payload: Record<string, unknown>;
}
/** Games whose result comes from the arena server (docs/ARENA.md). */
export function isArena(gameId: unknown): boolean;
export function judge(
  gameId: unknown,
  match: unknown,
  move: { actor: string; action: unknown } | null,
  ctx: { now: number; rand(): number; report?: unknown },
): { step: JudgedStep | null; error: string | null };
