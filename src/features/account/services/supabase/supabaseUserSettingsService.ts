import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapDbError } from '../../errors.ts';
import { DEFAULT_NOTIFICATION_PREFERENCES, DEFAULT_USER_SETTINGS, type NotificationPreferences, type ThemePreference, type UserSettings } from '../../types/index.ts';
import type { UserSettingsService, UserSettingsUpdate } from '../userSettingsService.ts';

import type { DbClient } from './supabaseProfileService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const COLUMNS = 'theme, language, language_chosen_at, notification_preferences, updated_at';
/** Before the Phase 5 migration is applied the column does not exist; the app then keeps working without it. */
const LEGACY_COLUMNS = 'theme, language, notification_preferences, updated_at';
const THEMES: readonly string[] = ['dark', 'light', 'system'];

interface SettingsRow {
  theme: string;
  language: string;
  language_chosen_at?: string | null;
  notification_preferences: Record<string, unknown> | null;
  updated_at: string;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** The app's names and the keys the database functions ask for (`_notification_wanted`). */
const PREFERENCE_KEYS: Record<keyof NotificationPreferences, string> = {
  push: 'push', messages: 'messages', groups: 'groups', communities: 'communities', mentions: 'mentions', friendRequests: 'friend_requests',
  venueInvites: 'venue_invites', gameInvites: 'game_invites', eventReminders: 'event_reminders', posts: 'posts', rewards: 'rewards',
};
const PREFERENCES = Object.keys(PREFERENCE_KEYS) as (keyof NotificationPreferences)[];

export function toNotificationPreferences(raw: Record<string, unknown> | null): NotificationPreferences {
  const prefs = { ...DEFAULT_NOTIFICATION_PREFERENCES };
  for (const key of PREFERENCES) prefs[key] = flag(raw?.[PREFERENCE_KEYS[key]], prefs[key]);
  return prefs;
}

function toRowPreferences(p: NotificationPreferences): Record<string, boolean> {
  return Object.fromEntries(PREFERENCES.map((key) => [PREFERENCE_KEYS[key], p[key]]));
}

export function toUserSettings(row: SettingsRow): UserSettings {
  return {
    theme: THEMES.includes(row.theme) ? (row.theme as ThemePreference) : DEFAULT_USER_SETTINGS.theme,
    language: row.language,
    languageChosenAt: row.language_chosen_at ?? null,
    notificationPreferences: toNotificationPreferences(row.notification_preferences),
    updatedAt: row.updated_at,
  };
}

export class SupabaseUserSettingsService implements UserSettingsService {
  readonly source = 'supabase' as const;

  private readonly client: DbClient;
  /** True once the backend reported that `language_chosen_at` is missing (migration not applied yet). */
  private legacy = false;

  constructor(client: DbClient) {
    this.client = client;
  }

  private get columns(): string {
    return this.legacy ? LEGACY_COLUMNS : COLUMNS;
  }

  /** PostgREST reports an unknown column as 42703 (Postgres "undefined_column"). */
  private missingColumn(error: { code?: string; message?: string } | null): boolean {
    return !this.legacy && error !== null && (error.code === '42703' || /language_chosen_at/.test(error.message ?? ''));
  }

  async get(userId: string): Promise<ServiceResult<UserSettings>> {
    try {
      let { data, error } = await this.client.from('user_settings').select(this.columns).eq('user_id', userId).maybeSingle();
      if (this.missingColumn(error)) {
        this.legacy = true;
        ({ data, error } = await this.client.from('user_settings').select(this.columns).eq('user_id', userId).maybeSingle());
      }
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (data) return ok(toUserSettings(data as unknown as SettingsRow));
      // The sign-up trigger creates the row; this repairs accounts that predate it.
      const created = await this.client.from('user_settings').insert({ user_id: userId }).select(this.columns).maybeSingle();
      if (created.error || !created.data) {
        const mapped = mapDbError(created.error);
        return fail(mapped.code, mapped.message);
      }
      return ok(toUserSettings(created.data as unknown as SettingsRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async update(userId: string, update: UserSettingsUpdate): Promise<ServiceResult<UserSettings>> {
    const row: Record<string, unknown> = {};
    if (update.theme !== undefined) {
      if (!THEMES.includes(update.theme)) return fail('invalid_value', translate('settings.supabaseUserSettingsService.chooseDarkLightSystem'));
      row.theme = update.theme;
    }
    if (update.language !== undefined) row.language = update.language;
    if (update.notificationPreferences !== undefined) row.notification_preferences = toRowPreferences(update.notificationPreferences);
    if (Object.keys(row).length === 0 && update.languageChosenAt === undefined) return fail('nothing_to_update', translate('common.shared.thereNothingSave'));
    try {
      const send = () => {
        const payload = update.languageChosenAt !== undefined && !this.legacy ? { ...row, language_chosen_at: update.languageChosenAt } : row;
        return this.client.from('user_settings').update(payload).eq('user_id', userId).select(this.columns).maybeSingle();
      };
      let { data, error } = await send();
      if (this.missingColumn(error)) {
        this.legacy = true;
        if (Object.keys(row).length === 0) return fail('nothing_to_update', translate('common.shared.thereNothingSave'));
        ({ data, error } = await send());
      }
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (!data) return fail('forbidden', translate('settings.supabaseUserSettingsService.onlyChangeOwnSettings'));
      return ok(toUserSettings(data as unknown as SettingsRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }
}
