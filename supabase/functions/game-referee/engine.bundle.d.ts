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
): { step: JudgedStep | null; error: string | null; talk?: Record<string, unknown> | null };
/** The same judge for a game in a chat (docs/CHAT-GAMES.md): `match` is `{kind, seed, want, match}`; `waiting` says whose move a duel waits for. */
export function judgeChat(
  gameId: unknown,
  match: unknown,
  move: { actor: string; action: unknown } | null,
  ctx: { now: number; rand(): number },
): { step: JudgedStep | null; error: string | null; waiting: string[] };
