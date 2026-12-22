import { withModuleGate, type FeatureModule } from '@/core/modules';

import { CreditsSection } from './components/CreditsSection';
import { GraphicsSettingsSection } from './components/GraphicsSettingsSection';
import { LiveWorldSection } from './components/LiveWorldSection';
import { manifest } from './manifest';
import { CreateRoomScreen as CreateRoomScreenBase } from './screens/CreateRoomScreen';
import { CreditsScreen as CreditsScreenBase } from './screens/CreditsScreen';
import { JoinRoomScreen as JoinRoomScreenBase } from './screens/JoinRoomScreen';
import { RoomsListScreen as RoomsListScreenBase } from './screens/RoomsListScreen';
import { WorldDiscoverScreen as WorldDiscoverScreenBase } from './screens/WorldDiscoverScreen';
import { WorldScreen as WorldScreenBase } from './screens/WorldScreen';
import { WorldVenueScreen as WorldVenueScreenBase } from './screens/WorldVenueScreen';

export const worldModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'world.live-world', order: 2, component: LiveWorldSection }],
    settingsSections: [{ id: 'world.graphics', order: 6, component: GraphicsSettingsSection }, { id: 'world.credits', order: 90, component: CreditsSection }],
  },
};

export const WorldDiscoverScreen = withModuleGate(manifest.id, WorldDiscoverScreenBase);
export const WorldVenueScreen = withModuleGate(manifest.id, WorldVenueScreenBase);
export const WorldRoomsScreen = withModuleGate(manifest.id, RoomsListScreenBase);
export const WorldCreateRoomScreen = withModuleGate(manifest.id, CreateRoomScreenBase);
export const WorldJoinRoomScreen = withModuleGate(manifest.id, JoinRoomScreenBase);
export const WorldCreditsScreen = withModuleGate(manifest.id, CreditsScreenBase);
export const WorldScreen = withModuleGate(manifest.id, WorldScreenBase);

// Public API for other modules.
export { WORLD_LAYOUTS_EXTENSION } from './layouts';
export type { WorldLayout } from './engine/types';
