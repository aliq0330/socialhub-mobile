import { hintsProvider, roomsUrl } from '../config';

import { relayLive, supabaseLive, type LiveClient, type OpenLive } from './live.ts';

/** How this app listens to the database's hints (`EXPO_PUBLIC_HINTS_PROVIDER`). `standIn`: another way to listen while the relay is away. */
export function createLive(client: LiveClient, standIn: OpenLive = supabaseLive(client)): OpenLive {
  if (hintsProvider === 'supabase') return standIn;
  return relayLive({ url: roomsUrl, standIn, getAccessToken: async () => (await client.auth.getSession()).data.session?.access_token ?? null });
}
