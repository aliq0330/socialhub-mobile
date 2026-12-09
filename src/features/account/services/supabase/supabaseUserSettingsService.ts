import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapDbError } from '../../errors.ts';
import { DEFAULT_NOTIFICATION_PREFERENCES, DEFAULT_USER_SETTINGS, type NotificationPreferences, type ThemePreference, type UserSettings } from '../../types/index.ts';
import type { UserSettingsService, UserSettingsUpdate } from '../userSettingsService.ts';

import type { DbClient } from './supabaseProfileService.ts';

const COLUMNS = 'theme, language, notification_preferences, updated_at';
const THEMES: readonly string[] = ['dark', 'light', 'system'];

interface SettingsRow {
  theme: string;
  language: string;
  notification_preferences: Record<string, unknown> | null;
  updated_at: string;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function toNotificationPreferences(raw: Record<string, unknown> | null): NotificationPreferences {
  const d = DEFAULT_NOTIFICATION_PREFERENCES;
  const r = raw ?? {};
  return {
    push: flag(r.push, d.push),
    email: flag(r.email, d.email),
    mentions: flag(r.mentions, d.mentions),
    friendRequests: flag(r.friend_requests, d.friendRequests),
    venueInvites: flag(r.venue_invites, d.venueInvites),
  };
}

function toRowPreferences(p: NotificationPreferences): Record<string, boolean> {
  return { push: p.push, email: p.email, mentions: p.mentions, friend_requests: p.friendRequests, venue_invites: p.venueInvites };
}

export function toUserSettings(row: SettingsRow): UserSettings {
  return {
    theme: THEMES.includes(row.theme) ? (row.theme as ThemePreference) : DEFAULT_USER_SETTINGS.theme,
    language: row.language,
    notificationPreferences: toNotificationPreferences(row.notification_preferences),
    updatedAt: row.updated_at,
  };
}

export class SupabaseUserSettingsService implements UserSettingsService {
  readonly source = 'supabase' as const;

  private readonly client: DbClient;

  constructor(client: DbClient) {
    this.client = client;
  }

  async get(userId: string): Promise<ServiceResult<UserSettings>> {
    try {
      const { data, error } = await this.client.from('user_settings').select(COLUMNS).eq('user_id', userId).maybeSingle();
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (data) return ok(toUserSettings(data as SettingsRow));
      // The sign-up trigger creates the row; this repairs accounts that predate it.
      const created = await this.client.from('user_settings').insert({ user_id: userId }).select(COLUMNS).maybeSingle();
      if (created.error || !created.data) {
        const mapped = mapDbError(created.error);
        return fail(mapped.code, mapped.message);
      }
      return ok(toUserSettings(created.data as SettingsRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async update(userId: string, update: UserSettingsUpdate): Promise<ServiceResult<UserSettings>> {
    const row: Record<string, unknown> = {};
    if (update.theme !== undefined) {
      if (!THEMES.includes(update.theme)) return fail('invalid_value', 'Choose dark, light or system.');
      row.theme = update.theme;
    }
    if (update.language !== undefined) row.language = update.language;
    if (update.notificationPreferences !== undefined) row.notification_preferences = toRowPreferences(update.notificationPreferences);
    if (Object.keys(row).length === 0) return fail('nothing_to_update', 'There is nothing to save.');
    try {
      const { data, error } = await this.client.from('user_settings').update(row).eq('user_id', userId).select(COLUMNS).maybeSingle();
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (!data) return fail('forbidden', 'You can only change your own settings.');
      return ok(toUserSettings(data as SettingsRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }
}
