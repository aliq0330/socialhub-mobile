import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapAvatarError } from '../../errors.ts';
import type { AssetPackInfo } from '../../types/index.ts';
import type { AvatarAssetService, ThumbnailService, ThumbnailUpload } from '../avatarService.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export type AssetDbClient = Pick<SupabaseClient, 'from'>;

export class SupabaseAvatarAssetService implements AvatarAssetService {
  readonly source = 'supabase' as const;
  private readonly client: AssetDbClient;

  constructor(client: AssetDbClient) {
    this.client = client;
  }

  async listPacks(): Promise<ServiceResult<AssetPackInfo[]>> {
    try {
      const { data, error } = await this.client.from('avatar_assets').select('id, name, version, status, format, license, source_url').eq('kind', 'pack');
      if (error) {
        const mapped = mapAvatarError(error);
        return fail(mapped.code, mapped.message);
      }
      type Row = { id: string; name: string; version: string; status: AssetPackInfo['status']; format: AssetPackInfo['format']; license: string; source_url: string | null };
      return ok(((data ?? []) as Row[]).map((r) => ({ id: r.id, name: r.name, version: r.version, status: r.status, format: r.format, license: r.license, sourceUrl: r.source_url })));
    } catch (error) {
      const mapped = mapAvatarError(error);
      return fail(mapped.code, mapped.message);
    }
  }
}

/** Same shape as the account module's upload transport; kept local so features stay independent. */
export type UploadFn = (request: {
  url: string;
  headers: Record<string, string>;
  file: { uri: string; mimeType: string };
}) => Promise<{ status: number; body: string }>;

export interface ThumbnailDeps {
  supabaseUrl: string;
  anonKey: string;
  getAccessToken: () => Promise<string | null>;
  upload: UploadFn;
  now?: () => number;
}

const MAX_THUMBNAIL_BYTES = 1024 * 1024;

/** Avatar thumbnails (PNG) in the `avatar-thumbnails` bucket, inside the user's own folder. */
export class SupabaseThumbnailService implements ThumbnailService {
  readonly source = 'supabase' as const;
  private readonly deps: ThumbnailDeps;

  constructor(deps: ThumbnailDeps) {
    this.deps = deps;
  }

  async upload({ userId, image }: { userId: string; image: ThumbnailUpload }): Promise<ServiceResult<{ publicUrl: string; path: string }>> {
    if (image.sizeBytes > MAX_THUMBNAIL_BYTES) return fail('file_too_large', translate('avatar.supabaseAssetAndThumbnail.previewImageTooLarge'));
    const token = await this.deps.getAccessToken();
    if (!token) return fail('not_signed_in', translate('common.shared.signContinue'));
    const base = this.deps.supabaseUrl.replace(/\/+$/, '');
    const path = `${userId}/${(this.deps.now ?? Date.now)()}.png`;
    try {
      const response = await this.deps.upload({
        url: `${base}/storage/v1/object/avatar-thumbnails/${path}`,
        headers: { apikey: this.deps.anonKey, Authorization: `Bearer ${token}`, 'x-upsert': 'false' },
        file: { uri: image.uri, mimeType: 'image/png' },
      });
      if (response.status === 0) return fail('network', translate('avatar.supabaseAssetAndThumbnail.internetConnectionServerCouldReached'));
      if (response.status === 401 || response.status === 403) return fail('forbidden', translate('avatar.supabaseAssetAndThumbnail.onlyUploadOwnAvatar'));
      if (response.status < 200 || response.status >= 300) return fail('upload_failed', translate('avatar.supabaseAssetAndThumbnail.previewImageCouldUploaded'));
    } catch {
      return fail('network', translate('avatar.supabaseAssetAndThumbnail.internetConnectionServerCouldReached'));
    }
    return ok({ path, publicUrl: `${base}/storage/v1/object/public/avatar-thumbnails/${path}` });
  }
}
