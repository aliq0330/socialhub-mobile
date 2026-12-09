import type { SupabaseClient } from '@supabase/supabase-js';

import { rowToConfig } from '../../../avatar/domain/avatarLogic.ts';
import type { AvatarConfig, AvatarRow } from '../../../avatar/types/index.ts';
import type { RoomResult } from '../../engine/ports.ts';
import type { RoomId, UserId } from '../../engine/types.ts';

import { failure, success } from './errors.ts';

type AvatarClient = Pick<SupabaseClient, 'rpc'>;

export interface RoomAvatar {
  userId: UserId;
  config: AvatarConfig;
  thumbnailUrl: string | null;
  /** Changes whenever the player edits their avatar; the cache key. */
  updatedAt: string;
}

/**
 * Loads the avatars of the people in a room through `list_room_avatars` (the only door to strangers' avatars,
 * and it only opens for members of the same live room). Results are cached per user and `updated_at`, so a
 * player who is already known is never decoded or rendered from scratch again. A player with no avatar, or
 * one that fails validation, simply has no entry: the renderer draws the fallback avatar for them.
 */
export class RoomAvatarCache {
  private readonly byUser = new Map<UserId, RoomAvatar>();
  private readonly client: AvatarClient;
  fetches = 0;

  constructor(client: AvatarClient) {
    this.client = client;
  }

  get(userId: UserId): RoomAvatar | undefined {
    return this.byUser.get(userId);
  }

  clear(): void {
    this.byUser.clear();
  }

  /** Refreshes the cache for the room. Returns the ids whose avatar is new or changed. */
  async refresh(roomId: RoomId): Promise<RoomResult<UserId[]>> {
    try {
      this.fetches += 1;
      const { data, error } = await this.client.rpc('list_room_avatars', { rid: roomId });
      if (error) return failure(error);
      const changed: UserId[] = [];
      for (const row of (data ?? []) as Array<AvatarRow & { user_id: string; updated_at: string }>) {
        const prev = this.byUser.get(row.user_id);
        if (prev && prev.updatedAt === row.updated_at) continue;
        try {
          this.byUser.set(row.user_id, { userId: row.user_id, config: rowToConfig(row), thumbnailUrl: row.thumbnail_url ?? null, updatedAt: row.updated_at });
          changed.push(row.user_id);
        } catch {
          // A malformed avatar must never break the room: this player gets the fallback avatar.
          this.byUser.delete(row.user_id);
        }
      }
      return success(changed);
    } catch (e) {
      return failure(e);
    }
  }
}
