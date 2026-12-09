import { delay, hoursFromNow } from '@/shared/utils';

import type { Conversation } from '../types';

export interface ConversationsService {
  list(): Promise<Conversation[]>;
}

const MOCK_CONVERSATIONS: Conversation[] = [
  { id: 'c-maya', title: 'Maya Chen', kind: 'direct', lastMessage: 'Are you joining the lo-fi room tonight?', lastMessageAt: hoursFromNow(-0.1), unreadCount: 2, online: true },
  { id: 'c-pixel', title: 'Pixel Pioneers · #co-op-night', kind: 'group', lastMessage: 'Kai: Bracket is posted, check the pinned message', lastMessageAt: hoursFromNow(-0.8), unreadCount: 14, online: false },
  { id: 'c-diego', title: 'Diego Alvarez', kind: 'direct', lastMessage: 'Build 0.4 is up. Let me know what you think!', lastMessageAt: hoursFromNow(-3), unreadCount: 0, online: true },
  { id: 'c-weekend', title: 'Weekend squad', kind: 'group', lastMessage: 'Sofia: Trivia at 8 works for me', lastMessageAt: hoursFromNow(-26), unreadCount: 0, online: false },
];

export const mockConversationsService: ConversationsService = {
  list: () => delay([...MOCK_CONVERSATIONS]),
};

export const conversationsService: ConversationsService = mockConversationsService;
