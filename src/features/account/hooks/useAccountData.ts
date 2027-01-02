import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { accountServices } from '../services';
import type { PrivacySettingsUpdate } from '../services/privacySettingsService';
import type { UserSettingsUpdate } from '../services/userSettingsService';
import type { PrivacySettings, Profile, ProfileUpdate, UserSettings } from '../types';
import { normalizeUsername } from '../validation';

import { accountKeys, unwrap } from './query';
import { useCurrentUserId } from './useAuth';

/** The signed-in user's own profile. */
export function useMyProfile() {
  const userId = useCurrentUserId();
  return useQuery({
    queryKey: accountKeys.profile(userId ?? 'none'),
    queryFn: () => unwrap(accountServices.profiles.getProfile(userId ?? '')),
    enabled: userId !== null,
  });
}

/** The numbers on a profile page; refreshed every half minute because "where they are now" changes. */
export function useProfileStats(userId: string | null) {
  return useQuery({
    queryKey: accountKeys.stats(userId ?? 'none'),
    queryFn: () => unwrap(accountServices.profiles.stats(userId ?? '')),
    enabled: userId !== null && userId !== '',
    refetchInterval: 30_000,
  });
}

/** Another user's profile. Resolves to `null` when it does not exist or is private to you. */
export function useProfileByUsername(username: string) {
  const normalized = normalizeUsername(username);
  return useQuery({
    queryKey: accountKeys.profileByUsername(normalized),
    queryFn: () => unwrap(accountServices.profiles.getProfileByUsername(normalized)),
    enabled: normalized.length > 0,
  });
}

/** Name and picture of somebody whose page is closed to me; asked only once that is known. */
export function useProfileCard(username: string, closed: boolean) {
  const normalized = normalizeUsername(username);
  return useQuery({
    queryKey: accountKeys.card(normalized),
    queryFn: () => unwrap(accountServices.profiles.card(normalized)),
    enabled: closed && normalized.length > 0,
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<Profile, Error, ProfileUpdate>({
    mutationFn: (update) => unwrap(accountServices.profiles.updateProfile(userId ?? '', update)),
    onSuccess: (profile) => {
      queryClient.setQueryData(accountKeys.profile(profile.id), profile);
      void queryClient.invalidateQueries({ queryKey: ['account', 'profile-by-username'] });
    },
  });
}

export function useUserSettings() {
  const userId = useCurrentUserId();
  return useQuery({
    queryKey: accountKeys.settings(userId ?? 'none'),
    queryFn: () => unwrap(accountServices.userSettings.get(userId ?? '')),
    enabled: userId !== null,
  });
}

export function useUpdateUserSettings() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<UserSettings, Error, UserSettingsUpdate>({
    mutationFn: (update) => unwrap(accountServices.userSettings.update(userId ?? '', update)),
    onSuccess: (settings) => queryClient.setQueryData(accountKeys.settings(userId ?? 'none'), settings),
  });
}

export function usePrivacySettings() {
  const userId = useCurrentUserId();
  return useQuery({
    queryKey: accountKeys.privacy(userId ?? 'none'),
    queryFn: () => unwrap(accountServices.privacySettings.get(userId ?? '')),
    enabled: userId !== null,
  });
}

export function useUpdatePrivacySettings() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<PrivacySettings, Error, PrivacySettingsUpdate>({
    mutationFn: (update) => unwrap(accountServices.privacySettings.update(userId ?? '', update)),
    onSuccess: (settings) => queryClient.setQueryData(accountKeys.privacy(userId ?? 'none'), settings),
  });
}
