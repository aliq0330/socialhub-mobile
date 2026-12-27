// Small surface other modules (communities, events, venues) may import. No module wiring, no screens.
export { ChatRoomView } from './components/ChatRoomView';
export { can, assignableRoles, outranks, type PermissionScope, type Role } from './domain/permissions';
export { chatServices, isDemoChat, newMessageId } from './services';
export type { Conversation, ConversationMember, ChatMessage } from './types';
export { CHAT_MESSAGE_CARD_EXTENSION, CHAT_PERSON_EXTENSION, type ChatPersonSection, type ChatMessageCard, type ChatMessageCardProps } from './messageCards';
export { roomInviteIn } from './domain/roomInvite';
