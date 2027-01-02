import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import type { Profile, ProfileCard, ProfileUpdate } from '../../types/index.ts';
import { normalizeUsername, validateBio, validateDisplayName, validateUsername } from '../../validation.ts';
import type { ProfileService } from '../profileService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

/**
 * Demo-mode profiles, kept in memory. They reset when the app restarts and are never sent
 * anywhere. Used only when Supabase is not configured.
 */
export class MockProfileService implements ProfileService {
  readonly source = 'mock' as const;
  private readonly profiles = new Map<string, Profile>();

  constructor(seed: readonly Profile[] = []) {
    for (const profile of seed) this.profiles.set(profile.id, profile);
  }

  /** Demo mode has no friendships or events of its own to count. */
  stats(): Promise<ServiceResult<null>> {
    return Promise.resolve(ok(null));
  }

  /** No page is closed in demo mode. */
  card(): Promise<ServiceResult<ProfileCard | null>> {
    return Promise.resolve(ok(null));
  }

  getProfile(userId: string): Promise<ServiceResult<Profile | null>> {
    return Promise.resolve(ok(this.profiles.get(userId) ?? null));
  }

  getProfileByUsername(username: string): Promise<ServiceResult<Profile | null>> {
    const wanted = normalizeUsername(username);
    for (const profile of this.profiles.values()) if (profile.username === wanted) return Promise.resolve(ok(profile));
    return Promise.resolve(ok(null));
  }

  updateProfile(userId: string, update: ProfileUpdate): Promise<ServiceResult<Profile>> {
    const current = this.profiles.get(userId);
    if (!current) return Promise.resolve(fail('forbidden', translate('common.shared.onlyEditOwnProfile')));
    const next: Profile = { ...current };
    if (update.city !== undefined) next.city = update.city;
    if (update.username !== undefined) {
      const problem = validateUsername(update.username);
      if (problem) return Promise.resolve(fail('invalid_username', problem));
      const name = normalizeUsername(update.username);
      for (const other of this.profiles.values()) {
        if (other.id !== userId && other.username === name) return Promise.resolve(fail('username_taken', translate('common.shared.usernameAlreadyTaken')));
      }
      next.username = name;
    }
    if (update.displayName !== undefined) {
      if (update.displayName !== null) {
        const problem = validateDisplayName(update.displayName);
        if (problem) return Promise.resolve(fail('invalid_display_name', problem));
      }
      next.displayName = update.displayName?.trim() ?? null;
    }
    if (update.bio !== undefined) {
      if (update.bio !== null) {
        const problem = validateBio(update.bio);
        if (problem) return Promise.resolve(fail('invalid_bio', problem));
      }
      next.bio = update.bio?.trim() || null;
    }
    if (update.avatarUrl !== undefined) next.avatarUrl = update.avatarUrl;
    if (update.coverUrl !== undefined) next.coverUrl = update.coverUrl;
    next.updatedAt = new Date().toISOString();
    this.profiles.set(userId, next);
    return Promise.resolve(ok(next));
  }

  isUsernameAvailable(username: string): Promise<ServiceResult<boolean>> {
    if (validateUsername(username)) return Promise.resolve(ok(false));
    const wanted = normalizeUsername(username);
    for (const profile of this.profiles.values()) if (profile.username === wanted) return Promise.resolve(ok(false));
    return Promise.resolve(ok(true));
  }
}
