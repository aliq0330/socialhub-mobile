import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/services/supabase/client';

import type { AuthState } from '../authController';
import { authController, DEMO_USER_ID } from '../services';

/** Current auth state; re-renders on change. */
export function useAuthState(): AuthState {
  return useSyncExternalStore(authController.subscribe, authController.getState, authController.getState);
}

/** Browsing a real backend without an account. */
export function useIsGuest(): boolean {
  return useAuthState().status === 'demo' && authController.isBackendConfigured;
}

/** The signed-in user's id, the demo id in demo mode, or `null` (signed out, or a guest). Used as the key of per-user data. */
export function useCurrentUserId(): string | null {
  const { status, session } = useAuthState();
  if (status === 'demo') return authController.isBackendConfigured ? null : DEMO_USER_ID;
  if (status === 'signedIn' || status === 'recovery') return session?.user.id ?? null;
  return null;
}

/**
 * Starts the session check once and keeps token refresh in step with the app lifecycle:
 * refresh only while the app is in the foreground. The controller owns the single auth listener.
 */
export function useAuthLifecycle(): void {
  useEffect(() => {
    void authController.start();
    if (!supabase) return undefined;
    const auth = supabase.auth;
    if (AppState.currentState === 'active') void auth.startAutoRefresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    });
    return () => {
      subscription.remove();
      void auth.stopAutoRefresh();
    };
  }, []);
}
