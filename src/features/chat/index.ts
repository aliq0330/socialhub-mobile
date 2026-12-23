import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';
import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';

import { InboxRuntime as InboxRuntimeBase } from './components/InboxRuntime';
import { MessageUserSection } from './components/MessageUserSection';
import { NotificationBell } from './components/NotificationBell';

import { manifest } from './manifest';
import { ChatNotificationsScreen as ChatNotificationsScreenBase } from './screens/ChatNotificationsScreen';
import { ChatPhotoScreen as ChatPhotoScreenBase } from './screens/ChatPhotoScreen';
import { ChatSearchScreen as ChatSearchScreenBase } from './screens/ChatSearchScreen';
import { ChatScreen as ChatScreenBase } from './screens/ChatScreen';
import { GroupInfoScreen as GroupInfoScreenBase } from './screens/GroupInfoScreen';
import { JoinGroupScreen as JoinGroupScreenBase } from './screens/JoinGroupScreen';
import { MessagesScreen as MessagesScreenBase } from './screens/MessagesScreen';
import { NewChatScreen as NewChatScreenBase } from './screens/NewChatScreen';
import { NewGroupScreen as NewGroupScreenBase } from './screens/NewGroupScreen';

const messageSection: PublicProfileSection = { id: 'chat.message', order: 10, area: 'actions', component: MessageUserSection };

export const chatModule: FeatureModule = {
  manifest,
  contributions: { homeHeaderActions: [{ id: 'chat.notification-bell', order: 10, component: withSectionGate(manifest.id, NotificationBell) }] },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [messageSection] },
};

export const MessagesScreen = withModuleGate(manifest.id, MessagesScreenBase);
export const ChatScreen = withModuleGate(manifest.id, ChatScreenBase);
export const ChatPhotoScreen = withModuleGate(manifest.id, ChatPhotoScreenBase);
export const ChatSearchScreen = withModuleGate(manifest.id, ChatSearchScreenBase);
export const NewChatScreen = withModuleGate(manifest.id, NewChatScreenBase);
export const NewGroupScreen = withModuleGate(manifest.id, NewGroupScreenBase);
export const GroupInfoScreen = withModuleGate(manifest.id, GroupInfoScreenBase);
export const JoinGroupScreen = withModuleGate(manifest.id, JoinGroupScreenBase);
export const ChatNotificationsScreen = withModuleGate(manifest.id, ChatNotificationsScreenBase);
export const InboxRuntime = withSectionGate(manifest.id, InboxRuntimeBase);
export { useConversations, useInboxCounts } from './hooks/chatQueries';
export { chatChannelsService, type ChatChannelsService } from './services/channelsService';
export type { ChatChannelRef, ChatScope, Conversation } from './types';
