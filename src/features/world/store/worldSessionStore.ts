import { create } from 'zustand';

import type { JoinedRoom } from '../engine/ports';

/**
 * Hand-over between "join" and "world" screens: the join screen performs the backend join and parks the
 * result here; the world screen starts the engine from it. Never persisted (a session cannot outlive the app).
 */
interface WorldSessionState {
  joined: JoinedRoom | null;
  /** Remembered so a lapsed lease can be rejoined without asking again. Memory only. */
  password: string | null;
  setJoined: (joined: JoinedRoom | null, password?: string | null) => void;
  /** The room whose screen is open now, maybe under a game or a profile: leaving what lies over it leads back into it. */
  open: string | null;
  /** The last goodbye still on its way to the server (never fails). */
  goodbye: Promise<unknown> | null;
  setGoodbye: (p: Promise<unknown>) => void;
}

export const useWorldSessionStore = create<WorldSessionState>()((set) => ({
  joined: null,
  password: null,
  open: null,
  setJoined: (joined, password = null) => set({ joined, password }),
  goodbye: null,
  setGoodbye: (p) => set({ goodbye: p.catch(() => undefined) }),
}));

/** The venue room (or home) I am standing in while another screen covers it; null when no such screen is open. */
export const roomBelow = (): string | null => useWorldSessionStore.getState().open;

/** Before going into a room: a goodbye that arrives after the new greeting would put one out again. Waits a few seconds at most. */
export async function afterGoodbye(): Promise<void> {
  const { goodbye } = useWorldSessionStore.getState();
  if (goodbye) await Promise.race([goodbye, new Promise((r) => setTimeout(r, 4000))]);
}
