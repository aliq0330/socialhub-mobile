import { create } from 'zustand';

/**
 * Display identity of whoever is using the app, for shell screens (Home, Profile tab)
 * that must not import a feature. The account module writes it; the shell only reads.
 * It is not persisted: it is rebuilt from the session on every launch.
 */
export interface CurrentUserIdentity {
  id: string;
  displayName: string;
  firstName: string;
  username: string;
  avatarUrl: string | null;
  /** `demo` = built-in sample identity, not an account. */
  source: 'account' | 'demo';
}

interface CurrentUserState {
  user: CurrentUserIdentity | null;
  setUser: (user: CurrentUserIdentity | null) => void;
}

export const useCurrentUserStore = create<CurrentUserState>()((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));
