import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useCurrentUserId } from '@/features/account/public';
import type { ServiceError, ServiceResult } from '@/shared/utils';

import type { AvatarConfig, LookSnapshot, SavedLook, StoredAvatar } from '../domain/types';
import { avatarServices } from '../services';

export class AvatarServiceFailure extends Error {
  readonly code: string;
  constructor(error: ServiceError) {
    super(error.message);
    this.name = 'AvatarServiceFailure'; // i18n-ignore: error class name, never shown
    this.code = error.code;
  }
}

async function unwrap<T>(promise: Promise<ServiceResult<T>>): Promise<T> {
  const result = await promise;
  if (!result.ok) throw new AvatarServiceFailure(result.error);
  return result.value;
}

export const avatarKeys = {
  all: ['avatar'] as const,
  of: (userId: string) => ['avatar', 'of', userId] as const,
  favorites: (userId: string) => ['avatar', 'favorites', userId] as const,
  looks: (userId: string) => ['avatar', 'looks', userId] as const,
  packs: ['avatar', 'packs'] as const,
};

/** Any user's avatar (null when they have none or you may not see it). */
export function useAvatarOf(userId: string | null) {
  return useQuery({
    queryKey: avatarKeys.of(userId ?? 'none'),
    queryFn: () => unwrap(avatarServices.avatars.getAvatar(userId ?? '')),
    enabled: userId !== null,
  });
}

export function useMyAvatar() {
  return useAvatarOf(useCurrentUserId());
}

export function useSaveAvatar() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<StoredAvatar, Error, AvatarConfig>({
    mutationFn: (config) => unwrap(avatarServices.avatars.saveAvatar({ userId: userId ?? '', config })),
    onSuccess: (avatar) => queryClient.setQueryData(avatarKeys.of(avatar.userId), avatar),
  });
}

export function useFavoriteItems() {
  const userId = useCurrentUserId();
  return useQuery({
    queryKey: avatarKeys.favorites(userId ?? 'none'),
    queryFn: () => unwrap(avatarServices.outfits.listFavoriteIds(userId ?? '')),
    enabled: userId !== null,
  });
}

export function useSetFavoriteItem() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<true, Error, { itemId: string; favorite: boolean }, { previous: string[] | undefined }>({
    mutationFn: (input) => unwrap(avatarServices.outfits.setFavorite({ userId: userId ?? '', ...input })),
    // Optimistic: the heart responds immediately and rolls back if the server refuses.
    onMutate: async ({ itemId, favorite }) => {
      const key = avatarKeys.favorites(userId ?? 'none');
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<string[]>(key);
      const next = new Set(previous ?? []);
      if (favorite) next.add(itemId);
      else next.delete(itemId);
      queryClient.setQueryData(key, [...next]);
      return { previous };
    },
    onError: (_error, _input, context) => queryClient.setQueryData(avatarKeys.favorites(userId ?? 'none'), context?.previous),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: avatarKeys.favorites(userId ?? 'none') }),
  });
}

export function useSavedLooks() {
  const userId = useCurrentUserId();
  return useQuery({
    queryKey: avatarKeys.looks(userId ?? 'none'),
    queryFn: () => unwrap(avatarServices.looks.list(userId ?? '')),
    enabled: userId !== null,
  });
}

export function useSaveLook() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<SavedLook, Error, { name: string; look: LookSnapshot; configVersion: number }>({
    mutationFn: (input) => unwrap(avatarServices.looks.save({ userId: userId ?? '', ...input })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: avatarKeys.looks(userId ?? 'none') }),
  });
}

export function useRemoveLook() {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation<true, Error, string>({
    mutationFn: (lookId) => unwrap(avatarServices.looks.remove({ userId: userId ?? '', lookId })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: avatarKeys.looks(userId ?? 'none') }),
  });
}

export function useAssetPacks() {
  return useQuery({ queryKey: avatarKeys.packs, queryFn: () => unwrap(avatarServices.assets.listPacks()) });
}

export { unwrap as unwrapAvatarResult };
