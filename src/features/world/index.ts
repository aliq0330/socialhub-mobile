import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { CHAT_MESSAGE_CARD_EXTENSION, type ChatMessageCard } from '@/features/chat/public';

import { CreditsSection } from './components/CreditsSection';
import { GraphicsSettingsSection } from './components/GraphicsSettingsSection';
import { HomeHero } from './components/HomeHero';
import { MyRoomSection } from './components/MyRoomSection';
import { PresenceSection } from './components/PresenceSection';
import { RoomInviteCard } from './components/RoomInviteCard';
import { manifest } from './manifest';
import { CodeJoinScreen as CodeJoinScreenBase } from './screens/CodeJoinScreen';
import { CreateRoomScreen as CreateRoomScreenBase } from './screens/CreateRoomScreen';
import { CreditsScreen as CreditsScreenBase } from './screens/CreditsScreen';
import { JoinRoomScreen as JoinRoomScreenBase } from './screens/JoinRoomScreen';
import { RoomsListScreen as RoomsListScreenBase } from './screens/RoomsListScreen';
import { WorldDiscoverScreen as WorldDiscoverScreenBase } from './screens/WorldDiscoverScreen';
import { WorldScreen as WorldScreenBase } from './screens/WorldScreen';
import { WorldVenueScreen as WorldVenueScreenBase } from './screens/WorldVenueScreen';

const presenceSection: PublicProfileSection = { id: 'world.presence', order: 10, component: PresenceSection };
const roomCard: ChatMessageCard = { type: 'room_invite', component: RoomInviteCard };

export const worldModule: FeatureModule = {
  manifest,
  contributions: {
    homeHero: [{ id: 'world.home-hero', order: 0, component: HomeHero }],
    profileSections: [{ id: 'world.my-room', order: 10, component: withSectionGate(manifest.id, MyRoomSection) }],
    settingsAdvanced: [{ id: 'world.graphics', order: 6, component: GraphicsSettingsSection }, { id: 'world.credits', order: 90, component: CreditsSection }],
  },
  extensions: { [CHAT_MESSAGE_CARD_EXTENSION]: [roomCard], [PUBLIC_PROFILE_EXTENSION]: [presenceSection] },
};

export const WorldDiscoverScreen = withModuleGate(manifest.id, WorldDiscoverScreenBase);
export const WorldVenueScreen = withModuleGate(manifest.id, WorldVenueScreenBase);
export const WorldRoomsScreen = withModuleGate(manifest.id, RoomsListScreenBase);
export const WorldCreateRoomScreen = withModuleGate(manifest.id, CreateRoomScreenBase);
export const WorldJoinRoomScreen = withModuleGate(manifest.id, JoinRoomScreenBase);
export const WorldCreditsScreen = withModuleGate(manifest.id, CreditsScreenBase);
export const WorldCodeJoinScreen = withModuleGate(manifest.id, CodeJoinScreenBase);
export const WorldScreen = withModuleGate(manifest.id, WorldScreenBase);

// Public API for other modules.
export { WORLD_LAYOUTS_EXTENSION } from './layouts';
export type { WorldLayout } from './engine/types';
export { WORLD_STAGES_EXTENSION, type StageControls, type StageView, type WorldStage } from './stage';
export { WORLD_PLACES_EXTENSION, WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView, type WorldPlace } from './place';
export type { CrewMember, ScreenRect, WallScreen, WorldBoard, WorldMood, WorldShot } from './rendering/rendererRegistry';
export { countdown, roomTitle } from './engine/roomClock';
export { useRoomPrices } from './hooks/useRoomPrices';
export type { PlaceNews } from './hooks/useRoomChat';
export * as worldKit from './stageKit';
export type { RenderPlayer, RenderState, WorldEngine, WorldRendererProps } from './stageKit';
export { useWorldSessionStore } from './store/worldSessionStore';
export { useWorldContext } from './hooks';
export { useLiveVenues } from './hooks/useLiveVenues';
export type { LiveVenue } from './services/liveVenues';
export { GraphicsMenu } from './components/GraphicsMenu';
export { Joystick } from '@/shared/venue/Joystick';
