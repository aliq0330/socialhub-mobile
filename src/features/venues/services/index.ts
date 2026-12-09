import { moduleRegistry } from '@/core/modules';
import { chatChannelsService } from '@/features/chat';
import { queryClient } from '@/services/queryClient';

import {
  PresenceTracker,
  VenueRegistry,
  createRuntime,
  registerBuiltInVenues,
  type DataSourceInfo,
  type RoomChatPort,
  type VenueDefinition,
  type VenuePresenceService,
  type VenueRoomService,
} from '../engine';
import { VENUE_DEFINITIONS_EXTENSION } from '../types';

import { venueKeys } from './keys';
import { DEMO_ROOMS, InMemoryVenueBackend } from './mock';
import { translate } from '../../../core/i18n/translate.ts';

export { venueKeys } from './keys';

/**
 * Registry of venue TYPES for this app. Wired to the app's module registry so a
 * venue that `requires` a module becomes unavailable when that module is off.
 */
export const venueRegistry = new VenueRegistry({
  isModuleAvailable: (moduleId) => moduleRegistry.isAvailable(moduleId),
});
registerBuiltInVenues(venueRegistry);

/**
 * Venue types contributed by OTHER modules through the `venues.definitions`
 * extension point. Call when the module registry changes; it is idempotent.
 */
export function syncVenueExtensions(): void {
  const problems = venueRegistry.syncExtensions(moduleRegistry.getExtensions<VenueDefinition>(VENUE_DEFINITIONS_EXTENSION));
  if (__DEV__) for (const problem of problems) console.warn(`[venues] ${problem.venueId}: ${problem.message}`);
}

/** Text chat comes from the EXISTING chat module; venues only keep a channel reference. */
const chatPort: RoomChatPort = {
  async ensureRoomChannel(roomId, title) {
    if (!moduleRegistry.isAvailable('chat')) throw new Error(translate('venues.index.chatModuleAvailable'));
    return chatChannelsService.ensureChannel({ kind: 'venue-room', id: roomId, title });
  },
};

export interface VenueServices {
  rooms: VenueRoomService;
  presence: VenuePresenceService;
  dataSource: DataSourceInfo;
}

/**
 * Service factory. Today it always returns the in-memory MOCK backend with
 * simulated rooms. When the Supabase Realtime implementation exists (see
 * `services/realtime`), this is the single place that switches to it, e.g. by
 * `isSupabaseConfigured`, and nothing else in the app changes.
 */
function createVenueServices(): VenueServices {
  const runtime = createRuntime();
  const presence = new PresenceTracker(runtime, { idleAfterMs: 45_000, disconnectAfterMs: 90_000 });
  const backend = new InMemoryVenueBackend({ registry: venueRegistry, runtime, presence, chat: chatPort });
  backend.seed(DEMO_ROOMS);
  // Any change (like a realtime push in production) refreshes cached queries.
  backend.subscribe(() => void queryClient.invalidateQueries({ queryKey: venueKeys.all }));
  return { rooms: backend, presence: backend, dataSource: backend.dataSource };
}

export const venueServices: VenueServices = createVenueServices();
