import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

import { assetManifest } from '../assets';

import type { AvatarAssetService, AvatarService, OutfitService, SavedLooksService, ThumbnailService } from './avatarService';
import { ManifestAvatarAssetService, MockAvatarService, MockOutfitService, MockSavedLooksService, MockThumbnailService } from './mock/mockAvatarServices';
import { SupabaseAvatarAssetService, SupabaseThumbnailService } from './supabase/supabaseAssetAndThumbnail';
import { SupabaseAvatarService, SupabaseOutfitService, SupabaseSavedLooksService } from './supabase/supabaseAvatarService';
import { xhrUploadTransport } from '@/features/account/public';

export interface AvatarServices {
  avatars: AvatarService;
  outfits: OutfitService;
  looks: SavedLooksService;
  assets: AvatarAssetService;
  thumbnails: ThumbnailService;
}

/** The one place that chooses between the real backend and the in-memory demo implementation. */
function createServices(): AvatarServices {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) {
    const client = supabase;
    return {
      avatars: new SupabaseAvatarService(client),
      outfits: new SupabaseOutfitService(client),
      looks: new SupabaseSavedLooksService(client),
      assets: new SupabaseAvatarAssetService(client),
      thumbnails: new SupabaseThumbnailService({
        supabaseUrl: supabaseConfig.url,
        anonKey: supabaseConfig.anonKey,
        getAccessToken: async () => (await client.auth.getSession()).data.session?.access_token ?? null,
        upload: xhrUploadTransport,
      }),
    };
  }
  return {
    avatars: new MockAvatarService(),
    outfits: new MockOutfitService(),
    looks: new MockSavedLooksService(),
    assets: new ManifestAvatarAssetService(assetManifest),
    thumbnails: new MockThumbnailService(),
  };
}

export const avatarServices: AvatarServices = createServices();
