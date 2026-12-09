import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import {
  DEFAULT_PRIVACY_SETTINGS,
  DEFAULT_USER_SETTINGS,
  type PrivacySettings,
  type UserSettings,
} from '../../types/index.ts';
import type { PrivacySettingsService, PrivacySettingsUpdate } from '../privacySettingsService.ts';
import type { UserSettingsService, UserSettingsUpdate } from '../userSettingsService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

/** Demo-mode user settings, in memory only. */
export class MockUserSettingsService implements UserSettingsService {
  readonly source = 'mock' as const;
  private readonly store = new Map<string, UserSettings>();

  get(userId: string): Promise<ServiceResult<UserSettings>> {
    return Promise.resolve(ok(this.store.get(userId) ?? DEFAULT_USER_SETTINGS));
  }

  update(userId: string, update: UserSettingsUpdate): Promise<ServiceResult<UserSettings>> {
    if (Object.keys(update).length === 0) return Promise.resolve(fail('nothing_to_update', translate('common.shared.thereNothingSave')));
    const next: UserSettings = { ...(this.store.get(userId) ?? DEFAULT_USER_SETTINGS), ...update, updatedAt: new Date().toISOString() };
    this.store.set(userId, next);
    return Promise.resolve(ok(next));
  }
}

/** Demo-mode privacy settings, in memory only. */
export class MockPrivacySettingsService implements PrivacySettingsService {
  readonly source = 'mock' as const;
  private readonly store = new Map<string, PrivacySettings>();

  get(userId: string): Promise<ServiceResult<PrivacySettings>> {
    return Promise.resolve(ok(this.store.get(userId) ?? DEFAULT_PRIVACY_SETTINGS));
  }

  update(userId: string, update: PrivacySettingsUpdate): Promise<ServiceResult<PrivacySettings>> {
    if (Object.keys(update).length === 0) return Promise.resolve(fail('nothing_to_update', translate('common.shared.thereNothingSave')));
    const next: PrivacySettings = { ...(this.store.get(userId) ?? DEFAULT_PRIVACY_SETTINGS), ...update, updatedAt: new Date().toISOString() };
    this.store.set(userId, next);
    return Promise.resolve(ok(next));
  }
}
