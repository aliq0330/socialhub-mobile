import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

import { MockCreatorConfigService, SupabaseCreatorConfigService, type CreatorConfigService } from './creatorService';

/** Real backend when Supabase is configured, in-memory demo otherwise (same rule as the other avatar services). */
export const creatorConfigService: CreatorConfigService =
  isSupabaseConfigured && supabase && supabaseConfig.configured ? new SupabaseCreatorConfigService(supabase) : new MockCreatorConfigService();
