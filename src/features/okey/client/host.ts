import { useSyncExternalStore } from 'react';

import type { OkeySession, SessionState } from './session.ts';
import { emptyState } from './session.ts';

/**
 * The one Okey session of the app (a table is open or it is not). The lobby creates it and opens the table route; the table screen
 * reads it. Held outside React so a screen change or a hot reload does not drop the connection, and so a second table can never be
 * opened by accident: starting a new session disposes the old one first.
 */
let current: OkeySession | null = null;
const listeners = new Set<() => void>();
const NONE: SessionState = emptyState(false);

function emit(): void { for (const l of listeners) l(); }

export function currentSession(): OkeySession | null { return current; }

export function setSession(next: OkeySession | null): void {
  if (current === next) return;
  const old = current;
  current = next;
  old?.dispose();
  emit();
}

function subscribeHost(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; }

/** The current session object (null when none is open). */
export function useSessionHandle(): OkeySession | null {
  return useSyncExternalStore(subscribeHost, () => current, () => null);
}

/** The state of the current session, re-rendered on every change. */
export function useSessionState(): SessionState {
  const s = useSessionHandle();
  return useSyncExternalStore(
    (l) => (s ? s.subscribe(l) : () => undefined),
    () => (s ? s.getState() : NONE),
    () => NONE,
  );
}
