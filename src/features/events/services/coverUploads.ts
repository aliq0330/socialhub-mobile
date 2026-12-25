import type { SupabaseClient } from '@supabase/supabase-js';

import { publicAssetUrl } from '@/core/assets/publicUrl';
import { assetBaseUrl } from '@/core/config';
import { xhrUploadTransport } from '@/features/account/public';
import { KEEP_HEADER } from '@/shared/media';

import type { CoverUploads } from './supabase/supabaseEventsService';

const BUCKET = 'profile-covers';
const EXTENSION: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Event cover pictures, sent to my own folder of the public cover bucket. */
export function supabaseCoverUploads(client: SupabaseClient, url: string, anonKey: string): CoverUploads {
  return {
    async send(userId, image) {
      const extension = EXTENSION[image.mimeType];
      const token = (await client.auth.getSession()).data.session?.access_token;
      if (!extension || !token) return null;
      const path = `${userId}/event-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
      const response = await xhrUploadTransport({
        url: `${url.replace(/\/+$/, '')}/storage/v1/object/${BUCKET}/${path}`,
        headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'x-upsert': 'false', ...KEEP_HEADER },
        file: image,
      });
      return response.status >= 200 && response.status < 300 ? publicAssetUrl({ supabaseUrl: url, assetBaseUrl }, BUCKET, path) : null;
    },
  };
}
