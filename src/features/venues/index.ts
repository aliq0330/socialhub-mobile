import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const venuesModule: FeatureModule = { manifest };

// Public API for other modules.
export { useOpenVenueTypes, useVenueTypes } from './hooks';
export { VENUE_DEFINITIONS_EXTENSION } from './types';
export type { VenueDefinition, VenueEvent, RoomView } from './engine';
