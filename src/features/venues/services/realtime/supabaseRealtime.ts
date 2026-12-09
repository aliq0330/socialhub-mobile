import type { VenueEvent } from '../../engine/venue-core/events.ts';
import type { VenueRealtimeTransport } from '../../engine/venue-core/ports.ts';

/**
 * FUTURE PRODUCTION SERVICES (not implemented in Phase 1.1).
 *
 * Planned mapping of the engine ports onto Supabase:
 *
 *   one Realtime channel per room        -> `venueChannelName(roomId)`
 *   who is here (PresenceState)          -> Realtime Presence (key = userId)
 *   room events (VenueEvent)             -> Realtime Broadcast, event name = VenueEvent['type']
 *   rooms / participants / bans / roles  -> Postgres tables with RLS (source of truth)
 *   authoritative rule enforcement       -> Postgres functions / Edge Functions that reuse the
 *                                           rules in `engine/venue-room` (clients never decide)
 *
 * Until that exists, the app uses the in-memory MOCK backend and labels its
 * data as simulated. These stubs fail loudly instead of pretending to work.
 */

export class VenueBackendNotImplementedError extends Error {
  constructor(operation: string) {
    super(`Virtual venues realtime backend is not implemented yet (${operation}). The app is using mock data.`);
    this.name = 'VenueBackendNotImplementedError'; // i18n-ignore: error class name, never shown
  }
}

export function venueChannelName(roomId: string): string {
  return `venue:room:${roomId}`;
}

/** Event names a Broadcast subscriber should listen for. */
export const VENUE_BROADCAST_EVENT = 'venue-event' satisfies string;

export function createSupabaseVenueTransport(): VenueRealtimeTransport {
  const notImplemented = (operation: string): never => {
    throw new VenueBackendNotImplementedError(operation);
  };
  return {
    connect: async () => notImplemented('connect'),
    disconnect: async () => notImplemented('disconnect'),
    trackPresence: async () => notImplemented('trackPresence'),
    onPresenceSync: () => notImplemented('onPresenceSync'),
    broadcast: async (_roomId: string, _event: VenueEvent) => notImplemented('broadcast'),
    onEvent: () => notImplemented('onEvent'),
  };
}
