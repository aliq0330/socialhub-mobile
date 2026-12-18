import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';
import { newId } from '@/shared/utils/id';

import type { GamesService } from './gamesService';
import { SupabaseGamesService } from './supabase/supabaseGamesService';
import { unavailableGamesService } from './unavailableGamesService';

/** The one place that chooses the backend. No backend means no games, never made-up ones. */
function createService(): GamesService {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) return new SupabaseGamesService(supabase);
  return unavailableGamesService;
}

export const gamesService: GamesService = createService();

/** Client action id (idempotency key of a move). Not a secret. */
export const newActionId: () => string = newId;

export type { CreateRoomInput, GamesService, RealtimeStatus } from './gamesService';
