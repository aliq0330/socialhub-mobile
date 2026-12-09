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
  /** Preferred view. '3d' falls back to 2D by itself when a graphics context is unavailable. */
  view: '3d' | '2d';
  setView: (view: '3d' | '2d') => void;
  setJoined: (joined: JoinedRoom | null, password?: string | null) => void;
}

export const useWorldSessionStore = create<WorldSessionState>()((set) => ({
  joined: null,
  password: null,
  view: '3d',
  setView: (view) => set({ view }),
  setJoined: (joined, password = null) => set({ joined, password }),
}));
