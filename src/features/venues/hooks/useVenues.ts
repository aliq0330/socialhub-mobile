import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { demoUser } from '@/core/mock/currentUser';
import { useLanguage } from '@/core/i18n';
import { useModuleRegistryVersion } from '@/core/modules';

import {
  computeVenueAvailability,
  type ParticipantIdentity,
  type RoomView,
  type VenueDefinition,
} from '../engine';
import { isVenueListed } from '../engine/open';
import { syncVenueExtensions, venueKeys, venueRegistry, venueServices } from '../services';
import type { VenueOverviewItem, VenueTypeInfo } from '../types';

/** Venue types with their current gate. Re-renders when venues or app modules change. */
export function useVenueTypes(): VenueTypeInfo[] {
  const moduleVersion = useModuleRegistryVersion();
  const registryVersion = useSyncExternalStore(venueRegistry.subscribe, venueRegistry.getSnapshot);
  const language = useLanguage();

  useEffect(() => {
    syncVenueExtensions();
  }, [moduleVersion]);

  return useMemo(
    () => venueRegistry.list().map((definition) => ({ definition, gate: venueRegistry.getGate(definition.id) })),
    // Both counters change whenever the inputs of `getGate` / `list` change.
    [moduleVersion, registryVersion, language],
  );
}

/** The venues people can go to now: for lists, pickers and the map. `useVenueTypes` also knows the hidden ones, for names in old posts and invitations. */
export function useOpenVenueTypes(): VenueTypeInfo[] {
  const types = useVenueTypes();
  return useMemo(() => types.filter((x) => isVenueListed(x.definition.id)), [types]);
}

export function useVenueType(venueTypeId: string): VenueTypeInfo | undefined {
  const types = useVenueTypes();
  return useMemo(() => types.find((t) => t.definition.id === venueTypeId), [types, venueTypeId]);
}

export function useAllRooms() {
  return useQuery({ queryKey: venueKeys.rooms(), queryFn: () => venueServices.rooms.listRooms() });
}

export function useVenueRooms(venueTypeId: string) {
  return useQuery({ queryKey: venueKeys.rooms(venueTypeId), queryFn: () => venueServices.rooms.listRooms(venueTypeId) });
}

/** Every venue type with availability computed from the room list. */
export function useVenueOverview(): { items: VenueOverviewItem[]; query: ReturnType<typeof useAllRooms> } {
  const types = useVenueTypes();
  const query = useAllRooms();
  const items = useMemo(
    () =>
      query.data
        ? types.map((t) => ({
            ...t,
            availability: computeVenueAvailability(t.definition, query.data, t.gate, venueServices.dataSource),
          }))
        : [],
    [types, query.data],
  );
  return { items, query };
}

export function useVenueRoom(roomId: string) {
  return useQuery({
    queryKey: venueKeys.room(roomId),
    queryFn: (): Promise<RoomView | null> => venueServices.rooms.getRoom(roomId),
    enabled: !!roomId,
  });
}

export function useRoomEvents(roomId: string) {
  return useQuery({
    queryKey: venueKeys.events(roomId),
    queryFn: () => venueServices.rooms.recentEvents(roomId, 20),
    enabled: !!roomId,
  });
}

/** Identity of the signed-in (demo) user as the engine sees it. */
export function useVenueIdentity(): ParticipantIdentity {
  return useMemo(
    () => ({
      userId: demoUser.id,
      displayName: demoUser.displayName,
      // `avatarId: null` = placeholder avatar until the avatar module provides one.
      avatar: { userId: demoUser.id, avatarId: null },
    }),
    [],
  );
}

export function useVenueDefinition(venueTypeId: string | undefined): VenueDefinition | undefined {
  return useVenueType(venueTypeId ?? '')?.definition;
}
