import type { SupabaseClient } from '@supabase/supabase-js';

import { xhrUploadTransport } from '@/features/account/public';
import { newMessageId } from '@/features/chat/public';
import { KEEP_HEADER } from '@/shared/media';

import type { CommunityImage } from '../types';

const BUCKET = 'community-media';
const EXTENSION: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const SIGNED_URL_SECONDS = 3600;

export interface CommunityImages {
  urls(paths: readonly string[]): Promise<Record<string, string>>;
  upload(communityId: string, image: CommunityImage): Promise<string | null>;
}

/** Covers and logos: a private bucket, one folder per community. Who may read or write it is decided by storage rules. */
export function supabaseCommunityImages(client: SupabaseClient, url: string, anonKey: string): CommunityImages {
  return {
    async urls(paths) {
      const { data } = await client.storage.from(BUCKET).createSignedUrls([...paths], SIGNED_URL_SECONDS);
      const out: Record<string, string> = {};
      for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
      return out;
    },
    async upload(communityId, image) {
      const extension = EXTENSION[image.mimeType];
      const token = (await client.auth.getSession()).data.session?.access_token;
      if (!extension || !token) return null;
      const path = `${communityId}/${newMessageId()}.${extension}`;
      const response = await xhrUploadTransport({
        url: `${url.replace(/\/+$/, '')}/storage/v1/object/${BUCKET}/${path}`,
        headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'x-upsert': 'false', ...KEEP_HEADER },
        file: { uri: image.uri, mimeType: image.mimeType },
      });
      return response.status >= 200 && response.status < 300 ? path : null;
    },
  };
}
