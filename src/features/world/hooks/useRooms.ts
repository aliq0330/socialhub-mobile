import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useWorldContext } from './useWorldContext';

export const worldKeys = {
  rooms: (mode: string, venueId: string) => ['world', mode, 'rooms', venueId] as const,
  events: (mode: string, mine: boolean) => ['world', mode, 'events', mine] as const,
};

const ROOMS_AT_ONCE = 20;

/**
 * The open rooms of a venue, twenty at a time, asked again every 8 s while the screen is open; when nothing has changed the server only says
 * so. `LoadMore` takes the result as it is. Data: the rooms shown, and how many rooms and people there are in all.
 */
export function useRooms(venueId: string, { search = '', only }: { search?: string; only?: 'friends' | 'mine' } = {}) {
  const { services, live, me } = useWorldContext();
  const what = `${venueId}|${search.trim()}|${only ?? ''}`;
  const [asked, setAsked] = useState({ what, limit: ROOMS_AT_ONCE });
  const limit = asked.what === what ? asked.limit : ROOMS_AT_ONCE;
  const query = useQuery({
    queryKey: [...worldKeys.rooms(services.mode, venueId), 'list', search.trim(), only ?? 'all', limit],
    queryFn: async () => {
      if (!live) await services.demo?.seed();
      const r = await services.rooms.roomPage({ venueId, limit, search, only, me: me.userId });
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    placeholderData: keepPreviousData,
    refetchInterval: 8000,
  });
  return {
    ...query,
    hasNextPage: query.data?.more === true,
    isFetchingNextPage: query.isPlaceholderData && limit > ROOMS_AT_ONCE,
    fetchNextPage: () => setAsked({ what, limit: limit + ROOMS_AT_ONCE }),
  };
}

/** One room of a venue, for the card of an invitation: null when it is closed or not for me. */
export function useRoom(venueId: string, roomId: string) {
  const { services, live, me } = useWorldContext();
  return useQuery({
    queryKey: [...worldKeys.rooms(services.mode, venueId), 'one', roomId],
    queryFn: async () => {
      if (!live) await services.demo?.seed();
      const r = await services.rooms.roomPage({ venueId, limit: 1, roomId, me: me.userId });
      if (!r.ok) throw new Error(r.message);
      return r.value.rooms[0] ?? null;
    },
    refetchInterval: 30_000,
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
    refetchInterval: 60_000,
  });
}

/** Who is inside each of these rooms (a few faces, friends first). */
export function useRoomFaces(venueId: string, roomIds: readonly string[]) {
  const { services, live } = useWorldContext();
  return useQuery({
    queryKey: [...worldKeys.rooms(services.mode, venueId), 'faces', roomIds.join('|')] as const,
    enabled: roomIds.length > 0,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (!live) await services.demo?.seed();
      const r = await services.extras.roomFaces(venueId, roomIds);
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
