import { useEffect, useRef } from 'react';

import { useCurrentUserStore } from '@/store/currentUserStore';
import { useSettingsStore } from '@/store/settingsStore';

import { useAuthLifecycle, useAuthState } from './useAuth';
import { useMyProfile, useUpdateUserSettings, useUserSettings } from './useAccountData';

/** Mirrors the profile into the shell's lightweight "current user" store (used by Home). */
function useSyncCurrentUser(): void {
  const { status } = useAuthState();
  const profile = useMyProfile().data;
  const setUser = useCurrentUserStore((s) => s.setUser);

  useEffect(() => {
    if ((status !== 'signedIn' && status !== 'demo') || !profile) {
      if (status !== 'loading') setUser(null);
      return;
    }
    const displayName = profile.displayName ?? profile.username;
    setUser({
      id: profile.id,
      displayName,
      firstName: displayName.split(/\s+/)[0] ?? displayName,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      source: status === 'demo' ? 'demo' : 'account',
    });
  }, [status, profile, setUser]);
}

/**
 * Keeps the saved theme choice in step with the account. After sign-in the account's theme
 * wins; afterwards local changes are written back. Failures are ignored: the theme still
 * works locally and the next change retries.
 */
function useSyncTheme(): void {
  const { status } = useAuthState();
  const remote = useUserSettings().data;
  const update = useUpdateUserSettings();
  const lastSynced = useRef<string | null>(null);
  const enabled = status === 'signedIn';

  useEffect(() => {
    if (!enabled) {
      lastSynced.current = null;
      return;
    }
    if (remote && lastSynced.current === null) {
      lastSynced.current = remote.theme;
      useSettingsStore.getState().setThemePreference(remote.theme);
    }
  }, [enabled, remote]);

  useEffect(() => {
    if (!enabled) return undefined;
    return useSettingsStore.subscribe((state, previous) => {
      if (state.themePreference === previous.themePreference) return;
      if (lastSynced.current === null || state.themePreference === lastSynced.current) return;
      lastSynced.current = state.themePreference;
      update.mutate({ theme: state.themePreference });
    });
  }, [enabled, update]);
}

/** Mounted once near the root: starts auth and keeps shell state in sync with the account. */
export function useAccountRuntime(): void {
  useAuthLifecycle();
  useSyncCurrentUser();
  useSyncTheme();
}
