import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapDbError } from '../../errors.ts';
import { DEFAULT_PRIVACY_SETTINGS, type MessagePolicy, type PrivacySettings, type ProfileVisibility } from '../../types/index.ts';
import type { PrivacySettingsService, PrivacySettingsUpdate } from '../privacySettingsService.ts';

import type { DbClient } from './supabaseProfileService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

/** Before their migrations are applied the newer columns do not exist; the app then keeps working without them, one step at a time. */
const LEGACY_COLUMNS = 'profile_visibility, show_online_status, allow_friend_requests, allow_messages, updated_at';
const OLDER_COLUMNS = `${LEGACY_COLUMNS}, allow_invites, show_location, searchable, show_frame`;
const COLUMN_SETS = [`${OLDER_COLUMNS}, show_game_stats`, OLDER_COLUMNS, LEGACY_COLUMNS] as const;
const VISIBILITIES: readonly string[] = ['public', 'friends', 'private'];
const MESSAGE_POLICIES: readonly string[] = ['everyone', 'friends', 'nobody'];

interface PrivacyRow {
  profile_visibility: string;
  show_online_status: boolean;
  allow_friend_requests: boolean;
  allow_messages: string;
  allow_invites?: string;
  show_location?: boolean;
  searchable?: boolean;
  show_frame?: boolean;
  show_game_stats?: string;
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
    allowInvites: MESSAGE_POLICIES.includes(row.allow_invites ?? '') ? (row.allow_invites as MessagePolicy) : d.allowInvites,
    showLocation: typeof row.show_location === 'boolean' ? row.show_location : d.showLocation,
    searchable: typeof row.searchable === 'boolean' ? row.searchable : d.searchable,
    showFrame: typeof row.show_frame === 'boolean' ? row.show_frame : d.showFrame,
    ...(row.show_game_stats === undefined ? {} : { showGameStats: VISIBILITIES.includes(row.show_game_stats) ? (row.show_game_stats as ProfileVisibility) : 'private' }),
    updatedAt: row.updated_at,
  };
}

export class SupabasePrivacySettingsService implements PrivacySettingsService {
  readonly source = 'supabase' as const;

  private readonly client: DbClient;
  /** Which set of columns the backend knows: it moves on when one is missing (migration not applied yet). */
  private set = 0;

  constructor(client: DbClient) {
    this.client = client;
  }

  private get columns(): string {
    return COLUMN_SETS[this.set]!;
  }

  /** PostgREST reports an unknown column as 42703 (Postgres "undefined_column"). */
  private missingColumn(error: { code?: string } | null): boolean {
    return this.set < COLUMN_SETS.length - 1 && error?.code === '42703';
  }

  async get(userId: string): Promise<ServiceResult<PrivacySettings>> {
    try {
      const read = () => this.client.from('user_privacy_settings').select(this.columns).eq('user_id', userId).maybeSingle();
      let { data, error } = await read();
      while (this.missingColumn(error)) {
        this.set += 1;
        ({ data, error } = await read());
      }
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (data) return ok(toPrivacySettings(data as unknown as PrivacyRow));
      const created = await this.client.from('user_privacy_settings').insert({ user_id: userId }).select(this.columns).maybeSingle();
      if (created.error || !created.data) {
        const mapped = mapDbError(created.error);
        return fail(mapped.code, mapped.message);
      }
      return ok(toPrivacySettings(created.data as unknown as PrivacyRow));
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
    if (update.allowInvites !== undefined) {
      if (!MESSAGE_POLICIES.includes(update.allowInvites)) return fail('invalid_value', translate('settings.supabasePrivacySettingsService.chooseEveryoneFriendsNobody'));
      row.allow_invites = update.allowInvites;
    }
    if (update.showLocation !== undefined) row.show_location = update.showLocation;
    if (update.searchable !== undefined) row.searchable = update.searchable;
    if (update.showFrame !== undefined) row.show_frame = update.showFrame;
    if (update.showGameStats !== undefined) {
      if (!VISIBILITIES.includes(update.showGameStats)) return fail('invalid_value', translate('settings.supabasePrivacySettingsService.choosePublicFriendsPrivate'));
      row.show_game_stats = update.showGameStats;
    }
    if (Object.keys(row).length === 0) return fail('nothing_to_update', translate('common.shared.thereNothingSave'));
    try {
      const { data, error } = await this.client.from('user_privacy_settings').update(row).eq('user_id', userId).select(this.columns).maybeSingle();
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (!data) return fail('forbidden', translate('settings.supabasePrivacySettingsService.onlyChangeOwnPrivacySettings'));
      return ok(toPrivacySettings(data as unknown as PrivacyRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }
}
