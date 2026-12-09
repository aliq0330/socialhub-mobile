import { useQuery } from '@tanstack/react-query';

import { useWorldContext } from './useWorldContext';

export const worldKeys = {
  rooms: (mode: string, venueId: string) => ['world', mode, 'rooms', venueId] as const,
  events: (mode: string, mine: boolean) => ['world', mode, 'events', mine] as const,
};

/** Active rooms of a venue. Refreshes every 8 s while the screen is open (lobby, not movement). */
export function useRooms(venueId: string) {
  const { services, live } = useWorldContext();
  return useQuery({
    queryKey: worldKeys.rooms(services.mode, venueId),
    queryFn: async () => {
      if (!live) await services.demo?.seed();
      const r = await services.rooms.listRooms(venueId);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    refetchInterval: 8000,
  });
}

export function useWorldEvents(onlyMine = false) {
  const { services, live } = useWorldContext();
  return useQuery({
    queryKey: worldKeys.events(services.mode, onlyMine),
    queryFn: async () => {
      if (!live) await services.demo?.seed();
      const r = await services.events.list(onlyMine);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    refetchInterval: 15000,
  });
}
