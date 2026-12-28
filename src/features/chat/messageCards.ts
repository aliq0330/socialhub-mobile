import type { ComponentType } from 'react';
import { useMemo } from 'react';

import { moduleRegistry, useModuleRegistryVersion } from '@/core/modules';

import type { ChatShare } from './domain/share';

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
