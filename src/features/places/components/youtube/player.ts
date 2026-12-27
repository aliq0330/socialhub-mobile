import type { PlayerCommand, PlayerReport } from '../../engine/follow';

/** What the page with YouTube's player says (public/watch/index.html). */
export type PlayerMessage = { type: 'page' } | { type: 'ready' } | ({ type: 'at'; video: string } & PlayerReport) | { type: 'error'; code: number; video?: string };

export interface PlayerHandle {
  send: (command: PlayerCommand) => void;
}
export interface PlayerProps {
  address: string;
  /** Filled while the page is there. */
  handle: { current: PlayerHandle | null };
  onMessage: (m: PlayerMessage) => void;
  /** The page itself did not open. */
  onFailed: () => void;
}

export function readMessage(text: unknown): PlayerMessage | null {
  if (typeof text !== 'string') return null;
  try {
    const m = JSON.parse(text) as Record<string, unknown>;
    if (m.type === 'page' || m.type === 'ready') return { type: m.type };
    if (m.type === 'error') return { type: 'error', code: Number(m.code), video: typeof m.video === 'string' ? m.video : undefined };
    if (m.type === 'at' && [m.t, m.state, m.duration].every((x) => typeof x === 'number' && Number.isFinite(x))) return { type: 'at', video: String(m.video), t: m.t as number, state: m.state as number, duration: m.duration as number };
  } catch {
    /* not from our page */
  }
  return null;
}
