import { useQuery } from '@tanstack/react-query';

import { communitiesService } from '../services/communitiesService';

export const communitiesKeys = {
  all: ['communities'] as const,
  recommended: () => [...communitiesKeys.all, 'recommended'] as const,
};

export function useRecommendedCommunities() {
  return useQuery({ queryKey: communitiesKeys.recommended(), queryFn: () => communitiesService.listRecommended() });
}
