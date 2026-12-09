import { useQuery } from '@tanstack/react-query';

import { conversationsService } from '../services/conversationsService';

export const chatKeys = {
  all: ['chat'] as const,
  conversations: () => [...chatKeys.all, 'conversations'] as const,
};

export function useConversations() {
  return useQuery({ queryKey: chatKeys.conversations(), queryFn: () => conversationsService.list() });
}
