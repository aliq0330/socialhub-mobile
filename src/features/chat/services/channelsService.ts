import { delay } from '@/shared/utils';

import type { ChatChannelRef, ChatScope } from '../types';

/**
 * Contract other modules use to obtain a text channel scoped to something they
 * own (a venue room, a community...). Sending and reading messages belongs to
 * the chat module and is not implemented yet.
 */
export interface ChatChannelsService {
  ensureChannel(scope: ChatScope): Promise<ChatChannelRef>;
}

/** Mock: derives a deterministic channel id. No channel exists on any server. */
export const mockChatChannelsService: ChatChannelsService = {
  ensureChannel: (scope) => delay({ provider: 'chat-module', channelId: `mock:${scope.kind}:${scope.id}` }, 120),
};

export const chatChannelsService: ChatChannelsService = mockChatChannelsService;
