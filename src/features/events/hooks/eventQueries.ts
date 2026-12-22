import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { useCurrentUserId } from '@/features/account/public';

import type { EventCategory, EventTab } from '../engine/types';
import { eventsService } from '../services';

export const eventKeys = {
  all: ['events'] as const,
  list: (tab: EventTab, category: EventCategory | null, search: string) => [...eventKeys.all, 'list', tab, category, search] as const,
  detail: (id: string) => [...eventKeys.all, 'detail', id] as const,
  people: (id: string) => [...eventKeys.all, 'people', id] as const,
};

export function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

export function useDiscoverEvents(tab: EventTab, category: EventCategory | null, search: string) {
  const me = useCurrentUserId();
  return useQuery({
    queryKey: [...eventKeys.list(tab, category, search), me],
    queryFn: async () => unwrap(await eventsService.discover(tab, { category, search })),
    enabled: me !== null,
  });
}

/** The few events the Home section shows: what starts next, live ones first. */
export function useUpcomingEvents() {
  const me = useCurrentUserId();
  return useQuery({
    queryKey: [...eventKeys.list('upcoming', null, ''), 'home', me],
    queryFn: async () => unwrap(await eventsService.discover('upcoming', { limit: 8 })),
    enabled: me !== null,
  });
}

export function useEvent(id: string) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...eventKeys.detail(id), me], queryFn: async () => unwrap(await eventsService.get(id)), enabled: id !== '' && me !== null });
}

export function useEventPeople(id: string, enabled = true) {
  return useQuery({ queryKey: eventKeys.people(id), queryFn: async () => unwrap(await eventsService.participants(id)), enabled: enabled && id !== '' });
}

type Result<T> = { ok: true; value: T } | { ok: false; error: { message: string } };

/** Runs one service call (throws its error message on failure) and refreshes every events query afterwards: counts, status and my own status all change. */
export function useEventAction() {
  const client = useQueryClient();
  const [isPending, setPending] = useState(false);
  const run = useCallback(
    async <T,>(call: () => Promise<Result<T>>): Promise<T> => {
      setPending(true);
      try {
        return unwrap(await call());
      } finally {
        setPending(false);
        void client.invalidateQueries({ queryKey: eventKeys.all });
      }
    },
    [client],
  );
  return { run, isPending };
}

export function useEventPeopleMeta(id: string, enabled = true) {
  return useQuery({ queryKey: [...eventKeys.people(id), 'meta'], queryFn: async () => unwrap(await eventsService.peopleMeta(id)), enabled: enabled && id !== '' });
}

/** The bell of an event: whether it is on, and the switch. */
export function useEventReminder(id: string) {
  const me = useCurrentUserId();
  const client = useQueryClient();
  const key = [...eventKeys.detail(id), me, 'reminder'];
  const query = useQuery({ queryKey: key, queryFn: async () => unwrap(await eventsService.reminder(id)), enabled: id !== '' && me !== null, retry: false });
  const set = useMutation({
    mutationFn: async (on: boolean) => unwrap(await eventsService.setReminder(id, on)),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  return { on: query.data === true, available: query.isSuccess, set };
}
