import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

import type { CommunityService } from './communityService';
import { MockCommunityService } from './mock/mockCommunityService';
import { SupabaseCommunityService } from './supabase/supabaseCommunityService';

/** The one place that chooses between the real backend and the labelled demo communities. */
function createService(): CommunityService {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) return new SupabaseCommunityService(supabase);
  return new MockCommunityService();
}

export const communityService: CommunityService = createService();
export const isDemoCommunities = communityService.source === 'mock';
