import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import { mapChatError } from '@/shared/utils/messagingErrors';

import type { BugStatus } from '../engine/types';
import { bugService, type BugReport } from '../services';

const PAGE = 25;
const keys = { all: (u: string | null) => ['bugs', u ?? 'none'] as const };

/** A real account on a real server. */
export function useBugUser(): { user: string | null; live: boolean } {
  const user = useCurrentUserId();
  return { user, live: bugService !== null && !!user && user !== DEMO_USER_ID };
}
/** What went wrong, in the person's language. */
const told = async <T,>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (e) {
    throw new Error(mapChatError(e).message);
  }
};

export function useSendBug() {
  return useMutation({ mutationFn: (make: () => Promise<BugReport>) => told(async () => bugService!.send(await make())), networkMode: 'always' });
}
export function useBugList(status: BugStatus | null, enabled = true) {
  const { user, live } = useBugUser();
  return useInfiniteQuery({
    queryKey: [...keys.all(user), 'list', status ?? 'all'], queryFn: ({ pageParam }) => told(() => bugService!.list(status, pageParam, PAGE)), initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.items.length >= PAGE ? last.items[last.items.length - 1]?.createdAt : undefined), enabled: live && enabled, staleTime: 15_000,
  });
}
export function useBug(id: string) {
  const { user, live } = useBugUser();
  return useQuery({ queryKey: [...keys.all(user), 'one', id], queryFn: () => told(() => bugService!.one(id)), enabled: live && !!id, staleTime: 15_000 });
}
export function useSetBug(id: string) {
  const { user } = useBugUser();
  const qc = useQueryClient();
  return useMutation({ mutationFn: (status: BugStatus) => told(() => bugService!.set(id, status)), onSettled: () => qc.invalidateQueries({ queryKey: keys.all(user) }) });
}
/** Addresses of private pictures, good for an hour. */
export function useBugPictures(paths: readonly string[]): Record<string, string> {
  const { user, live } = useBugUser();
  const sorted = [...new Set(paths)].sort();
  return useQuery({ queryKey: [...keys.all(user), 'pictures', sorted.join()], queryFn: () => bugService!.addresses(sorted), enabled: live && sorted.length > 0, staleTime: 45 * 60_000, placeholderData: (old) => old }).data ?? {};
}
