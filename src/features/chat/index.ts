import { withModuleGate, type FeatureModule } from '@/core/modules';

import { manifest } from './manifest';
import { MessagesScreen as MessagesScreenBase } from './screens/MessagesScreen';

export const chatModule: FeatureModule = { manifest };

export const MessagesScreen = withModuleGate(manifest.id, MessagesScreenBase);
export { useConversations } from './hooks/useConversations';
export { chatChannelsService, type ChatChannelsService } from './services/channelsService';
export type { ChatChannelRef, ChatScope, Conversation } from './types';
