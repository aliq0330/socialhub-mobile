import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { reconcileLanguage, useLanguageStore } from '@/core/i18n';
import { forgetPhotos } from '@/shared/media';
import { useCurrentUserStore } from '@/store/currentUserStore';
import { useSettingsStore } from '@/store/settingsStore';

import { useAuthLifecycle, useAuthState, useCurrentUserId, useIsGuest } from './useAuth';
import { useMyProfile, useUpdateUserSettings, useUserSettings } from './useAccountData';

/** What one account loaded (chats, notifications, friends) must not appear under the next one on the same phone. */
function useForgetPreviousAccount(): void {
  const userId = useCurrentUserId();
  const queryClient = useQueryClient();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current !== null && last.current !== userId) {
      queryClient.clear();
      forgetPhotos();
    }
    last.current = userId;
  }, [userId, queryClient]);
}

/** Mirrors the profile into the shell's lightweight "current user" store (used by Home). */
function useSyncCurrentUser(): void {
  const { status } = useAuthState();
  const profile = useMyProfile().data;
  const setUser = useCurrentUserStore((s) => s.setUser);
  const guest = useIsGuest();

  useEffect(() => {
    if ((status !== 'signedIn' && status !== 'demo') || guest || !profile) {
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
  }, [status, guest, profile, setUser]);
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

/**
 * Keeps the language choice in step with the account (rules: `reconcileLanguage`, docs/I18N-ARCHITECTURE.md).
 * After sign-in the account's explicit choice wins on a device that has none; a choice made before signing in is
 * uploaded when the account has none; the newer of two differing choices wins. Later picks are written back.
 * The plain device default is never saved. Failures are ignored: the choice still works locally and the next change retries.
 * Signed-out and demo users keep the choice on the device only.
 */
function useSyncLanguage(): void {
  const { status } = useAuthState();
  const remote = useUserSettings().data;
  const update = useUpdateUserSettings();
  const lastSynced = useRef<string | null>(null);
  const enabled = status === 'signedIn';
  const remoteLanguage = remote?.language;
  const remoteChosenAt = remote?.languageChosenAt ?? null;

  useEffect(() => {
    if (!enabled) {
      lastSynced.current = null;
      return;
    }
    if (remoteLanguage === undefined) return;
    const { chosen, chosenAt } = useLanguageStore.getState();
    const action = reconcileLanguage({ chosen, chosenAt }, { language: remoteLanguage, chosenAt: remoteChosenAt });
    if (action.kind === 'adopt') {
      lastSynced.current = `${action.language}|${action.chosenAt}`;
      useLanguageStore.getState().choose(action.language, action.chosenAt);
    } else if (action.kind === 'upload') {
      lastSynced.current = `${action.language}|${action.chosenAt}`;
      update.mutate({ language: action.language, languageChosenAt: action.chosenAt });
    }
  }, [enabled, remoteLanguage, remoteChosenAt, update]);

  useEffect(() => {
    if (!enabled) return undefined;
    return useLanguageStore.subscribe((state, previous) => {
      if (state.chosen === previous.chosen && state.chosenAt === previous.chosenAt) return;
      if (state.chosen === null || state.chosenAt === null) return;
      const key = `${state.chosen}|${state.chosenAt}`;
      if (key === lastSynced.current) return;
      lastSynced.current = key;
      update.mutate({ language: state.chosen, languageChosenAt: state.chosenAt });
    });
  }, [enabled, update]);
}

/** Mounted once near the root: starts auth and keeps shell state in sync with the account. */
export function useAccountRuntime(): void {
  useAuthLifecycle();
  useForgetPreviousAccount();
  useSyncCurrentUser();
  useSyncTheme();
  useSyncLanguage();
}
