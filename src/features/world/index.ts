import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { CHAT_MESSAGE_CARD_EXTENSION, type ChatMessageCard } from '@/features/chat/public';

import { GraphicsSettingsSection } from './components/GraphicsSettingsSection';
import { HomeHero } from './components/HomeHero';
import { MyRoomSection } from './components/MyRoomSection';
import { RoomInviteCard } from './components/RoomInviteCard';
import { manifest } from './manifest';
import { CodeJoinScreen as CodeJoinScreenBase } from './screens/CodeJoinScreen';
import { CreateRoomScreen as CreateRoomScreenBase } from './screens/CreateRoomScreen';
import { JoinRoomScreen as JoinRoomScreenBase } from './screens/JoinRoomScreen';
import { RoomsListScreen as RoomsListScreenBase } from './screens/RoomsListScreen';
import { WorldDiscoverScreen as WorldDiscoverScreenBase } from './screens/WorldDiscoverScreen';
import { WorldScreen as WorldScreenBase } from './screens/WorldScreen';
import { WorldVenueScreen as WorldVenueScreenBase } from './screens/WorldVenueScreen';

const roomCard: ChatMessageCard = { type: 'room_invite', component: RoomInviteCard };

export const worldModule: FeatureModule = {
  manifest,
  contributions: {
    homeHero: [{ id: 'world.home-hero', order: 0, component: HomeHero }],
    profileSections: [{ id: 'world.my-room', order: 10, component: withSectionGate(manifest.id, MyRoomSection) }],
    settingsSections: [{ id: 'world.graphics', order: 6, component: GraphicsSettingsSection }],
  },
  extensions: { [CHAT_MESSAGE_CARD_EXTENSION]: [roomCard] },
};

export const WorldDiscoverScreen = withModuleGate(manifest.id, WorldDiscoverScreenBase);
export const WorldVenueScreen = withModuleGate(manifest.id, WorldVenueScreenBase);
export const WorldRoomsScreen = withModuleGate(manifest.id, RoomsListScreenBase);
export const WorldCreateRoomScreen = withModuleGate(manifest.id, CreateRoomScreenBase);
export const WorldJoinRoomScreen = withModuleGate(manifest.id, JoinRoomScreenBase);
export const WorldCodeJoinScreen = withModuleGate(manifest.id, CodeJoinScreenBase);
export const WorldScreen = withModuleGate(manifest.id, WorldScreenBase);

// Public API for other modules.
export { WORLD_LAYOUTS_EXTENSION } from './layouts';
export type { WorldLayout } from './engine/types';
