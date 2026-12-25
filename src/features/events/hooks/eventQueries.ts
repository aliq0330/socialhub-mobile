import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { useCurrentUserId } from '@/features/account/public';

import { usePaged } from '@/shared/paging';

import type { EventCategory, EventTab, PersonMeta } from '../engine/types';
import { eventsService } from '../services';
import type { PeopleView } from '../services/eventsService';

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
  return usePaged({
    queryKey: [...eventKeys.list(tab, category, search), me],
    load: (offset) => eventsService.discover(tab, { category, search, offset }),
    idOf: (e) => e.id,
    enabled: me !== null,
  });
}

/** The few events the Home section shows: what starts next, live ones first. */
export function useUpcomingEvents() {
  const me = useCurrentUserId();
  return useQuery({
    queryKey: [...eventKeys.list('upcoming', null, ''), 'home', me],
    queryFn: async () => unwrap(await eventsService.discover('upcoming', { limit: 8 })).items,
    enabled: me !== null,
  });
}

export function useEvent(id: string) {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...eventKeys.detail(id), me], queryFn: async () => unwrap(await eventsService.get(id)), enabled: id !== '' && me !== null });
}

/** The people of an event a page at a time, one list per tab. */
export function useEventPeople(id: string, view: PeopleView, search: string, enabled = true) {
  const term = search.trim();
  return usePaged({ queryKey: [...eventKeys.people(id), view, term], load: (offset) => eventsService.people(id, view, { offset, search: term }), idOf: (p) => p.userId, enabled: enabled && id !== '' });
}

/** A few faces of those who go, for the event's own page. */
export function useEventFaces(id: string, enabled = true) {
  return useQuery({
    queryKey: [...eventKeys.people(id), 'faces'],
    queryFn: async () => unwrap(await eventsService.people(id, 'going', { limit: 12 })).items.filter((p) => p.status === 'going'),
    enabled: enabled && id !== '',
  });
}

export function useInvitedCount(id: string, enabled: boolean) {
  return useQuery({ queryKey: [...eventKeys.people(id), 'invitedCount'], queryFn: async () => unwrap(await eventsService.invitedCount(id)), enabled: enabled && id !== '' });
}

export function useFriendsToInvite(id: string, search: string, enabled: boolean) {
  const term = search.trim();
  return usePaged({ queryKey: [...eventKeys.people(id), 'friends', term], load: (offset) => eventsService.friendsToInvite(id, offset, term), idOf: (p) => p.userId, enabled: enabled && id !== '' });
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

const META_AT_ONCE = 30;

/** What I have in common with the people on the page. Asked page by page, so loading more asks only about the new ones. */
export function useEventPeopleMeta(id: string, userIds: readonly string[]): Record<string, PersonMeta> {
  const parts = Array.from({ length: Math.ceil(userIds.length / META_AT_ONCE) }, (_, i) => userIds.slice(i * META_AT_ONCE, (i + 1) * META_AT_ONCE));
  return useQueries({
    queries: parts.map((ids) => ({ queryKey: [...eventKeys.people(id), 'meta', ids], queryFn: async () => unwrap(await eventsService.peopleMeta(id, ids)), enabled: id !== '' })),
    combine: mergeMeta,
  });
}

function mergeMeta(results: { data?: Record<string, PersonMeta> }[]): Record<string, PersonMeta> {
  return Object.assign({}, ...results.map((r) => r.data)) as Record<string, PersonMeta>;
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
