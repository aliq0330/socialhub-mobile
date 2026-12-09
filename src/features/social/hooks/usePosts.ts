import { useQuery } from '@tanstack/react-query';

import { postsService } from '../services/postsService';

export const socialKeys = {
  all: ['social'] as const,
  recentPosts: () => [...socialKeys.all, 'posts', 'recent'] as const,
};

export function useRecentPosts() {
  return useQuery({ queryKey: socialKeys.recentPosts(), queryFn: () => postsService.listRecent() });
}
