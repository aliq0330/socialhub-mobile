import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { AssetPackInfo, AvatarConfig, LookSnapshot, SavedLook, ServiceSource, StoredAvatar } from '../types/index.ts';

/** Persistence of the one avatar each user has. */
export interface AvatarService {
  readonly source: ServiceSource;
  /** `null` when the user has not created an avatar (or you may not see it). */
  getAvatar(userId: string): Promise<ServiceResult<StoredAvatar | null>>;
  /** Validates, then creates or updates the caller's avatar. Another user's avatar is refused. */
  saveAvatar(input: { userId: string; config: AvatarConfig }): Promise<ServiceResult<StoredAvatar>>;
  setThumbnail(input: { userId: string; thumbnailUrl: string | null }): Promise<ServiceResult<true>>;
}

/** Favourite outfit items (`user_favorites`, kind = outfit_item). */
export interface OutfitService {
  readonly source: ServiceSource;
  listFavoriteIds(userId: string): Promise<ServiceResult<string[]>>;
  setFavorite(input: { userId: string; itemId: string; favorite: boolean }): Promise<ServiceResult<true>>;
}

export interface SavedLooksService {
  readonly source: ServiceSource;
  list(userId: string): Promise<ServiceResult<SavedLook[]>>;
  save(input: { userId: string; name: string; look: LookSnapshot; configVersion: number }): Promise<ServiceResult<SavedLook>>;
  remove(input: { userId: string; lookId: string }): Promise<ServiceResult<true>>;
}

/** The registry of asset packs and their licences. */
export interface AvatarAssetService {
  readonly source: ServiceSource;
  listPacks(): Promise<ServiceResult<AssetPackInfo[]>>;
}

export interface ThumbnailUpload {
  /** Local PNG file produced by the capture step. */
  uri: string;
  sizeBytes: number;
}

export interface ThumbnailService {
  readonly source: ServiceSource;
  /** Uploads to `avatar-thumbnails/<user id>/…` and returns the public URL. */
  upload(input: { userId: string; image: ThumbnailUpload }): Promise<ServiceResult<{ publicUrl: string; path: string }>>;
}
