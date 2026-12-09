import { useQuery } from '@tanstack/react-query';

import { gamesService } from '../services/gamesService';

export const gamesKeys = {
  all: ['games'] as const,
  popular: () => [...gamesKeys.all, 'popular'] as const,
};

export function usePopularGames() {
  return useQuery({ queryKey: gamesKeys.popular(), queryFn: () => gamesService.listPopular() });
}
