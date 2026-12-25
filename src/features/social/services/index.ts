import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { xhrUploadTransport } from '@/features/account/public';
import { supabase } from '@/services/supabase/client';
import { smallCopy } from '@/shared/media';
import { newId } from '@/shared/utils/id';

import type { PostsService } from './postsService';
import { SupabasePostsService } from './supabase/supabasePostsService';
import { unavailablePostsService } from './unavailablePostsService';

/** The one place that chooses the backend. No backend means no posts, never made-up ones. */
function createService(): PostsService {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) {
    return new SupabasePostsService({ client: supabase, supabaseUrl: supabaseConfig.url, anonKey: supabaseConfig.anonKey, transport: xhrUploadTransport, randomId: newId, smallCopy });
  }
  return unavailablePostsService;
}

export const postsService: PostsService = createService();
export type { PostsService, PublishInput } from './postsService';
export { newId as newPostId };
