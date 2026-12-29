import type { ComponentType } from 'react';
import { useMemo } from 'react';

import { moduleRegistry, useModuleRegistryVersion } from '@/core/modules';
import type { ColorPalette } from '@/core/theme';

import type { ChatShare } from './domain/share';
import type { ConversationMember } from './types';

/**
 * Extension point: a module draws the inside of a chat bubble for a message type it owns, without chat importing that module.
 * Today only `game_invite` (the games module's shared room card). If no module provides a card (module off), the bubble
 * shows the message text instead.
 */
export const CHAT_MESSAGE_CARD_EXTENSION = 'chat.messageCard';

export interface ChatMessageCardProps {
  messageId: string;
  /** The message's metadata as the server stored it (for game_invite: room id and game id). */
  roomId: string;
  gameId: string;
  mine: boolean;
}

export interface ChatMessageCard {
  /** `room_invite`: a text message with a link to a 3D room (`gameId` is then the venue id). */
  type: 'game_invite' | 'room_invite';
  component: ComponentType<ChatMessageCardProps>;
}

/** Extension point: the card of something shared into a chat (`domain/share.ts`), drawn by the module that owns it, inside `ShareCard`. */
export const CHAT_SHARE_CARD_EXTENSION = 'chat.shareCard';

export interface ChatShareCard<K extends ChatShare['kind']> {
  kind: K;
  component: ComponentType<{ share: Extract<ChatShare, { kind: K }>; mine: boolean }>;
}

/** Extension point: a module adds something about me and the other person to the info page of a direct chat (the bond, from the games module). */
export const CHAT_PERSON_EXTENSION = 'chat.person';

export interface ChatPersonSection {
  id: string;
  order: number;
  component: ComponentType<{ userId: string }>;
}

export function useChatPersonSections(): ChatPersonSection[] {
  const version = useModuleRegistryVersion();
  return useMemo(
    () => moduleRegistry.getExtensions<ChatPersonSection>(CHAT_PERSON_EXTENSION).sort((a, b) => a.order - b.order),
    // The registry version changes when modules are enabled or disabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
}

export function useChatMessageCard(type: string): ChatMessageCard | undefined {
  const version = useModuleRegistryVersion();
  return useMemo(
    () => moduleRegistry.getExtensions<ChatMessageCard>(CHAT_MESSAGE_CARD_EXTENSION).find((c) => c.type === type),
    // The registry version changes when modules are enabled or disabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, type],
  );
}

/** The card for this share, or nothing when the module that owns it is off: the message text is shown then. */
export function useChatShareCard(kind: ChatShare['kind'] | undefined): ComponentType<{ share: ChatShare; mine: boolean }> | undefined {
  const version = useModuleRegistryVersion();
  return useMemo(
    () => moduleRegistry.getExtensions<{ kind: string; component: ComponentType<{ share: ChatShare; mine: boolean }> }>(CHAT_SHARE_CARD_EXTENSION).find((c) => c.kind === kind)?.component,
    // The registry version changes when modules are enabled or disabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, kind],
  );
}

/**
 * Extension point: a button beside the message box that opens a panel in the place of the keyboard (games, gifts). The module that owns it draws both; it
 * tells the chat when it has sent something. Only in chats of people (direct and group), never in a community channel.
 */
export const CHAT_PANEL_EXTENSION = 'chat.panel';

export interface ChatPanelProps {
  conversationId: string;
  group: boolean;
  /** Everybody else in the chat. */
  people: readonly ConversationMember[];
  /** The server has put a message into this chat for me. */
  onSent(): void;
  onClose(): void;
}

export interface ChatPanel {
  id: string;
  order: number;
  label(): string;
  /** The picture on the button. `conversationId`: it may show that something waits. */
  Icon: ComponentType<{ conversationId: string; size: number }>;
  /** Colours of the button while its panel is open: ground and ring. */
  open(colors: ColorPalette): { ground: string; ring: string };
  Panel: ComponentType<ChatPanelProps>;
}

export function useChatPanels(): ChatPanel[] {
  const version = useModuleRegistryVersion();
  return useMemo(
    () => moduleRegistry.getExtensions<ChatPanel>(CHAT_PANEL_EXTENSION).sort((a, b) => a.order - b.order),
    // The registry version changes when modules are enabled or disabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );
}

/** Extension point: the card of a message a panel has sent. Without the module (switched off) the words of the message are shown. */
export const CHAT_ATTACHED_CARD_EXTENSION = 'chat.attachedCard';

export interface ChatAttachedCardProps {
  messageId: string;
  conversationId: string;
  /** Grows whenever the server changed what the card shows. */
  version: number;
  gameId: string | null;
  mine: boolean;
  /** What stands there until the card is known, or when it cannot be read any more. */
  words: string;
}

export interface ChatAttachedCard {
  kind: 'game' | 'gift';
  component: ComponentType<ChatAttachedCardProps>;
}

export function useChatAttachedCard(kind: string | undefined): ComponentType<ChatAttachedCardProps> | undefined {
  const version = useModuleRegistryVersion();
  return useMemo(
    () => moduleRegistry.getExtensions<ChatAttachedCard>(CHAT_ATTACHED_CARD_EXTENSION).find((c) => c.kind === kind)?.component,
    // The registry version changes when modules are enabled or disabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, kind],
  );
}
