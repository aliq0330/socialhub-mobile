import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { validateAvatarConfig } from '../../domain/avatarLogic.ts';
import type { AssetManifest } from '../../domain/assetManifest.ts';
import type { AssetPackInfo, AvatarConfig, LookSnapshot, SavedLook, StoredAvatar } from '../../types/index.ts';
import type { AvatarAssetService, AvatarService, OutfitService, SavedLooksService, ThumbnailService, ThumbnailUpload } from '../avatarService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Demo-mode avatar storage: lives in memory for the app session only. */
export class MockAvatarService implements AvatarService {
  readonly source = 'mock' as const;
  private readonly store = new Map<string, StoredAvatar>();
  private counter = 0;

  getAvatar(userId: string): Promise<ServiceResult<StoredAvatar | null>> {
    const found = this.store.get(userId);
    return Promise.resolve(ok(found ? clone(found) : null));
  }

  saveAvatar({ userId, config }: { userId: string; config: AvatarConfig }): Promise<ServiceResult<StoredAvatar>> {
    const issues = validateAvatarConfig(config);
    if (issues.length > 0) return Promise.resolve(fail('invalid_avatar', issues[0] ?? translate('common.shared.avatarValid')));
    const now = new Date().toISOString();
    const previous = this.store.get(userId);
    const saved: StoredAvatar = {
      id: previous?.id ?? `mock-avatar-${(this.counter += 1)}`,
      userId,
      config: clone(config),
      thumbnailUrl: previous?.thumbnailUrl ?? null,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };
    this.store.set(userId, saved);
    return Promise.resolve(ok(clone(saved)));
  }

  setThumbnail({ userId, thumbnailUrl }: { userId: string; thumbnailUrl: string | null }): Promise<ServiceResult<true>> {
    const found = this.store.get(userId);
    if (!found) return Promise.resolve(fail('forbidden', translate('common.shared.onlyChangeOwnAvatar')));
    this.store.set(userId, { ...found, thumbnailUrl });
    return Promise.resolve(ok(true as const));
  }
}

export class MockOutfitService implements OutfitService {
  readonly source = 'mock' as const;
  private readonly favorites = new Map<string, Set<string>>();

  listFavoriteIds(userId: string): Promise<ServiceResult<string[]>> {
    return Promise.resolve(ok([...(this.favorites.get(userId) ?? [])]));
  }

  setFavorite({ userId, itemId, favorite }: { userId: string; itemId: string; favorite: boolean }): Promise<ServiceResult<true>> {
    const set = this.favorites.get(userId) ?? new Set<string>();
    if (favorite) set.add(itemId);
    else set.delete(itemId);
    this.favorites.set(userId, set);
    return Promise.resolve(ok(true as const));
  }
}

export class MockSavedLooksService implements SavedLooksService {
  readonly source = 'mock' as const;
  private readonly looks = new Map<string, SavedLook[]>();
  private counter = 0;

  list(userId: string): Promise<ServiceResult<SavedLook[]>> {
    return Promise.resolve(ok(clone(this.looks.get(userId) ?? [])));
  }

  save({ userId, name, look, configVersion }: { userId: string; name: string; look: LookSnapshot; configVersion: number }): Promise<ServiceResult<SavedLook>> {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 40) return Promise.resolve(fail('invalid_name', translate('avatar.mockAvatarServices.giveLookNameUp40')));
    const list = this.looks.get(userId) ?? [];
    if (list.length >= 30) return Promise.resolve(fail('too_many_looks', translate('avatar.mockAvatarServices.keepUp30SavedLooks')));
    const saved: SavedLook = { id: `mock-look-${(this.counter += 1)}`, name: trimmed, configVersion, outfit: clone(look.outfit), accessories: clone(look.accessories), createdAt: new Date().toISOString() };
    this.looks.set(userId, [saved, ...list]);
    return Promise.resolve(ok(clone(saved)));
  }

  remove({ userId, lookId }: { userId: string; lookId: string }): Promise<ServiceResult<true>> {
    this.looks.set(userId, (this.looks.get(userId) ?? []).filter((l) => l.id !== lookId));
    return Promise.resolve(ok(true as const));
  }
}

/** Packs from the bundled manifest (used in demo mode, and as the offline fallback). */
export class ManifestAvatarAssetService implements AvatarAssetService {
  readonly source = 'mock' as const;
  private readonly manifest: AssetManifest;

  constructor(manifest: AssetManifest) {
    this.manifest = manifest;
  }

  listPacks(): Promise<ServiceResult<AssetPackInfo[]>> {
    return Promise.resolve(
      ok(
        this.manifest.packs.map((p) => ({
          id: p.id,
          name: p.name,
          version: p.version,
          status: p.status,
          format: p.renderer === 'three' ? ('glb' as const) : ('svg' as const),
          license: p.license.name,
          sourceUrl: p.source,
        })),
      ),
    );
  }
}

/** Demo mode keeps the local capture file; nothing is uploaded. */
export class MockThumbnailService implements ThumbnailService {
  readonly source = 'mock' as const;
  upload({ image }: { userId: string; image: ThumbnailUpload }): Promise<ServiceResult<{ publicUrl: string; path: string }>> {
    return Promise.resolve(ok({ publicUrl: image.uri, path: image.uri }));
  }
}
