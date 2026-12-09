import { useQuery } from '@tanstack/react-query';

import { friendsService } from '../services/friendsService';

export const friendsKeys = {
  all: ['friends'] as const,
  list: () => [...friendsKeys.all, 'list'] as const,
};

export function useFriends() {
  return useQuery({ queryKey: friendsKeys.list(), queryFn: () => friendsService.listFriends() });
}
