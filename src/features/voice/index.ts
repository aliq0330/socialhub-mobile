import { withModuleGate, type FeatureModule } from '@/core/modules';

import { ActiveRoomsSection } from './components/ActiveRoomsSection';
import { manifest } from './manifest';
import { RoomDetailsScreen as RoomDetailsScreenBase } from './screens/RoomDetailsScreen';
import { VoiceRoomsScreen as VoiceRoomsScreenBase } from './screens/VoiceRoomsScreen';

export const voiceModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'voice.active-rooms', order: 10, component: ActiveRoomsSection }],
  },
};

export const VoiceRoomsScreen = withModuleGate(manifest.id, VoiceRoomsScreenBase);
export const RoomDetailsScreen = withModuleGate(manifest.id, RoomDetailsScreenBase);
export { VoiceDock, type VoiceFace } from './live/VoiceDock';
export { useActiveRooms, useVoiceRoom } from './hooks/useVoiceRooms';
export type { VoiceRoom, VoiceTransport } from './types';
