import { useQuery } from '@tanstack/react-query';

import { eventsService } from '../services/eventsService';

export const eventsKeys = {
  all: ['events'] as const,
  upcoming: () => [...eventsKeys.all, 'upcoming'] as const,
};

export function useUpcomingEvents() {
  return useQuery({ queryKey: eventsKeys.upcoming(), queryFn: () => eventsService.listUpcoming() });
}
