import { withModuleGate, type FeatureModule } from '@/core/modules';

import { VirtualPlacesSection } from './components/VirtualPlacesSection';
import { manifest } from './manifest';
import { VenueDetailScreen as VenueDetailScreenBase } from './screens/VenueDetailScreen';
import { VenueRoomScreen as VenueRoomScreenBase } from './screens/VenueRoomScreen';
import { VirtualPlacesScreen as VirtualPlacesScreenBase } from './screens/VirtualPlacesScreen';

export const venuesModule: FeatureModule = {
  manifest,
  contributions: {
    // Shows between the welcome card and the first content sections of Home.
    homeSections: [{ id: 'venues.virtual-places', order: 25, component: VirtualPlacesSection }],
  },
};

export const VirtualPlacesScreen = withModuleGate(manifest.id, VirtualPlacesScreenBase);
export const VenueDetailScreen = withModuleGate(manifest.id, VenueDetailScreenBase);
export const VenueRoomScreen = withModuleGate(manifest.id, VenueRoomScreenBase);

// Public API for other modules.
export { useVenueTypes } from './hooks';
export { registerRenderer, type VenueRenderer, type VenueRendererProps } from './rendering';
export { VENUE_DEFINITIONS_EXTENSION } from './types';
export type { VenueDefinition, VenueEvent, RoomView } from './engine';
