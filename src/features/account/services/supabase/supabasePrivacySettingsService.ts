import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapDbError } from '../../errors.ts';
import { DEFAULT_PRIVACY_SETTINGS, type MessagePolicy, type PrivacySettings, type ProfileVisibility } from '../../types/index.ts';
import type { PrivacySettingsService, PrivacySettingsUpdate } from '../privacySettingsService.ts';

import type { DbClient } from './supabaseProfileService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const COLUMNS = 'profile_visibility, show_online_status, allow_friend_requests, allow_messages, updated_at';
const VISIBILITIES: readonly string[] = ['public', 'friends', 'private'];
const MESSAGE_POLICIES: readonly string[] = ['everyone', 'friends', 'nobody'];

interface PrivacyRow {
  profile_visibility: string;
  show_online_status: boolean;
  allow_friend_requests: boolean;
  allow_messages: string;
  updated_at: string;
}

export function toPrivacySettings(row: PrivacyRow): PrivacySettings {
  const d = DEFAULT_PRIVACY_SETTINGS;
  return {
    // Unknown values fall back to the restrictive default, never to a more open one.
    profileVisibility: VISIBILITIES.includes(row.profile_visibility) ? (row.profile_visibility as ProfileVisibility) : d.profileVisibility,
    showOnlineStatus: typeof row.show_online_status === 'boolean' ? row.show_online_status : d.showOnlineStatus,
    allowFriendRequests: typeof row.allow_friend_requests === 'boolean' ? row.allow_friend_requests : d.allowFriendRequests,
    allowMessages: MESSAGE_POLICIES.includes(row.allow_messages) ? (row.allow_messages as MessagePolicy) : d.allowMessages,
    updatedAt: row.updated_at,
  };
}

export class SupabasePrivacySettingsService implements PrivacySettingsService {
  readonly source = 'supabase' as const;

  private readonly client: DbClient;

  constructor(client: DbClient) {
    this.client = client;
  }

  async get(userId: string): Promise<ServiceResult<PrivacySettings>> {
    try {
      const { data, error } = await this.client.from('user_privacy_settings').select(COLUMNS).eq('user_id', userId).maybeSingle();
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (data) return ok(toPrivacySettings(data as PrivacyRow));
      const created = await this.client.from('user_privacy_settings').insert({ user_id: userId }).select(COLUMNS).maybeSingle();
      if (created.error || !created.data) {
        const mapped = mapDbError(created.error);
        return fail(mapped.code, mapped.message);
      }
      return ok(toPrivacySettings(created.data as PrivacyRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async update(userId: string, update: PrivacySettingsUpdate): Promise<ServiceResult<PrivacySettings>> {
    const row: Record<string, unknown> = {};
    if (update.profileVisibility !== undefined) {
      if (!VISIBILITIES.includes(update.profileVisibility)) return fail('invalid_value', translate('settings.supabasePrivacySettingsService.choosePublicFriendsPrivate'));
      row.profile_visibility = update.profileVisibility;
    }
    if (update.showOnlineStatus !== undefined) row.show_online_status = update.showOnlineStatus;
    if (update.allowFriendRequests !== undefined) row.allow_friend_requests = update.allowFriendRequests;
    if (update.allowMessages !== undefined) {
      if (!MESSAGE_POLICIES.includes(update.allowMessages)) return fail('invalid_value', translate('settings.supabasePrivacySettingsService.chooseEveryoneFriendsNobody'));
      row.allow_messages = update.allowMessages;
    }
    if (Object.keys(row).length === 0) return fail('nothing_to_update', translate('common.shared.thereNothingSave'));
    try {
      const { data, error } = await this.client.from('user_privacy_settings').update(row).eq('user_id', userId).select(COLUMNS).maybeSingle();
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (!data) return fail('forbidden', translate('settings.supabasePrivacySettingsService.onlyChangeOwnPrivacySettings'));
      return ok(toPrivacySettings(data as PrivacyRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }
}
