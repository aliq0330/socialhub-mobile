import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { configToRow, rowToConfig, validateAvatarConfig } from '../../domain/avatarLogic.ts';
import { mapAvatarError } from '../../errors.ts';
import type { AvatarConfig, AvatarRow, LookSnapshot, SavedLook, StoredAvatar } from '../../types/index.ts';
import type { AvatarService, OutfitService, SavedLooksService } from '../avatarService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export type DbClient = Pick<SupabaseClient, 'from'>;

const AVATAR_COLUMNS =
  'id, user_id, character_type, body_model_id, config_version, asset_version, face_config, hair_config, skin_config, body_config, outfit_config, accessories_config, animation_config, thumbnail_url, created_at, updated_at';

export function toStoredAvatar(row: AvatarRow): StoredAvatar {
  return {
    id: row.id ?? '',
    userId: row.user_id,
    config: rowToConfig(row),
    thumbnailUrl: row.thumbnail_url,
    createdAt: row.created_at ?? '',
    updatedAt: row.updated_at ?? '',
  };
}

function failure<T = never>(error: unknown): ServiceResult<T> {
  const mapped = mapAvatarError(error);
  return fail<T>(mapped.code, mapped.message);
}

/** Avatars in Supabase. Row Level Security: only the owner writes; others read per profile privacy. */
export class SupabaseAvatarService implements AvatarService {
  readonly source = 'supabase' as const;
  private readonly client: DbClient;

  constructor(client: DbClient) {
    this.client = client;
  }

  async getAvatar(userId: string): Promise<ServiceResult<StoredAvatar | null>> {
    try {
      const { data, error } = await this.client.from('avatars').select(AVATAR_COLUMNS).eq('user_id', userId).maybeSingle();
      if (error) return failure(error);
      return ok(data ? toStoredAvatar(data as AvatarRow) : null);
    } catch (error) {
      return failure(error);
    }
  }

  async saveAvatar({ userId, config }: { userId: string; config: AvatarConfig }): Promise<ServiceResult<StoredAvatar>> {
    const issues = validateAvatarConfig(config);
    if (issues.length > 0) return fail('invalid_avatar', issues[0] ?? translate('common.shared.avatarValid'));
    const { user_id: _owner, ...changes } = configToRow(userId, config);
    try {
      const existing = await this.client.from('avatars').select('id').eq('user_id', userId).maybeSingle();
      if (existing.error) return failure(existing.error);
      if (existing.data) return await this.update(userId, changes);

      const inserted = await this.client.from('avatars').insert({ user_id: userId, ...changes }).select(AVATAR_COLUMNS).single();
      if (inserted.error) {
        // Created in parallel (e.g. two devices): fall back to updating the row that now exists.
        if (inserted.error.code === '23505') return await this.update(userId, changes);
        return failure(inserted.error);
      }
      return ok(toStoredAvatar(inserted.data as AvatarRow));
    } catch (error) {
      return failure(error);
    }
  }

  private async update(userId: string, changes: Record<string, unknown>): Promise<ServiceResult<StoredAvatar>> {
    const { data, error } = await this.client.from('avatars').update(changes).eq('user_id', userId).select(AVATAR_COLUMNS).maybeSingle();
    if (error) return failure(error);
    // Row Level Security hides rows that are not yours: an empty result means "not allowed", not "saved".
    if (!data) return fail('forbidden', translate('common.shared.onlyChangeOwnAvatar'));
    return ok(toStoredAvatar(data as AvatarRow));
  }

  async setThumbnail({ userId, thumbnailUrl }: { userId: string; thumbnailUrl: string | null }): Promise<ServiceResult<true>> {
    try {
      const { data, error } = await this.client.from('avatars').update({ thumbnail_url: thumbnailUrl }).eq('user_id', userId).select('id').maybeSingle();
      if (error) return failure(error);
      if (!data) return fail('forbidden', translate('common.shared.onlyChangeOwnAvatar'));
      return ok(true as const);
    } catch (error) {
      return failure(error);
    }
  }
}

export class SupabaseOutfitService implements OutfitService {
  readonly source = 'supabase' as const;
  private readonly client: DbClient;

  constructor(client: DbClient) {
    this.client = client;
  }

  async listFavoriteIds(userId: string): Promise<ServiceResult<string[]>> {
    try {
      const { data, error } = await this.client.from('user_favorites').select('target_id').eq('user_id', userId).eq('kind', 'outfit_item');
      if (error) return failure(error);
      return ok(((data ?? []) as Array<{ target_id: string }>).map((r) => r.target_id));
    } catch (error) {
      return failure(error);
    }
  }

  async setFavorite({ userId, itemId, favorite }: { userId: string; itemId: string; favorite: boolean }): Promise<ServiceResult<true>> {
    try {
      if (favorite) {
        const { error } = await this.client.from('user_favorites').insert({ user_id: userId, kind: 'outfit_item', target_id: itemId });
        // Already a favourite: the wanted state is reached, so this is not an error.
        if (error && error.code !== '23505') return failure(error);
      } else {
        const { error } = await this.client.from('user_favorites').delete().eq('user_id', userId).eq('kind', 'outfit_item').eq('target_id', itemId);
        if (error) return failure(error);
      }
      return ok(true as const);
    } catch (error) {
      return failure(error);
    }
  }
}

interface LookRow {
  id: string;
  name: string;
  config_version: number;
  outfit_config: LookSnapshot['outfit'];
  accessories_config: LookSnapshot['accessories'];
  created_at: string;
}
const LOOK_COLUMNS = 'id, name, config_version, outfit_config, accessories_config, created_at';

export function toSavedLook(row: LookRow): SavedLook {
  return {
    id: row.id,
    name: row.name,
    configVersion: row.config_version,
    outfit: row.outfit_config ?? { slots: {} },
    accessories: row.accessories_config ?? { slots: {} },
    createdAt: row.created_at,
  };
}

export class SupabaseSavedLooksService implements SavedLooksService {
  readonly source = 'supabase' as const;
  private readonly client: DbClient;

  constructor(client: DbClient) {
    this.client = client;
  }

  async list(userId: string): Promise<ServiceResult<SavedLook[]>> {
    try {
      const { data, error } = await this.client.from('avatar_saved_looks').select(LOOK_COLUMNS).eq('user_id', userId).order('created_at', { ascending: false });
      if (error) return failure(error);
      return ok(((data ?? []) as LookRow[]).map(toSavedLook));
    } catch (error) {
      return failure(error);
    }
  }

  async save({ userId, name, look, configVersion }: { userId: string; name: string; look: LookSnapshot; configVersion: number }): Promise<ServiceResult<SavedLook>> {
    const trimmed = name.trim();
    if (trimmed.length === 0) return fail('invalid_name', translate('avatar.supabaseAvatarService.giveLookName'));
    if (trimmed.length > 40) return fail('invalid_name', translate('avatar.supabaseAvatarService.lookNamesUp40Characters'));
    try {
      const { data, error } = await this.client
        .from('avatar_saved_looks')
        .insert({ user_id: userId, name: trimmed, config_version: configVersion, outfit_config: look.outfit, accessories_config: look.accessories })
        .select(LOOK_COLUMNS)
        .single();
      if (error) return failure(error);
      return ok(toSavedLook(data as LookRow));
    } catch (error) {
      return failure(error);
    }
  }

  async remove({ userId, lookId }: { userId: string; lookId: string }): Promise<ServiceResult<true>> {
    try {
      const { error } = await this.client.from('avatar_saved_looks').delete().eq('user_id', userId).eq('id', lookId);
      if (error) return failure(error);
      return ok(true as const);
    } catch (error) {
      return failure(error);
    }
  }
}
