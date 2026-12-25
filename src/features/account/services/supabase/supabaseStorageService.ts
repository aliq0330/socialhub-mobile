import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { KEEP_HEADER } from '../../../../shared/media/photoRules.ts';
import { mapUploadStatus } from '../../errors.ts';
import type { ImageKind, UploadedImage } from '../../types/index.ts';
import { extensionForMime, validateImage } from '../../validation.ts';
import { BUCKETS, type StorageService, type UploadImageInput } from '../storageService.ts';
import { assetPathFromUrl, publicAssetUrl } from '../../../../core/assets/publicUrl.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export type StorageClient = Pick<SupabaseClient, 'auth' | 'storage'>;

export interface UploadRequest {
  url: string;
  headers: Record<string, string>;
  file: { uri: string; mimeType: string };
  onProgress?: (fraction: number) => void;
}

/** Sends the file. The React Native implementation uses XHR so progress can be reported. */
export type UploadTransport = (request: UploadRequest) => Promise<{ status: number; body: string }>;

export interface SupabaseStorageDeps {
  client: StorageClient;
  supabaseUrl: string;
  anonKey: string;
  /** CDN / object-store base for public files (`src/core/assets`). Null or missing = Supabase Storage addresses. */
  assetBaseUrl?: string | null;
  transport: UploadTransport;
  /** Injected for deterministic tests. */
  now?: () => number;
  random?: () => string;
}

/** Profile photos in Supabase Storage. Bucket policies restrict every write to the owner's folder. */
export class SupabaseStorageService implements StorageService {
  readonly source = 'supabase' as const;
  private readonly now: () => number;
  private readonly random: () => string;

  private readonly deps: SupabaseStorageDeps;

  constructor(deps: SupabaseStorageDeps) {
    this.deps = deps;
    this.now = deps.now ?? (() => Date.now());
    this.random = deps.random ?? (() => Math.random().toString(36).slice(2, 10));
  }

  async uploadImage({ kind, userId, image, onProgress }: UploadImageInput): Promise<ServiceResult<UploadedImage>> {
    const problem = validateImage(image, kind);
    if (problem) return fail('invalid_image', problem);
    const mimeType = (image.mimeType ?? '').toLowerCase();

    const { data, error } = await this.deps.client.auth.getSession();
    const token = data.session?.access_token;
    if (error || !token) return fail('not_signed_in', translate('profile.supabaseStorageService.signUploadPhoto'));

    const bucket = BUCKETS[kind];
    // The first path segment is the user id: the storage policy compares it with the signed-in user.
    const path = `${userId}/${this.now()}-${this.random()}.${extensionForMime(mimeType)}`;
    const base = this.deps.supabaseUrl.replace(/\/+$/, '');

    try {
      const response = await this.deps.transport({
        url: `${base}/storage/v1/object/${bucket}/${path}`,
        headers: { apikey: this.deps.anonKey, Authorization: `Bearer ${token}`, 'x-upsert': 'false', ...KEEP_HEADER },
        file: { uri: image.uri, mimeType },
        onProgress,
      });
      if (response.status < 200 || response.status >= 300) {
        const mapped = mapUploadStatus(response.status, response.body);
        return fail(mapped.code, mapped.message);
      }
    } catch (cause) {
      const mapped = mapUploadStatus(0, cause instanceof Error ? cause.message : '');
      return fail(mapped.code, mapped.message);
    }

    onProgress?.(1);
    const publicUrl = publicAssetUrl(this.bases(), bucket, path);
    return ok({ bucket, path, publicUrl });
  }

  async deleteImage({ kind, userId, path }: { kind: ImageKind; userId: string; path: string }): Promise<ServiceResult<true>> {
    if (!path.startsWith(`${userId}/`)) return fail('forbidden', translate('profile.supabaseStorageService.onlyDeleteOwnPhotos'));
    try {
      const { error } = await this.deps.client.storage.from(BUCKETS[kind]).remove([path]);
      if (error) return fail('delete_failed', translate('profile.supabaseStorageService.oldPhotoCouldRemoved'));
      return ok(true as const);
    } catch {
      return fail('network', translate('profile.supabaseStorageService.internetConnectionServerCouldReached'));
    }
  }

  pathFromPublicUrl(kind: ImageKind, url: string | null): string | null {
    return assetPathFromUrl(this.bases(), BUCKETS[kind], url);
  }

  private bases() {
    return { supabaseUrl: this.deps.supabaseUrl, assetBaseUrl: this.deps.assetBaseUrl ?? null };
  }
}
