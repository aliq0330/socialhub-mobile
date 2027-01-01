// Small surface other modules (communities, events, venues) may import. No module wiring, no screens.
export { ChatRoomView } from './components/ChatRoomView';
export { can, assignableRoles, outranks, type PermissionScope, type Role } from './domain/permissions';
export { chatServices, isDemoChat, newMessageId } from './services';
export type { Conversation, ConversationMember, ChatMessage } from './types';
export { CHAT_MESSAGE_CARD_EXTENSION, CHAT_PERSON_EXTENSION, type ChatPersonSection, type ChatMessageCard, type ChatMessageCardProps } from './messageCards';
export { chatBelow } from './domain/openChat';
export { roomInviteIn, roomInviteLink } from './domain/roomInvite';
export { CHAT_SHARE_CARD_EXTENSION, type ChatShareCard } from './messageCards';
export type { ChatShare } from './domain/share';
export { CHAT_ATTACHED_CARD_EXTENSION, CHAT_PANEL_EXTENSION, type ChatAttachedCard, type ChatAttachedCardProps, type ChatPanel, type ChatPanelProps } from './messageCards';
export { ShareSheet } from './components/ShareSheet';
export { ShareCard, SHARE_CARD_WIDTH } from './components/ShareCard';
// The one line of messages and news (the inbox topic), for the notifications module.
export type { ChatNotification } from './types';
export { isLookingAt, isQuietPlace, newestIncoming, staleAfter } from './domain/inbox';
export { refreshInbox, useInboxCounts, useNotifications } from './hooks/chatQueries';
export { catchUpConversations, knownConversation, syncConversations } from './hooks/conversationSync';
export { ConversationFace, useMessageWords, usePreview } from './components/ConversationRow';
// Catpa's moving stickers, for the talk at a game's table.
export { StickerView } from './components/StickerView';
export { STICKERS, stickerForEmoji, type StickerId } from './domain/stickers';
