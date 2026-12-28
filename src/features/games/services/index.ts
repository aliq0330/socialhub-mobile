import { gamesLiveProvider, isSupabaseConfigured, roomsUrl, supabaseConfig } from '@/core/config';
import { GAMES_URL } from '@/core/relay/addresses';
import { createLive } from '@/core/relay/openLive';
import { TopicLine } from '@/core/relay/topicLine';
import { supabase } from '@/services/supabase/client';
import { newId } from '@/shared/utils/id';

import type { GamesService } from './gamesService';
import { SupabaseGamesService, type LivePictures } from './supabase/supabaseGamesService';
import { unavailableGamesService } from './unavailableGamesService';

/** Ghosts and drawings through the relay on Cloudflare (docs/ROOMS-SERVER.md). A stroke waits for the line, an old car is worthless. */
const throughRelay: LivePictures = <P extends object>(topic: string, onPacket: (raw: unknown) => void) =>
  new TopicLine<P>({
    url: roomsUrl,
    topic,
    onPacket,
    hold: topic.endsWith(':ghost') || topic.endsWith(':lobby') || topic.endsWith(':stage') ? 0 : 64,
    getAccessToken: async () => (await supabase?.auth.getSession())?.data.session?.access_token ?? null,
  });

/** The one place that chooses the backend. No backend means no games, never made-up ones. */
function createService(): GamesService {
  if (isSupabaseConfigured && supabase && supabaseConfig.configured) return new SupabaseGamesService(supabase, gamesLiveProvider === 'cloudflare' ? throughRelay : null, createLive(supabase), `${GAMES_URL}/table`, `${GAMES_URL.replace(/^ws/, 'http')}/race`);
  return unavailableGamesService;
}

export const gamesService: GamesService = createService();

/** Client action id (idempotency key of a move). Not a secret. */
export const newActionId: () => string = newId;

export type { CreateRoomInput, GamesService, RealtimeStatus } from './gamesService';
