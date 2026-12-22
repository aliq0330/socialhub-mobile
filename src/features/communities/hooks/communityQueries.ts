import { useQuery } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';

import { communityService } from '../services';
import type { CommunityCategory, DiscoverSort } from '../types';

export const communityKeys = {
  all: ['communities'] as const,
  discover: (search: string, category: CommunityCategory | null, sort: DiscoverSort) => [...communityKeys.all, 'discover', search, category, sort] as const,
  mine: () => [...communityKeys.all, 'mine'] as const,
  detail: (ref: string) => [...communityKeys.all, 'detail', ref] as const,
  channels: (id: string) => [...communityKeys.all, 'channels', id] as const,
  members: (id: string) => [...communityKeys.all, 'members', id] as const,
  requests: (id: string) => [...communityKeys.all, 'requests', id] as const,
  invites: (id: string) => [...communityKeys.all, 'invites', id] as const,
  reports: (id: string) => [...communityKeys.all, 'reports', id] as const,
  previews: (id: string) => [...communityKeys.all, 'previews', id] as const,
  images: (paths: string) => [...communityKeys.all, 'images', paths] as const,
  myInvites: () => [...communityKeys.all, 'myInvites'] as const,
};

export function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

export function useDiscoverCommunities(search: string, category: CommunityCategory | null, sort: DiscoverSort) {
  return useQuery({ queryKey: communityKeys.discover(search, category, sort), queryFn: async () => unwrap(await communityService.discover({ search, category, sort })) });
}

/** The few communities the Home section recommends: the most popular public ones. */
export function useRecommendedCommunities() {
  return useQuery({ queryKey: communityKeys.discover('', null, 'popular'), queryFn: async () => unwrap(await communityService.discover({ sort: 'popular' })).slice(0, 5) });
}

export function useMyCommunities() {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...communityKeys.mine(), me], queryFn: async () => unwrap(await communityService.mine()), enabled: me !== null });
}

export function useMyCommunityInvites() {
  const me = useCurrentUserId();
  return useQuery({ queryKey: [...communityKeys.myInvites(), me], queryFn: async () => unwrap(await communityService.myInvites()), enabled: me !== null });
}

export function useCommunity(ref: string) {
  return useQuery({ queryKey: communityKeys.detail(ref), queryFn: async () => unwrap(await communityService.get(ref)), enabled: ref !== '' });
}

export function useCommunityChannels(id: string, enabled: boolean) {
  return useQuery({ queryKey: communityKeys.channels(id), queryFn: async () => unwrap(await communityService.listChannels(id)), enabled });
}

export function useCommunityMembers(id: string) {
  return useQuery({ queryKey: communityKeys.members(id), queryFn: async () => unwrap(await communityService.listMembers(id)) });
}

export function useChannelPreviews(id: string, enabled: boolean) {
  return useQuery({ queryKey: communityKeys.previews(id), queryFn: async () => unwrap(await communityService.channelPreviews(id)), enabled });
}

/** Signed links for the covers and logos on screen; refreshed before they run out. */
export function useCommunityImages(paths: ReadonlyArray<string | null | undefined>): Record<string, string> {
  const wanted = [...new Set(paths.filter((p): p is string => !!p))].sort();
  const query = useQuery({
    queryKey: communityKeys.images(wanted.join('|')),
    queryFn: async () => unwrap(await communityService.imageUrls(wanted)),
    enabled: wanted.length > 0,
    staleTime: 45 * 60_000,
  });
  return query.data ?? {};
}
