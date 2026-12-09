import { withModuleGate, type FeatureModule } from '@/core/modules';

import { manifest } from './manifest';
import { MessagesScreen as MessagesScreenBase } from './screens/MessagesScreen';

export const chatModule: FeatureModule = { manifest };

export const MessagesScreen = withModuleGate(manifest.id, MessagesScreenBase);
export { useConversations } from './hooks/useConversations';
export type { Conversation } from './types';
