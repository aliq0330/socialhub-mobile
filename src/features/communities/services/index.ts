import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

import { supabaseCommunityImages } from './communityImages';
import type { CommunityService } from './communityService';
import { MockCommunityService } from './mock/mockCommunityService';
import { SupabaseCommunityService } from './supabase/supabaseCommunityService';

/** The one place that chooses between the real backend and the labelled demo communities. */
function createService(): CommunityService {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) return new SupabaseCommunityService(supabase, supabaseCommunityImages(supabase, supabaseConfig.url, supabaseConfig.anonKey));
  return new MockCommunityService();
}

export const communityService: CommunityService = createService();
export const isDemoCommunities = communityService.source === 'mock';
