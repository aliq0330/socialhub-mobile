import { isSupabaseConfigured, supabaseConfig } from '@/core/config';
import { supabase } from '@/services/supabase/client';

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
export function newActionId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export type { CreateRoomInput, GamesService, RealtimeStatus } from './gamesService';
