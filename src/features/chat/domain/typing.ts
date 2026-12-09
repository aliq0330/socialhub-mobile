/**
 * Who is typing right now, as a pure state machine. A typing event expires on its own after
 * `ttlMs`; nothing here uses timers, the caller passes `now`, so it is deterministic to test.
 */
export const TYPING_TTL_MS = 4000;
/** I send at most one "typing" event per this interval while the input changes. */
export const TYPING_SEND_INTERVAL_MS = 2500;

export type TypingState = Readonly<Record<string, number>>;

export function applyTyping(state: TypingState, userId: string, typing: boolean, now: number, ttlMs = TYPING_TTL_MS): TypingState {
  if (!typing) {
    if (!(userId in state)) return state;
    const { [userId]: _removed, ...rest } = state;
    return rest;
  }
  return { ...state, [userId]: now + ttlMs };
}

export function activeTypers(state: TypingState, now: number): string[] {
  return Object.entries(state).filter(([, until]) => until > now).map(([id]) => id);
}

export function pruneTyping(state: TypingState, now: number): TypingState {
  const entries = Object.entries(state).filter(([, until]) => until > now);
  return entries.length === Object.keys(state).length ? state : Object.fromEntries(entries);
}

/** Decides whether to send a new "typing" event. `lastSentAt` is `null` before the first one. */
export function shouldSendTyping(lastSentAt: number | null, now: number, intervalMs = TYPING_SEND_INTERVAL_MS): boolean {
  return lastSentAt === null || now - lastSentAt >= intervalMs;
}
