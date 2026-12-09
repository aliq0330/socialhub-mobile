import { withModuleGate, type FeatureModule } from '@/core/modules';

import { LiveWorldSection } from './components/LiveWorldSection';
import { manifest } from './manifest';
import { CharacterLabScreen as CharacterLabScreenBase } from './screens/CharacterLabScreen';
import { CreateRoomScreen as CreateRoomScreenBase } from './screens/CreateRoomScreen';
import { EventDetailScreen as EventDetailScreenBase } from './screens/EventDetailScreen';
import { EventNewScreen as EventNewScreenBase } from './screens/EventNewScreen';
import { EventsScreen as EventsScreenBase } from './screens/EventsScreen';
import { JoinRoomScreen as JoinRoomScreenBase } from './screens/JoinRoomScreen';
import { RoomsListScreen as RoomsListScreenBase } from './screens/RoomsListScreen';
import { WorldDiscoverScreen as WorldDiscoverScreenBase } from './screens/WorldDiscoverScreen';
import { WorldScreen as WorldScreenBase } from './screens/WorldScreen';
import { WorldVenueScreen as WorldVenueScreenBase } from './screens/WorldVenueScreen';

export const worldModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'world.live-world', order: 6, component: LiveWorldSection }],
  },
};

export const WorldDiscoverScreen = withModuleGate(manifest.id, WorldDiscoverScreenBase);
export const WorldVenueScreen = withModuleGate(manifest.id, WorldVenueScreenBase);
export const WorldRoomsScreen = withModuleGate(manifest.id, RoomsListScreenBase);
export const WorldCreateRoomScreen = withModuleGate(manifest.id, CreateRoomScreenBase);
export const WorldJoinRoomScreen = withModuleGate(manifest.id, JoinRoomScreenBase);
export const WorldCharacterLabScreen = withModuleGate(manifest.id, CharacterLabScreenBase);
export const WorldScreen = withModuleGate(manifest.id, WorldScreenBase);
export const WorldEventsScreen = withModuleGate(manifest.id, EventsScreenBase);
export const WorldEventDetailScreen = withModuleGate(manifest.id, EventDetailScreenBase);
export const WorldEventNewScreen = withModuleGate(manifest.id, EventNewScreenBase);

// Public API for other modules.
export { WORLD_LAYOUTS_EXTENSION } from './layouts';
export type { WorldLayout } from './engine/types';
