import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapDbError } from '../../errors.ts';
import type { Profile, ProfileCard, ProfileStats, ProfileUpdate } from '../../types/index.ts';
import { normalizeUsername, validateBio, validateDisplayName, validateUsername } from '../../validation.ts';
import type { ProfileService } from '../profileService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export type DbClient = Pick<SupabaseClient, 'from' | 'rpc'>;

/** Before the "Canlı" migration is applied there is no `city` column; the app then keeps working without it. */
const LEGACY_COLUMNS = 'id, username, display_name, bio, avatar_url, cover_url, created_at, updated_at';
const COLUMNS = `${LEGACY_COLUMNS}, city`;

interface ProfileRow {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  city?: string | null;
  created_at: string;
  updated_at: string;
}

export function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    coverUrl: row.cover_url,
    ...(row.city === undefined ? {} : { city: row.city }),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Profiles stored in Supabase Postgres. Row Level Security decides who sees and changes what. */
export class SupabaseProfileService implements ProfileService {
  readonly source = 'supabase' as const;

  private readonly client: DbClient;
  /** True once the backend reported that `city` is missing (migration not applied yet). */
  private legacy = false;

  constructor(client: DbClient) {
    this.client = client;
  }

  /** Runs a query with the newest columns and, if the database does not have them yet, again without. */
  private async read(query: (columns: string) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>) {
    let result = await query(this.legacy ? LEGACY_COLUMNS : COLUMNS);
    if (!this.legacy && result.error?.code === '42703') {
      this.legacy = true;
      result = await query(LEGACY_COLUMNS);
    }
    return result;
  }

  async getProfile(userId: string): Promise<ServiceResult<Profile | null>> {
    try {
      const { data, error } = await this.read((c) => this.client.from('profiles').select(c).eq('id', userId).maybeSingle());
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(data ? toProfile(data as ProfileRow) : null);
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async getProfileByUsername(username: string): Promise<ServiceResult<Profile | null>> {
    try {
      const { data, error } = await this.read((c) => this.client.from('profiles').select(c).eq('username', normalizeUsername(username)).maybeSingle());
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(data ? toProfile(data as ProfileRow) : null);
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async card(username: string): Promise<ServiceResult<ProfileCard | null>> {
    const wanted = normalizeUsername(username);
    try {
      // the search puts an exact name first and leaves out who must not be found
      const { data, error } = await this.client.rpc('search_users', { term: wanted, max_results: 1 });
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      const row = (Array.isArray(data) ? data : []).find((r: { username?: string }) => r.username === wanted) as { user_id: string; username: string; display_name: string | null; avatar_url: string | null; mutual?: number } | undefined;
      return ok(row ? { id: row.user_id, username: row.username, displayName: row.display_name, avatarUrl: row.avatar_url, mutual: row.mutual ?? 0 } : null);
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async stats(userId: string): Promise<ServiceResult<ProfileStats | null>> {
    try {
      const { data, error } = await this.client.rpc('profile_stats', { target: userId });
      if (error) {
        // PGRST202: the function is not there yet (migration not applied): no numbers rather than an error.
        if (error.code === 'PGRST202') return ok(null);
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      if (!data) return ok(null);
      const row = data as { friends?: number; events?: number; level?: number; mutual?: number; venue_id?: string | null; room_id?: string | null };
      return ok({ friends: row.friends ?? 0, events: row.events ?? 0, level: row.level ?? 1, mutual: row.mutual ?? 0, venueId: row.venue_id ?? null, roomId: row.room_id ?? null });
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async updateProfile(userId: string, update: ProfileUpdate): Promise<ServiceResult<Profile>> {
    const row: Record<string, string | null> = {};
    if (update.username !== undefined) {
      const problem = validateUsername(update.username);
      if (problem) return fail('invalid_username', problem);
      row.username = normalizeUsername(update.username);
    }
    if (update.displayName !== undefined) {
      if (update.displayName !== null) {
        const problem = validateDisplayName(update.displayName);
        if (problem) return fail('invalid_display_name', problem);
      }
      row.display_name = update.displayName?.trim() ?? null;
    }
    if (update.bio !== undefined) {
      if (update.bio !== null) {
        const problem = validateBio(update.bio);
        if (problem) return fail('invalid_bio', problem);
      }
      row.bio = update.bio?.trim() || null;
    }
    if (update.city !== undefined && !this.legacy) row.city = update.city?.trim().slice(0, 60) || null;
    if (update.avatarUrl !== undefined) row.avatar_url = update.avatarUrl;
    if (update.coverUrl !== undefined) row.cover_url = update.coverUrl;
    if (Object.keys(row).length === 0) return fail('nothing_to_update', translate('common.shared.thereNothingSave'));

    try {
      const { data, error } = await this.read((c) => this.client.from('profiles').update(row).eq('id', userId).select(c).maybeSingle());
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      // Row Level Security hides rows you do not own: an update that matched nothing was refused.
      if (!data) return fail('forbidden', translate('common.shared.onlyEditOwnProfile'));
      return ok(toProfile(data as ProfileRow));
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }

  async isUsernameAvailable(username: string): Promise<ServiceResult<boolean>> {
    const problem = validateUsername(username);
    if (problem) return ok(false);
    try {
      const { data, error } = await this.client.rpc('username_available', { candidate: normalizeUsername(username) });
      if (error) {
        const mapped = mapDbError(error);
        return fail(mapped.code, mapped.message);
      }
      return ok(data === true);
    } catch (error) {
      const mapped = mapDbError(error);
      return fail(mapped.code, mapped.message);
    }
  }
}
