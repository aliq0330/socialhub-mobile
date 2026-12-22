import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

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

/** Who is inside each room of a venue (a few faces, friends first). */
export function useRoomFaces(venueId: string) {
  const { services, live } = useWorldContext();
  return useQuery({
    queryKey: [...worldKeys.rooms(services.mode, venueId), 'faces'] as const,
    queryFn: async () => {
      if (!live) await services.demo?.seed();
      const r = await services.extras.roomFaces(venueId);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    refetchInterval: 15000,
  });
}

/** The venues this account keeps at the top, and the switch for one of them. */
export function useFavoriteVenues() {
  const { services, me } = useWorldContext();
  const client = useQueryClient();
  const key = ['world', services.mode, 'favorites', me.userId] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await services.extras.favorites();
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
  });
  const toggle = useMutation({
    mutationFn: async ({ venueId, on }: { venueId: string; on: boolean }) => {
      const r = await services.extras.setFavorite(me.userId, venueId, on);
      if (!r.ok) throw new Error(r.message);
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  return { favorites: query.data ?? [], toggle };
}
