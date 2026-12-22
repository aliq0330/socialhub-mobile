import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

import { supabaseCoverUploads } from './coverUploads';
import type { EventsService } from './eventsService';
import { SupabaseEventsService } from './supabase/supabaseEventsService';
import { unavailableEventsService } from './unavailableEventsService';

/** The one place that chooses the backend. No backend means no events, never made-up ones. */
function createService(): EventsService {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) return new SupabaseEventsService(supabase, supabaseCoverUploads(supabase, supabaseConfig.url, supabaseConfig.anonKey));
  return unavailableEventsService;
}

export const eventsService: EventsService = createService();
export type { EventsService, JoinOutcome } from './eventsService';
