import type { SupabaseClient } from '@supabase/supabase-js';

import { normalizeCreatorConfig, type AvatarCreatorConfig } from '../../../avatar/public.ts';
import type { RoomResult } from '../../engine/ports.ts';
import type { RoomId, UserId } from '../../engine/types.ts';

import { failure, success } from './errors.ts';

type AvatarClient = Pick<SupabaseClient, 'rpc'>;

export interface RoomAvatar {
  userId: UserId;
  /** The player's 3D avatar (creator settings): what they are drawn with in the room. */
  config: AvatarCreatorConfig;
  /** Changes whenever the player edits their avatar; the cache key. */
  updatedAt: string;
}

/** "The function does not exist (yet)": the app was published before its database update. */
function isMissingFunction(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST202' || error.code === '42883' || /list_room_creator_avatars/.test(error.message ?? '');
}

/**
 * Loads the 3D avatars of the people in a room through `list_room_creator_avatars` (the only door to strangers' avatars, and it
 * only opens for members of the same live room; blocks hide avatars both ways). Results are cached per user and `updated_at`, so
 * a known player is never decoded again. A player with no 3D avatar has no entry: the renderer draws the default 3D avatar.
 * Before the database update is live the function is missing: then nobody has an entry (default avatars), never an error.
 */
export class RoomAvatarCache {
  private readonly byUser = new Map<UserId, RoomAvatar>();
  private readonly client: AvatarClient;
  fetches = 0;
  /** True once the database said the function does not exist. */
  unavailable = false;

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
    if (this.unavailable) return success([]);
    try {
      this.fetches += 1;
      const { data, error } = await this.client.rpc('list_room_creator_avatars', { rid: roomId });
      if (error) {
        if (isMissingFunction(error)) {
          this.unavailable = true;
          return success([]);
        }
        return failure(error);
      }
      const changed: UserId[] = [];
      for (const row of (data ?? []) as Array<{ user_id: string; creator_config: unknown; updated_at: string }>) {
        const prev = this.byUser.get(row.user_id);
        if (prev && prev.updatedAt === row.updated_at) continue;
        if (!row.creator_config || typeof row.creator_config !== 'object' || Array.isArray(row.creator_config)) {
          // A damaged document must never break the room: this player gets the default avatar.
          this.byUser.delete(row.user_id);
          continue;
        }
        this.byUser.set(row.user_id, { userId: row.user_id, config: normalizeCreatorConfig(row.creator_config), updatedAt: row.updated_at });
        changed.push(row.user_id);
      }
      return success(changed);
    } catch (e) {
      return failure(e);
    }
  }
}
